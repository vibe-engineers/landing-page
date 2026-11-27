import {
  usesCachedModelOnly,
  type DemoRequest,
  type DemoResult,
  type DescriptionRequest,
  type WorkerReply,
} from './protocol'

type ActiveKind = DemoRequest['kind'] | 'hero'
export type DemoState =
  | { phase: 'cold' | 'ready' }
  | { phase: 'loading'; kind: ActiveKind; progress: number }
  | { phase: 'running'; kind: ActiveKind }

type FailureReason = 'busy' | 'load' | 'run' | 'timeout' | 'cancelled'
const loadInactivityMs = 10 * 60_000
const runTimeoutMs = 90_000
const heroInferenceTimeoutMs = 12_000

/** Identifies failures the UI can explain in the visitor's language. */
export class DemoFailure extends Error {
  /** Records the stage without exposing raw worker or provider errors to visitors. */
  constructor(readonly reason: FailureReason) {
    super(reason)
  }
}

/** Webpack emits this worker separately from the page and its hydration scripts. */
function createModelWorker() {
  return new Worker(new URL('./model.worker.ts', import.meta.url), {
    type: 'module',
  })
}

/** Owns one lazily started worker and one in-flight operation for this page. */
export class LocalDemoSession {
  private worker?: Worker
  private reject?: (reason: DemoFailure) => void
  private activeKind?: ActiveKind
  private background?: {
    request: DescriptionRequest
    result: Promise<DemoResult>
    claimed: boolean
  }
  private progress = 0
  private warm = false
  private timer?: ReturnType<typeof setTimeout>

  /** Allocates a worker only when a request actually runs. */
  constructor(
    private readonly onChange: (state: DemoState) => void,
    private readonly createWorker = createModelWorker
  ) {}

  /** Guards two controls activated before React has painted the busy state. */
  get busy() {
    return this.reject !== undefined
  }

  /** A logo click can take ownership of the same cached rewrite already in flight. */
  claimDescription(request: DescriptionRequest) {
    const pending = this.background
    if (
      !pending ||
      this.activeKind !== 'description' ||
      pending.request.locale !== request.locale ||
      pending.request.input !== request.input ||
      pending.request.recent !== request.recent
    )
      return
    pending.claimed = true
    this.activeKind = 'hero'
    this.onChange(
      this.warm
        ? { phase: 'running', kind: 'hero' }
        : { phase: 'loading', kind: 'hero', progress: this.progress }
    )
    return pending.result
  }

  /** A manual example or a hidden hero can interrupt only the background request. */
  cancelDescription() {
    if (this.activeKind === 'description') this.close('cancelled')
  }

  /** Both stopping a run and leaving the page release the worker's GPU allocations. */
  close(reason: FailureReason = 'cancelled') {
    clearTimeout(this.timer)
    this.worker?.terminate()
    this.worker = undefined
    this.background = undefined
    this.activeKind = undefined
    this.warm = false
    this.reject?.(new DemoFailure(reason))
    this.reject = undefined
    this.onChange({ phase: 'cold' })
  }

  /** Each reply must belong to the active request, including after a cancellation. */
  run(request: DemoRequest): Promise<DemoResult> {
    if (this.reject) return Promise.reject(new DemoFailure('busy'))
    clearTimeout(this.timer)
    const kind =
      request.kind === 'description' && request.modelAccess
        ? 'hero'
        : request.kind
    const loadTimeout = usesCachedModelOnly(request)
      ? runTimeoutMs
      : loadInactivityMs
    const inferenceTimeout =
      request.kind === 'description' ? heroInferenceTimeoutMs : runTimeoutMs
    const result = new Promise<DemoResult>((resolve, reject) => {
      this.activeKind = kind
      this.reject = reject
      this.progress = 0
      const armTimeout = (ms: number) => {
        clearTimeout(this.timer)
        this.timer = setTimeout(() => this.close('timeout'), ms)
      }
      try {
        const worker = (this.worker ??= this.createWorker())
        this.onChange(
          this.warm
            ? { phase: 'running', kind }
            : { phase: 'loading', kind, progress: 0 }
        )
        armTimeout(this.warm ? inferenceTimeout : loadTimeout)
        worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
          if (this.reject !== reject) return
          switch (data.type) {
            case 'progress': {
              const progress = Math.min(1, Math.max(0, data.progress || 0))
              if (this.warm || progress === this.progress) break
              this.progress = progress
              armTimeout(loadTimeout)
              this.onChange({
                phase: 'loading',
                kind: this.activeKind ?? kind,
                progress,
              })
              break
            }
            case 'ready':
              this.warm = true
              this.onChange({ phase: 'running', kind: this.activeKind ?? kind })
              armTimeout(inferenceTimeout)
              break
            case 'error':
              this.close(data.stage)
              break
            case 'result':
              if (data.result.kind !== request.kind) {
                this.close('run')
                break
              }
              clearTimeout(this.timer)
              this.warm = true
              this.background = undefined
              this.activeKind = undefined
              this.reject = undefined
              this.onChange({ phase: 'ready' })
              this.timer = setTimeout(() => this.close(), 5 * 60_000)
              resolve(data.result)
              break
          }
        }
        worker.onerror = worker.onmessageerror = () => {
          if (this.worker === worker) this.close(this.warm ? 'run' : 'load')
        }
        worker.postMessage(request)
      } catch {
        this.close(this.warm ? 'run' : 'load')
      }
    })
    if (request.kind === 'description' && this.activeKind === 'description') {
      const pending = { request, result, claimed: false }
      this.background = pending
      return result.finally(() => {
        if (pending.claimed) throw new DemoFailure('cancelled')
      })
    }
    return result
  }
}
