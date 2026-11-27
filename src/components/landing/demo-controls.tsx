'use client'

import { useId, type ReactNode } from 'react'
import { AlertCircle, Play, Square, Terminal } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/common/ui/button'
import type { ToolName } from '@/lib/content'
import type { DemoFailure } from '@/lib/demo/session'
import { useLocalDemos } from './local-demo-provider'

const modelOwners = {
  vibechecks: 'VibeChecks',
  vibegen: 'VibeGen',
  viberetry: 'VibeRetry',
} as const

/** Keep the action beside the input and all feedback in one labelled output. */
export function DemoControls({
  kind,
  disabled,
  error,
  result,
  children,
}: {
  kind: ToolName
  disabled: boolean
  error?: DemoFailure['reason']
  result?: string
  children: ReactNode
}) {
  const demo = useLocalDemos()
  const t = useTranslations('localDemo')
  const labelId = useId()
  const noteId = useId()
  if (!demo) return null
  const { state } = demo
  const owner =
    'kind' in state && state.kind !== 'description' ? state.kind : null
  const busy = owner !== null
  const ownRun = owner === kind
  const checking = demo.modelCache === 'checking'
  const needsDownload = !checking && demo.modelCache !== 'ready'
  const offline = needsDownload && !demo.online
  const note = checking
    ? t('checkingCache')
    : needsDownload && (!busy || state.phase === 'loading')
      ? t(offline ? 'offlineDownload' : 'download')
      : ''
  const other =
    owner && owner !== kind
      ? owner === 'hero'
        ? t('heroOwner')
        : modelOwners[owner]
      : null
  const percent =
    ownRun && state.phase === 'loading' && state.progress > 0
      ? Math.round(state.progress * 100)
      : null
  const failure =
    !busy && error && error !== 'busy' && error !== 'cancelled' ? error : null
  const showResult = !busy && !failure && result !== undefined
  let message = t('empty')
  if (other) message = t('busy', { tool: other })
  else if (ownRun)
    message =
      state.phase === 'loading'
        ? t(percent === null ? 'loading' : 'loadingFiles')
        : t(`${kind}.running`)
  else if (showResult) message = result
  else if (error === 'cancelled') message = t('error.cancelled')

  return (
    <div className="example-demo">
      <div className="example-input-pane">
        {children}
        <div className="example-actions">
          <Button
            type={busy ? 'button' : 'submit'}
            onClick={
              busy
                ? (event) => {
                    // The button can become a submit button again before the click default runs.
                    event.preventDefault()
                    demo.stop()
                  }
                : undefined
            }
            disabled={!busy && (disabled || checking || offline)}
            aria-describedby={note && !busy ? noteId : undefined}
            variant={busy ? 'outline' : 'default'}
            className={`h-11 min-w-36 rounded-xl px-4 motion-reduce:transition-none ${busy ? 'border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 hover:text-primary' : ''}`}
          >
            {busy ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
            {other
              ? t('stopOther', { tool: other })
              : t(busy ? 'stop' : needsDownload ? 'loadRun' : 'run')}
          </Button>
          {note && (
            <p id={noteId} className="example-model-note">
              {note}
            </p>
          )}
        </div>
      </div>
      <div className="example-output-pane">
        <span id={labelId} className="example-output-label">
          {t('result')}
          <Terminal aria-hidden="true" className="size-4" />
        </span>
        <div className="example-response">
          <output
            aria-labelledby={labelId}
            aria-live="polite"
            aria-atomic="true"
            className="example-output"
            data-kind={kind}
            data-value={showResult || undefined}
          >
            {ownRun && (
              <span className="example-activity" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            )}
            {!failure && message}
          </output>
          {failure && (
            <p role="alert" className="example-error">
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              {t(`error.${failure}`)}
            </p>
          )}
          {percent !== null && (
            <div className="example-transfer">
              <progress
                aria-label={t('loadingFiles')}
                value={percent}
                max={100}
              />
              <span aria-hidden="true">{percent}%</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
