'use client'

import { useId, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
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
  const ownRun = 'kind' in demo.state && demo.state.kind === tool
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (
          valid &&
          !('kind' in demo.state && demo.state.kind !== 'description')
        )
          demo.run(request)
      }}
    >
      <DemoControls
        kind={tool}
        error={matches ? last.error : undefined}
        disabled={!valid}
        result={result ? String(resultText) : undefined}
      >
        <label htmlFor={id} className="example-field-label">
          {t(`${tool}.label`)}
        </label>
        <p id={`${id}-hint`} className="example-field-hint">
          {t(`${tool}.hint`)}
        </p>
        {tool === 'viberetry' ? (
          <select
            id={id}
            aria-describedby={`${id}-hint`}
            className="example-field"
            disabled={ownRun}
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
            className="example-field"
            value={input}
            readOnly={ownRun}
            maxLength={inputLimits[tool]}
            onChange={(event) => setInput(event.target.value)}
            autoComplete="off"
          />
        )}
      </DemoControls>
    </form>
  )
}
