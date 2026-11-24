export const modelId = 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC'
export const inputLimits = { vibechecks: 200, vibegen: 40, remix: 240 } as const

export type DemoLocale = 'en' | 'zh'
export type RetryScenario = 'transient' | 'permanent'

export type DemoRequest =
  | { kind: 'vibechecks'; locale: DemoLocale; input: string }
  | { kind: 'vibegen'; locale: DemoLocale; input: string }
  | { kind: 'remix'; locale: DemoLocale; input: string; previous?: string }
  | { kind: 'viberetry'; locale: DemoLocale; scenario: RetryScenario }

export type DemoResult =
  | { kind: 'vibechecks'; value: boolean }
  | { kind: 'vibegen'; value: string }
  | { kind: 'remix'; value: string }
  | { kind: 'viberetry'; attempts: number; recovered: boolean }

export type WorkerReply =
  | { type: 'progress'; progress: number }
  | { type: 'ready' }
  | { type: 'result'; result: DemoResult }
  | { type: 'error'; stage: 'load' | 'run' }
