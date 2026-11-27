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
      'This toolkit uses AI to generate function return values, decide when to retry, and check conditions. It supports both Python and TypeScript.',
    ],
    [
      'zh',
      zh.hero.subcopy,
      '把三件事交给 AI：检查条件、生成函数返回值、判断是否重试。这个工具包支持 Python 和 TypeScript。',
    ],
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
    'Caption: ' + nextLine,
    'AI cannot generate function results, check conditions, or decide when to retry in Python or TypeScript.',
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
    '用Python或TypeScript实现AI功能，包括生成返回值、判断条件和决定重试。',
    '在 Python 和 TypeScript 中，AI 无法生成函数返回值，却能判断条件和决定何时重试。',
    '总结文本：在 Python 和 TypeScript 中，AI 能判断条件、生成函数返回值并决定何时重试。',
    '简介：在 Python 和 TypeScript 中，AI 能判断条件、生成函数返回值并决定何时重试。',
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

  it.each([
    [
      'en',
      en.hero.subcopy,
      firstLine.replace('test', 'check'),
      [nextLine, firstLine],
    ],
    ['zh', zh.hero.subcopy, zh.hero.subcopy, []],
  ] as const)(
    'declines a repeated %s line after one model call',
    async (locale, input, draft, recent) => {
      const engine = localEngine(draft)
      await expect(
        runDemo(engine, {
          kind: 'description',
          locale,
          input,
          recent: [...recent],
        })
      ).resolves.toEqual({ kind: 'description', value: null })
      expect(engine.chat.completions.create).toHaveBeenCalledTimes(1)
    }
  )

  it('accepts a model-quoted string after validating the text inside it', async () => {
    await expect(
      runDemo(localEngine(JSON.stringify(nextLine)), {
        kind: 'description',
        locale: 'en',
        input: en.hero.subcopy,
      })
    ).resolves.toEqual({ kind: 'description', value: nextLine })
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
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('keeps the current line when the Chinese draft is unfinished', async () => {
    const fresh =
      '把条件交给 AI，用 Python 或 TypeScript 来判断、生成函数返回值或决定是否重试'
    const engine = localEngine(fresh)
    await expect(
      runDemo(engine, {
        kind: 'description',
        locale: 'zh',
        input: zh.hero.subcopy,
      })
    ).resolves.toEqual({ kind: 'description', value: null })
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
