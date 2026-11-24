'use client'

import { useEffect, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { Button } from '@/components/common/ui/button'
import { DemoControls } from './demo-controls'
import { useLocalDemos } from './local-demo-provider'

/** Marks authorship alongside the current line, including in the static HTML. */
function Quote({ text, byline }: { text: string; byline: string }) {
  return (
    <>
      <blockquote className="mx-auto max-w-4xl text-2xl font-semibold italic text-foreground/80">
        &quot;{text}&quot;
      </blockquote>
      <p className="mt-4 text-lg text-foreground/70">{byline}</p>
    </>
  )
}

/** Keeps the authored line visible until VibeGen returns a usable on-device remix. */
function InteractiveLine({
  original,
  author,
}: {
  original: string
  author: string
}) {
  const demo = useLocalDemos()!
  const t = useTranslations('localDemo')
  const locale = useLocale() === 'zh' ? 'zh' : 'en'
  const [confirm, setConfirm] = useState(false)
  const actionRef = useRef<HTMLButtonElement>(null)
  const record = demo.runs.remix
  const request =
    record?.request.kind === 'remix' && record.request.locale === locale
      ? record.request
      : undefined
  const remix =
    request &&
    (record?.result?.kind === 'remix' ? record.result.value : request.previous)
  const active = 'kind' in demo.state && demo.state.kind === 'remix'
  const showControls = active || (demo.state.phase === 'cold' && confirm)
  useEffect(() => {
    if (record?.result?.kind === 'remix') setConfirm(false)
  }, [record?.result])

  /** Starts from the authored sentence each time, retaining the current line on failure. */
  function run() {
    setConfirm(true)
    demo.run({
      kind: 'remix',
      locale,
      input: original,
      ...(remix ? { previous: remix } : {}),
    })
  }
  return (
    <>
      <div aria-live="polite" aria-atomic="true">
        <Quote
          text={remix || original}
          byline={remix ? t('remixCredit') : author}
        />
      </div>
      <div className="mx-auto mt-3 flex max-w-lg flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <div
          className={
            showControls
              ? 'mt-1 w-full rounded-lg border border-border bg-card px-4 py-3 text-left'
              : undefined
          }
        >
          <DemoControls
            kind="remix"
            compact={!showControls}
            actionRef={actionRef}
            onRun={() =>
              demo.state.phase === 'cold' && !confirm ? setConfirm(true) : run()
            }
            onDismiss={() => {
              setConfirm(false)
              actionRef.current?.focus({ preventScroll: true })
            }}
            error={request ? record?.error : undefined}
          />
        </div>
        {remix && !active && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              demo.clear('remix')
              setConfirm(false)
              actionRef.current?.focus({ preventScroll: true })
            }}
          >
            <RotateCcw aria-hidden="true" />
            {t('restore')}
          </Button>
        )}
      </div>
    </>
  )
}

/** Unsupported visitors receive just the original, attributed quote. */
export function RemixLine({
  original,
  author,
}: {
  original: string
  author: string
}) {
  const demo = useLocalDemos()
  return demo ? (
    <InteractiveLine original={original} author={author} />
  ) : (
    <Quote text={original} byline={author} />
  )
}
