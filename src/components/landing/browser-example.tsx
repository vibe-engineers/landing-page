'use client'

import { useId, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Terminal } from 'lucide-react'
import {
  inputLimits,
  type DemoRequest,
  type RetryScenario,
} from '@/lib/demo/protocol'
import type { ToolName } from '@/lib/content'
import { DemoControls } from './demo-controls'
import { useLocalDemos } from './local-demo-provider'

/** The editable example calls the published browser API through the shared worker. */
export function BrowserExample({ tool }: { tool: ToolName }) {
  const t = useTranslations('localDemo')
  const locale = useLocale() === 'zh' ? 'zh' : 'en'
  const demo = useLocalDemos()
  const saved = demo?.runs[tool]
  const last = saved?.request.locale === locale ? saved : undefined
  const [input, setInput] = useState(() =>
    last && 'input' in last.request
      ? last.request.input
      : tool === 'viberetry'
        ? ''
        : t(`${tool}.initial`)
  )
  const [scenario, setScenario] = useState<RetryScenario>(() =>
    last?.request.kind === 'viberetry' ? last.request.scenario : 'transient'
  )
  const id = useId()
  if (!demo) return null
  const request: DemoRequest =
    tool === 'viberetry'
      ? { kind: tool, locale, scenario }
      : { kind: tool, locale, input: input.trim() }
  const matches =
    last &&
    (last.request.kind === 'viberetry'
      ? last.request.scenario === scenario
      : last.request.input === input.trim())
  const result = matches ? last.result : undefined
  const valid = tool === 'viberetry' || input.trim().length > 0
  const resultText =
    result?.kind === 'viberetry'
      ? t(
          result.recovered
            ? 'recovered'
            : result.attempts === 1
              ? 'declined'
              : 'stopped',
          {
            attempts: result.attempts,
          }
        )
      : result?.value
  const fieldClass =
    'mt-2 block min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 font-code text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring'
  return (
    <div className="px-4 py-5 sm:px-6 sm:py-6">
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (valid) demo.run(request)
        }}
      >
        <div>
          <label htmlFor={id} className="font-semibold">
            {t(`${tool}.label`)}
          </label>
          {tool === 'viberetry' ? (
            <select
              id={id}
              aria-describedby={`${id}-hint`}
              className={fieldClass}
              value={scenario}
              onChange={(event) =>
                setScenario(event.target.value as RetryScenario)
              }
            >
              <option value="transient">{t('viberetry.transient')}</option>
              <option value="permanent">{t('viberetry.permanent')}</option>
            </select>
          ) : (
            <input
              id={id}
              aria-describedby={`${id}-hint`}
              className={fieldClass}
              value={input}
              maxLength={inputLimits[tool]}
              onChange={(event) => setInput(event.target.value)}
              autoComplete="off"
            />
          )}
          <p
            id={`${id}-hint`}
            className="mt-2 text-sm leading-relaxed text-muted-foreground"
          >
            {t(`${tool}.hint`)}
          </p>
        </div>
        <DemoControls
          kind={tool}
          error={matches ? last.error : undefined}
          disabled={!valid}
        />
      </form>
      <div aria-live="polite" aria-atomic="true">
        {result && (
          <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md bg-primary/10 px-3 py-3">
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-primary">
              <Terminal className="size-4" aria-hidden="true" />
              {t('result')}
            </span>
            <output className="break-words font-code text-sm font-semibold">
              {String(resultText)}
            </output>
          </div>
        )}
      </div>
    </div>
  )
}
