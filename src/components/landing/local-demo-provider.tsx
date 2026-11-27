'use client'

import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { canRunLocalDemo, hasCachedModel } from '@/lib/demo/capability'
import {
  DemoFailure,
  LocalDemoSession,
  type DemoState,
} from '@/lib/demo/session'
import {
  modelId,
  modelReadyChannel,
  type DemoRequest,
  type DemoResult,
} from '@/lib/demo/protocol'

type Kind = DemoRequest['kind']
type ModelCache = 'checking' | 'missing' | 'ready' | 'incomplete'
type Run = {
  request: DemoRequest
  result?: DemoResult
  error?: DemoFailure['reason']
}
type DemoContext = {
  state: DemoState
  runs: Partial<Record<Kind, Run>>
  run: (request: DemoRequest) => void
  stop: () => void
  modelCache: ModelCache
  online: boolean
  descriptionSession: LocalDemoSession | null
  suspendDescription: (reason?: DemoFailure['reason']) => void
}
const LocalDemoContext = createContext<DemoContext | null>(null)

/** A saved model works offline. A new download needs a connection. */
function subscribeConnection(update: () => void) {
  window.addEventListener('online', update)
  window.addEventListener('offline', update)
  return () => {
    window.removeEventListener('online', update)
    window.removeEventListener('offline', update)
  }
}

/** A null context keeps the static page fully usable before and without WebGPU. */
export function useLocalDemos() {
  return useContext(LocalDemoContext)
}

/** Shares one on-demand model and keeps results with the example that requested them. */
export function LocalDemoProvider({ children }: { children: ReactNode }) {
  const [eligible, setEligible] = useState(false)
  const [cache, setCache] = useState<ModelCache>('checking')
  const [suspended, setSuspended] = useState(false)
  const [state, setState] = useState<DemoState>({ phase: 'cold' })
  const [session] = useState(() => new LocalDemoSession(setState))
  const [runs, setRuns] = useState<DemoContext['runs']>({})
  const online = useSyncExternalStore(
    subscribeConnection,
    () => navigator.onLine !== false,
    () => true
  )

  const suspendDescription = useCallback((reason?: DemoFailure['reason']) => {
    setSuspended(true)
    if (reason === 'load') setCache('incomplete')
  }, [])
  const modelReady = useCallback(() => {
    setCache('ready')
    setSuspended(false)
    setRuns((old) =>
      old.description?.error === 'load'
        ? { ...old, description: undefined }
        : old
    )
  }, [])
  const checkCache = eligible && cache !== 'ready'
  const afterLoadFailure = cache === 'incomplete'
  const foregroundBusy = 'kind' in state && state.kind !== 'description'

  useEffect(() => {
    let mounted = true
    void canRunLocalDemo().then((allowed) => {
      if (mounted) setEligible(allowed)
    })
    const close = () => session.close()
    window.addEventListener('pagehide', close)
    return () => {
      mounted = false
      window.removeEventListener('pagehide', close)
      close()
    }
  }, [session])

  useEffect(() => {
    if (!checkCache) return
    let mounted = true
    const refresh = async (peerFinished = false) => {
      if (document.visibilityState !== 'visible') return
      const ready = await hasCachedModel()
      if (!mounted) return
      if (!ready) {
        setCache((current) => (current === 'ready' ? current : 'missing'))
      } else if (!afterLoadFailure || peerFinished) {
        // If all files were present at a load failure, refocusing alone cannot repair them.
        modelReady()
      }
    }
    const onReturn = () => void refresh()
    let channel: BroadcastChannel | undefined
    try {
      channel = new BroadcastChannel(modelReadyChannel)
      channel.addEventListener('message', ({ data }) => {
        if (data === modelId) void refresh(true)
      })
    } catch {
      // Focus and visibility still detect models cached by other tabs.
    }
    onReturn()
    // A demo in another tab on this origin may have finished since the first visit.
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('focus', onReturn)
    return () => {
      mounted = false
      channel?.close()
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('focus', onReturn)
    }
  }, [checkCache, afterLoadFailure, modelReady])

  /** Retires old results immediately; a late reply cannot replace a newer action. */
  function run(request: DemoRequest) {
    if (!eligible || cache === 'checking' || (!online && cache !== 'ready'))
      return
    const existing =
      request.kind === 'description'
        ? session.claimDescription(request)
        : undefined
    if (!existing) {
      session.cancelDescription()
      if (session.busy) return
    }
    const kind = request.kind
    setRuns((old) => ({ ...old, [kind]: { request } }))
    const finish = (outcome: Pick<Run, 'result' | 'error'>) => {
      setRuns((old) =>
        old[kind]?.request === request
          ? { ...old, [kind]: { request, ...outcome } }
          : old
      )
    }
    const workerRequest: DemoRequest =
      cache === 'ready' && request.kind !== 'description'
        ? { ...request, modelAccess: 'cache-only' }
        : request
    void (existing ?? session.run(workerRequest)).then(
      (result) => {
        modelReady()
        finish({ result })
      },
      (error: unknown) => {
        const reason = error instanceof DemoFailure ? error.reason : 'run'
        if (reason === 'load') setCache('incomplete')
        finish({ error: reason })
      }
    )
  }

  return (
    <LocalDemoContext.Provider
      value={
        eligible
          ? {
              state,
              modelCache: cache,
              online,
              runs,
              run,
              stop: () => session.close(),
              descriptionSession:
                cache === 'ready' && !suspended && !foregroundBusy
                  ? session
                  : null,
              suspendDescription,
            }
          : null
      }
    >
      {children}
    </LocalDemoContext.Provider>
  )
}
