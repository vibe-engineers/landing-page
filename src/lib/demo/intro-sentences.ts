import type { DemoLocale } from './protocol'

/** Split at English or Chinese sentence boundaries, keeping punctuation and spaces for display. */
export function introSentences(text: string, locale: DemoLocale): string[] {
  if (typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(locale, { granularity: 'sentence' })
    return Array.from(segmenter.segment(text), (part) => part.segment)
  }
  return (
    text.match(/[^.!?。！？]*[.!?。！？]+[”’"」』]*\s*|[^.!?。！？]+$/gu) ?? []
  )
}
