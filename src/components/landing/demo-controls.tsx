'use client'

import { Play, Square } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/common/ui/button'
import { useLocalDemos } from './local-demo-provider'
import type { DemoRequest } from '@/lib/demo/protocol'
import type { DemoFailure } from '@/lib/demo/session'

/** The same model disclosure, progress, and stop action serve the three interactive examples. */
export function DemoControls({
  kind,
  disabled,
  error,
}: {
  kind: DemoRequest['kind']
  disabled?: boolean
  error?: DemoFailure['reason']
}) {
  const demo = useLocalDemos()
  const t = useTranslations('localDemo')
  if (!demo) return null
  const { state } = demo
  const busy = 'kind' in state && state.kind !== 'description'
  const loadingFiles = state.phase === 'loading' && state.progress > 0
  const checking = demo.modelCache === 'checking'
  const needsDownload = !checking && demo.modelCache !== 'ready'
  const offlineDownload = needsDownload && !demo.online
  const Icon = busy ? Square : Play
  return (
    <div className="space-y-2">
      {!busy && error && error !== 'busy' && (
        <p
          role={error === 'cancelled' ? 'status' : 'alert'}
          className="text-sm text-foreground/80"
        >
          {t(`error.${error}`)}
        </p>
      )}
      {!busy && (checking || needsDownload) && (
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t(
            checking
              ? 'checkingCache'
              : offlineDownload
                ? 'offlineDownload'
                : 'download'
          )}
        </p>
      )}
      {busy && (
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
          type={busy ? 'button' : 'submit'}
          onClick={
            busy
              ? (event) => {
                  // Stopping restores the submit button before the browser's default click action.
                  event.preventDefault()
                  demo.stop()
                }
              : undefined
          }
          disabled={!busy && (disabled || checking || offlineDownload)}
          size="sm"
          variant={busy ? 'outline' : 'default'}
        >
          <Icon aria-hidden="true" />
          {t(busy ? 'stop' : needsDownload ? 'loadRun' : 'run')}
        </Button>
      </div>
    </div>
  )
}
