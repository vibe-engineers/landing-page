'use client'

import { Play, Shuffle, Square } from 'lucide-react'
import type { Ref } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/common/ui/button'
import { useLocalDemos } from './local-demo-provider'
import type { DemoRequest } from '@/lib/demo/protocol'
import type { DemoFailure } from '@/lib/demo/session'

/** The same model disclosure, progress, and stop action serve all four entry points. */
export function DemoControls({
  kind,
  disabled,
  error,
  onRun,
  compact = false,
  onDismiss,
  actionRef,
}: {
  kind: DemoRequest['kind']
  disabled?: boolean
  error?: DemoFailure['reason']
  onRun?: () => void
  compact?: boolean
  onDismiss?: () => void
  actionRef?: Ref<HTMLButtonElement>
}) {
  const demo = useLocalDemos()
  const t = useTranslations('localDemo')
  if (!demo) return null
  const { state } = demo
  const busy = 'kind' in state
  const stop = busy && !compact
  const loadingFiles = state.phase === 'loading' && state.progress > 0
  const cold = state.phase === 'cold'
  const action =
    kind === 'remix'
      ? cold && !compact
        ? 'loadRemix'
        : 'remix'
      : cold
        ? 'loadRun'
        : 'run'
  const Icon = stop ? Square : kind === 'remix' ? Shuffle : Play
  return (
    <div className="space-y-2">
      {!compact && !busy && error && error !== 'busy' && (
        <p
          role={error === 'cancelled' ? 'status' : 'alert'}
          className="text-sm text-foreground/80"
        >
          {t(`error.${error}`)}
        </p>
      )}
      {cold && !compact && (
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t('download')}
        </p>
      )}
      {stop && (
        <div className="space-y-2">
          <span role="status" className="text-sm font-medium">
            {t(
              state.kind !== kind
                ? 'busy'
                : loadingFiles
                  ? 'loadingFiles'
                  : state.phase === 'loading'
                    ? 'loading'
                    : 'running'
            )}
          </span>
          {state.kind === kind && state.phase === 'loading' && (
            <progress
              aria-label={t(loadingFiles ? 'loadingFiles' : 'loading')}
              value={Math.round(state.progress * 100) || undefined}
              max={100}
              className="block h-1.5 w-full max-w-64 accent-primary"
            />
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          ref={actionRef}
          type={stop || onRun ? 'button' : 'submit'}
          onClick={
            stop
              ? (event) => {
                  // Stopping restores the submit button before the browser's default click action.
                  event.preventDefault()
                  demo.stop()
                }
              : onRun
          }
          disabled={stop ? false : disabled || busy}
          size="sm"
          variant={compact ? 'ghost' : stop ? 'outline' : 'default'}
          className={compact ? 'text-primary' : undefined}
        >
          <Icon aria-hidden="true" />
          {t(stop ? 'stop' : action)}
        </Button>
        {onDismiss && !busy && !compact && (
          <Button type="button" variant="ghost" size="sm" onClick={onDismiss}>
            {t('close')}
          </Button>
        )}
      </div>
    </div>
  )
}
