export const modelId = 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC'
export const modelReadyChannel = 'vibe-engineers:model-ready'
export const inputLimits = {
  vibechecks: 200,
  vibegen: 40,
  description: 160,
} as const

export type DemoLocale = 'en' | 'zh'
export type RetryScenario = 'transient' | 'permanent'
export const descriptionHistoryLimit = 5
export type DescriptionRequest = {
  kind: 'description'
  locale: DemoLocale
  input: string
  /** Most recently displayed first, scoped to this visit and language. */
  recent?: string[]
}

export type DemoRequest = {
  /** A cache-only run must never fetch an evicted model file. */
  modelAccess?: 'cache-only' | 'allow-download'
} & (
  | { kind: 'vibechecks'; locale: DemoLocale; input: string }
  | { kind: 'vibegen'; locale: DemoLocale; input: string }
  | DescriptionRequest
  | { kind: 'viberetry'; locale: DemoLocale; scenario: RetryScenario }
)

/** Automatic rewrites and explicit runs advertised as cached both load from this device. */
export function usesCachedModelOnly(request: DemoRequest): boolean {
  return (
    request.modelAccess === 'cache-only' ||
    (request.kind === 'description' && request.modelAccess === undefined)
  )
}

export type DemoResult =
  | { kind: 'vibechecks'; value: boolean }
  | { kind: 'vibegen'; value: string }
  | { kind: 'description'; value: string | null }
  | { kind: 'viberetry'; attempts: number; recovered: boolean }

export type WorkerReply =
  | { type: 'progress'; progress: number }
  | { type: 'ready' }
  | { type: 'result'; result: DemoResult }
  | { type: 'error'; stage: 'load' | 'run' }
