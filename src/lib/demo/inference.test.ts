import type {
  ChatCompletion,
  ChatCompletionRequestNonStreaming,
} from '@mlc-ai/web-llm'
import { describe, expect, it, vi } from 'vitest'
import { runDemo } from './inference'
import { modelId, type DemoRequest } from './protocol'

/** Supplies only the model's answers while the three published SDKs run normally. */
function localEngine(answer: string | (() => string)) {
  const create = vi.fn(
    async (
      request: ChatCompletionRequestNonStreaming
    ): Promise<ChatCompletion> => ({
      id: 'local-completion',
      model: request.model ?? modelId,
      object: 'chat.completion',
      created: 0,
      choices: [
        {
          index: 0,
          logprobs: null,
          finish_reason: 'stop',
          message: {
            role: 'assistant',
            content: typeof answer === 'string' ? answer : answer(),
          },
        },
      ],
    })
  )
  return { getGPUVendor: async () => 'test', chat: { completions: { create } } }
}

describe('local model demos', () => {
  it.each([
    ['Water freezes when it gets cold enough.', 'True', true, 'en'],
    ['太阳是一颗行星。', 'False', false, 'zh'],
  ] as const)(
    'checks the supplied statement %s',
    async (input, answer, value, locale) => {
      const engine = localEngine(answer)
      await expect(
        runDemo(engine, { kind: 'vibechecks', locale, input })
      ).resolves.toEqual({ kind: 'vibechecks', value })
      const [request] = engine.chat.completions.create.mock.calls[0]
      expect(request.messages.at(-1)).toEqual({ role: 'user', content: input })
      expect(request).toMatchObject({
        model: modelId,
        temperature: 0,
        response_format: { type: 'grammar' },
      })
    }
  )

  it.each([
    ['en', 'hot', 'cold'],
    ['en', 'sophisticated', 'naïve'],
    ['zh', '缓慢', '快速'],
  ] as const)(
    'returns a generated one-word antonym in %s',
    async (locale, input, value) => {
      const engine = localEngine(JSON.stringify({ value }))
      await expect(
        runDemo(engine, { kind: 'vibegen', locale, input })
      ).resolves.toEqual({ kind: 'vibegen', value })
      expect(
        engine.chat.completions.create.mock.calls[0][0].messages.at(-1)?.content
      ).toContain(input)
    }
  )

  it.each(['very cold', 'Hot', '冷', 'cold.'])(
    'rejects an unusable English antonym %s',
    async (value) => {
      await expect(
        runDemo(localEngine(JSON.stringify({ value })), {
          kind: 'vibegen',
          locale: 'en',
          input: 'hot',
        })
      ).rejects.toThrow()
    }
  )

  it.each([
    ['en', 'Give code personality.', 'Let a little character into your code.'],
    ['zh', '让代码带上个性。', '给每一行代码添点灵气。'],
  ] as const)(
    'remixes the supplied quote in %s using request-local sampling',
    async (locale, input, value) => {
      const engine = localEngine(JSON.stringify({ value }))
      await expect(
        runDemo(engine, { kind: 'remix', locale, input })
      ).resolves.toEqual({ kind: 'remix', value })
      const [request] = engine.chat.completions.create.mock.calls[0]
      expect(request.messages.at(-1)?.content).toContain(input)
      expect(request.temperature).toBeGreaterThan(0)
    }
  )

  it.each([
    'Give code personality!',
    'Let your code sing!',
    '让代码充满活力。',
    "Coding is like having a friend who always knows what to say, whether it's funny or not.",
    'Code with flair.\nAnonymous',
    '“Give code a voice.”',
    '<b>Give code a voice.</b>',
    'Give code a voice. — Ada Lovelace',
    'Give code some character. By Ada Lovelace',
  ])('rejects an echoed, unlocalized or decorated remix %s', async (value) => {
    await expect(
      runDemo(localEngine(JSON.stringify({ value })), {
        kind: 'remix',
        locale: 'en',
        input: 'Give code personality.',
        previous: 'Let your code sing.',
      })
    ).rejects.toThrow()
  })

  it('recovers from a near-repeat by asking for a different composition once', async () => {
    const previous =
      'Create unique, dynamic code that reflects context and has a magical touch.'
    const next =
      'What if your code could bring its own character to every decision?'
    const candidates = [
      'Write unique, dynamic code that reflects context and has a magical touch.',
      next,
    ]
    const engine = localEngine(() =>
      JSON.stringify({ value: candidates.shift() })
    )
    await expect(
      runDemo(engine, {
        kind: 'remix',
        locale: 'en',
        input: 'Give code personality.',
        previous,
      })
    ).resolves.toEqual({ kind: 'remix', value: next })
    const calls = engine.chat.completions.create.mock.calls
    expect(calls).toHaveLength(2)
    expect(calls[0][0].messages).not.toEqual(calls[1][0].messages)
  })

  it('lets an inference failure escape the remix without spending a second call', async () => {
    const engine = localEngine(() => {
      throw new Error('WebGPU device lost')
    })
    await expect(
      runDemo(engine, {
        kind: 'remix',
        locale: 'en',
        input: 'Give code personality.',
      })
    ).rejects.toThrow()
    expect(engine.chat.completions.create).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['transient', true, 2, true],
    ['transient', false, 1, false],
    ['permanent', false, 1, false],
    ['permanent', true, 2, false],
  ] as const)(
    'reports actual attempts for %s when the model decides %s',
    async (scenario, shouldRetry, attempts, recovered) => {
      const engine = localEngine(
        JSON.stringify({ should_retry: shouldRetry, delay: 0 })
      )
      await expect(
        runDemo(engine, { kind: 'viberetry', locale: 'en', scenario })
      ).resolves.toEqual({ kind: 'viberetry', attempts, recovered })
      expect(engine.chat.completions.create).toHaveBeenCalledTimes(1)
    }
  )

  it.each(['invalid', '{"should_retry":true,"delay":86400}'])(
    'reports an invalid or over-budget decision as a model failure',
    async (answer) => {
      await expect(
        runDemo(localEngine(answer), {
          kind: 'viberetry',
          locale: 'en',
          scenario: 'transient',
        })
      ).rejects.toThrow()
    }
  )

  it('surfaces engine failure during a retry decision', async () => {
    const engine = localEngine(() => {
      throw new Error('WebGPU device lost')
    })
    await expect(
      runDemo(engine, {
        kind: 'viberetry',
        locale: 'zh',
        scenario: 'permanent',
      })
    ).rejects.toThrow()
  })

  it.each([
    { kind: 'vibechecks', locale: 'en', input: '  ' },
    { kind: 'vibechecks', locale: 'en', input: 's'.repeat(201) },
    { kind: 'vibegen', locale: 'zh', input: '热'.repeat(41) },
    { kind: 'remix', locale: 'en', input: 's'.repeat(241) },
  ] satisfies DemoRequest[])(
    'rejects invalid $kind input before inference',
    async (request) => {
      const engine = localEngine('True')
      await expect(runDemo(engine, request)).rejects.toThrow()
      expect(engine.chat.completions.create).not.toHaveBeenCalled()
    }
  )
})
