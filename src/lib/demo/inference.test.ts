import type {
  ChatCompletion,
  ChatCompletionRequestNonStreaming,
} from '@mlc-ai/web-llm'
import { describe, expect, it, vi } from 'vitest'
import en from '../../../messages/en.json'
import zh from '../../../messages/zh.json'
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

  const firstLine =
    'AI can test conditions, supply function results and choose when to retry in Python or TypeScript.'
  const nextLine =
    'What if AI handled your condition checks, function results, and retry decisions in Python and TypeScript?'
  it.each([
    ['en', en.hero.subcopy, firstLine],
    [
      'en',
      en.hero.subcopy,
      'AI can check conditions, generate function results and decide when to retry. All three work in Python or TypeScript.',
    ],
    [
      'zh',
      zh.hero.subcopy,
      '在编写代码时，AI 可以检查条件、生成函数返回值，并决定是否重试。无论使用 Python 还是 TypeScript，都可以满足这一需求。',
    ],
    [
      'en',
      en.hero.subcopy,
      'In Python or TypeScript, AI can check conditions. It can generate function results. It can decide when to retry.',
    ],
    [
      'zh',
      zh.hero.subcopy,
      '在 Python 或 TypeScript 中，AI 能检查条件。它能生成函数返回值。也能判断何时重试。',
    ],
    [
      'zh',
      zh.hero.subcopy,
      '让 AI 为 Python 和 TypeScript 检查条件、生成函数的结果，并判断何时需要重试。',
    ],
  ] as const)(
    'rewrites the full localized homepage description in %s',
    async (locale, input, value) => {
      const engine = localEngine(value)
      await expect(
        runDemo(engine, { kind: 'description', locale, input })
      ).resolves.toEqual({ kind: 'description', value })
      const [request] = engine.chat.completions.create.mock.calls[0]
      expect(request.messages.at(-1)?.content).toContain(input)
      expect(request.temperature).toBeGreaterThan(0)
      expect(request.response_format).toBeUndefined()
      expect(engine.chat.completions.create).toHaveBeenCalledTimes(1)
    }
  )

  it.each([
    en.hero.subcopy.replace('.', '!'),
    en.hero.tagline,
    firstLine.toUpperCase(),
    zh.hero.subcopy,
    'Give code a little personality.',
    'Python and TypeScript make your AI applications faster every time.',
    'AI can verify conditions, execute functions, and determine retries in Python or TypeScript.',
    'AI can test conditions and choose when to retry in Python and TypeScript.',
    'Use AI in Python to test conditions, generate function results, and choose when to retry.',
    'In Python, write a function to retry AI checks. Use TypeScript for conditions and return values.',
    'Let AI decide when to retry, check conditions in Python or TypeScript, generate function results and decide when to retry.',
    '“' + nextLine + '”',
    '<b>' + nextLine + '</b>',
    nextLine.replace('condition checks', 'condition\u001fchecks'),
    nextLine + ' By Ada Lovelace',
    nextLine + '\nTry these libraries.',
    nextLine + ' Try these libraries.',
  ])(
    'declines an echoed, unrelated, incomplete or decorated description %s',
    async (value) => {
      await expect(
        runDemo(localEngine(value), {
          kind: 'description',
          locale: 'en',
          input: en.hero.subcopy,
          recent: [firstLine],
        })
      ).resolves.toEqual({ kind: 'description', value: null })
    }
  )

  it.each([
    '在 Python 和 TypeScript 中，可以用 AI 来判断条件并生成函数的返回值。',
    '在 Python 和 TypeScript 中，AI 可以判断条件、执行函数并决定是否重试。',
    '用 Python 检查条件，用 TypeScript 生成函数返回值，让 AI 决定是否重试。',
    '用 Python 或 TypeScript，让 AI 判断条件、生成函数返回值、决定是否重试，再生成函数返回值。',
  ])(
    'declines a Chinese rewrite that misstates a toolkit capability',
    async (value) => {
      await expect(
        runDemo(localEngine(value), {
          kind: 'description',
          locale: 'zh',
          input: zh.hero.subcopy,
        })
      ).resolves.toEqual({ kind: 'description', value: null })
    }
  )

  it('recovers from a near-repeat by asking for a different composition once', async () => {
    const candidates = [firstLine.replace('.', '!'), nextLine]
    const engine = localEngine(() => candidates.shift() ?? '')
    await expect(
      runDemo(engine, {
        kind: 'description',
        locale: 'en',
        input: en.hero.subcopy,
        recent: [firstLine],
      })
    ).resolves.toEqual({ kind: 'description', value: nextLine })
    const calls = engine.chat.completions.create.mock.calls
    expect(calls).toHaveLength(2)
    expect(calls[0][0].messages).not.toEqual(calls[1][0].messages)
    for (const [call] of calls) {
      expect(JSON.stringify(call.messages)).toContain(firstLine)
      expect(JSON.stringify(call.response_format ?? {})).not.toMatch(
        /What if AI could|In Python or TypeScript/
      )
    }
  })

  it.each([
    firstLine,
    firstLine
      .replace('test', 'check')
      .replace('supply', 'give')
      .replace('choose', 'decide'),
  ])(
    'rejects an older line or synonym swaps even when another line was displayed in between',
    async (repeat) => {
      const fresh =
        'Should AI pick when to retry? It can also test conditions and generate function results for Python or TypeScript.'
      const candidates = [repeat, fresh]
      const engine = localEngine(() => candidates.shift() ?? '')
      await expect(
        runDemo(engine, {
          kind: 'description',
          locale: 'en',
          input: en.hero.subcopy,
          recent: [nextLine, firstLine],
        })
      ).resolves.toEqual({ kind: 'description', value: fresh })
      expect(engine.chat.completions.create).toHaveBeenCalledTimes(2)
      for (const [call] of engine.chat.completions.create.mock.calls) {
        const prompt = JSON.stringify(call.messages)
        expect(prompt).toContain(firstLine)
        expect(prompt).toContain(nextLine)
      }
    }
  )

  it('keeps the displayed line if the model only offers earlier Chinese rewrites', async () => {
    const recent = [
      '在 Python 或 TypeScript 中，AI 能判断条件、生成函数返回值，并决定是否重试吗？',
      '用 Python 或 TypeScript，让 AI 判断是否重试、判断条件，并生成函数返回值。',
    ]
    const candidates = [recent[1].replace('判断条件', '检查条件'), recent[0]]
    const engine = localEngine(() => candidates.shift() ?? '')
    await expect(
      runDemo(engine, {
        kind: 'description',
        locale: 'zh',
        input: zh.hero.subcopy,
        recent,
      })
    ).resolves.toEqual({ kind: 'description', value: null })
    expect(engine.chat.completions.create).toHaveBeenCalledTimes(2)
  })

  it('steers the guided retry to the one capability order absent from five recent lines', async () => {
    const facts = [
      'check conditions',
      'provide function results',
      'decide when to retry',
    ]
    const recent = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
    ].map(
      (order) =>
        'In Python or TypeScript, AI can ' +
        order.map((index) => facts[index]).join(', ') +
        '.'
    )
    const engine = localEngine(recent[0])
    await runDemo(engine, {
      kind: 'description',
      locale: 'en',
      input: en.hero.subcopy,
      recent,
    })
    expect(
      engine.chat.completions.create.mock.calls[0][0].response_format
    ).toBeUndefined()
    expect(
      engine.chat.completions.create.mock.calls[1][0].response_format
    ).toMatchObject({
      type: 'grammar',
      grammar: expect.stringContaining(
        'jobs ::= retry ", " value ", and " check'
      ),
    })
  })

  it('accepts a model-quoted string after validating the text inside it', async () => {
    await expect(
      runDemo(localEngine(JSON.stringify(nextLine)), {
        kind: 'description',
        locale: 'en',
        input: en.hero.subcopy,
      })
    ).resolves.toEqual({ kind: 'description', value: nextLine })
  })

  it('can follow three single-sentence styles with a real two-sentence draft in one call', async () => {
    const recent = [
      firstLine,
      nextLine,
      'In Python or TypeScript, AI can check conditions, give function results, and choose when to retry.',
    ]
    const fresh =
      'Could AI choose when to retry? It can also test conditions and supply function outputs in Python or TypeScript.'
    const drafts = [firstLine, fresh.slice(0, -1)]
    const engine = localEngine(() => drafts.shift() ?? '')
    await expect(
      runDemo(engine, {
        kind: 'description',
        locale: 'en',
        input: en.hero.subcopy,
        recent,
      })
    ).resolves.toEqual({ kind: 'description', value: fresh })
    const retry = engine.chat.completions.create.mock.calls[1][0]
    expect(retry.stop).toEqual(['.'])
    expect(retry.response_format).toMatchObject({
      type: 'grammar',
      grammar: expect.stringContaining('"? It can also "'),
    })
  })

  it('lets an inference failure escape description generation without spending a second call', async () => {
    const engine = localEngine(() => {
      throw new Error('WebGPU device lost')
    })
    await expect(
      runDemo(engine, {
        kind: 'description',
        locale: 'en',
        input: en.hero.subcopy,
      })
    ).rejects.toThrow()
    expect(engine.chat.completions.create).toHaveBeenCalledTimes(1)
  })

  it('declines a token-limited draft even when the fragment ends like a valid sentence', async () => {
    const engine = localEngine(nextLine)
    const create = engine.chat.completions.create
    const reply = await create({ messages: [] })
    reply.choices[0].finish_reason = 'length'
    create.mockClear().mockResolvedValue(reply)
    await expect(
      runDemo(engine, {
        kind: 'description',
        locale: 'en',
        input: en.hero.subcopy,
      })
    ).resolves.toEqual({ kind: 'description', value: null })
    expect(create).toHaveBeenCalledTimes(2)
  })

  it('stops the Chinese retry at the first sentence and restores its punctuation', async () => {
    const fresh =
      '把条件交给 AI，用 Python 或 TypeScript 来判断、生成函数返回值或决定是否重试'
    const drafts = [zh.hero.subcopy, fresh]
    const engine = localEngine(() => drafts.shift() ?? '')
    await expect(
      runDemo(engine, {
        kind: 'description',
        locale: 'zh',
        input: zh.hero.subcopy,
      })
    ).resolves.toEqual({ kind: 'description', value: fresh + '。' })
    expect(engine.chat.completions.create.mock.calls[1][0].stop).toContain('。')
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
    { kind: 'description', locale: 'en', input: 's'.repeat(241) },
    {
      kind: 'description',
      locale: 'en',
      input: en.hero.subcopy,
      recent: Array(6).fill(firstLine),
    },
    {
      kind: 'description',
      locale: 'en',
      input: en.hero.subcopy,
      recent: ['s'.repeat(161)],
    },
  ] satisfies DemoRequest[])(
    'rejects invalid $kind input before inference',
    async (request) => {
      const engine = localEngine('True')
      await expect(runDemo(engine, request)).rejects.toThrow()
      expect(engine.chat.completions.create).not.toHaveBeenCalled()
    }
  )
})
