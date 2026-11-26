'use client'

import { useEffect, useState } from 'react'
import { Clipboard, Check, ArrowUpRight, Play, BookOpen } from 'lucide-react'
import { useTranslations } from 'next-intl'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/common/ui/tabs'
import { Button } from '@/components/common/ui/button'
import { useToast } from '@/hooks/use-toast'
import { BrowserExample } from './browser-example'
import { useLocalDemos } from './local-demo-provider'
import {
  codeExamples,
  exampleLanguages,
  tools,
  type ExampleLanguage,
  type ToolName,
} from '@/lib/content'

const languagePreferenceKey = 'vibe-example-language'

/** Finds the example addressed by a toolkit card or a shared page link. */
function linkedTool() {
  return tools.find((tool) => window.location.hash === `#example-${tool.name}`)
}

/** Shows parallel, copyable Python and TypeScript examples for the selected tool. */
export default function CodeExamples() {
  const t = useTranslations('codeExamples')
  const d = useTranslations('localDemo')
  const demo = useLocalDemos()
  const [showBrowser, setShowBrowser] = useState(false)
  const browserMode = Boolean(demo && showBrowser)
  const { toast } = useToast()
  const [toolName, setToolName] = useState<ToolName>('vibechecks')
  const [language, setLanguage] = useState<ExampleLanguage>('Python')
  const [copied, setCopied] = useState<{
    tool: ToolName
    language: ExampleLanguage
  } | null>(null)
  const justCopied =
    !browserMode && copied?.tool === toolName && copied.language === language
  const copyLabel = justCopied ? t('copied.title') : t('copy')

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(null), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  useEffect(() => {
    try {
      if (localStorage.getItem(languagePreferenceKey) === 'TypeScript') {
        setLanguage('TypeScript')
      }
    } catch {
      // The in-page switch still works with browser storage disabled.
    }
    /** Honors direct links, including browser back and forward navigation. */
    function syncFromHash() {
      const tool = linkedTool()
      if (tool) setToolName(tool.name)
    }
    syncFromHash()
    window.addEventListener('hashchange', syncFromHash)
    return () => window.removeEventListener('hashchange', syncFromHash)
  }, [])

  /** Remembers an explicit choice across visits and site locales. */
  function selectLanguage(value: ExampleLanguage) {
    setShowBrowser(false)
    setLanguage(value)
    try {
      localStorage.setItem(languagePreferenceKey, value)
    } catch {
      // Browsers may deny writes in private or embedded contexts.
    }
  }

  /** Keeps the selected example addressable across language changes and shared links. */
  function selectTool(value: string) {
    const tool = tools.find(({ name }) => name === value)
    if (!tool) return
    setToolName(tool.name)
    if (window.location.hash !== `#example-${tool.name}`) {
      window.history.replaceState(
        window.history.state,
        '',
        `#example-${tool.name}`
      )
    }
  }

  /** Reports clipboard success only after the browser has written the visible snippet. */
  async function copyExample() {
    try {
      await navigator.clipboard.writeText(codeExamples[toolName][language])
      setCopied({ tool: toolName, language })
    } catch {
      toast({
        title: t('copyError.title'),
        description: t('copyError.description'),
        variant: 'destructive',
      })
    }
  }

  return (
    <section
      id="examples"
      className="mx-auto w-full max-w-4xl scroll-mt-20 px-4 py-16 md:scroll-mt-28 md:py-24"
    >
      <div className="mx-auto mb-8 max-w-2xl text-center">
        <h2 className="font-headline text-3xl font-bold tracking-tighter sm:text-4xl">
          {t('title')}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-foreground/70 sm:text-base">
          {browserMode
            ? d('intro')
            : t.rich('subtitle', {
                install:
                  language === 'Python'
                    ? `python -m pip install ${toolName} google-genai`
                    : `npm install @vibe-engineers/${toolName} @google/genai`,
                code: (text) => (
                  <code className="break-words font-code text-[0.9em]">
                    {text}
                  </code>
                ),
              })}
        </p>
      </div>
      <Tabs value={toolName} onValueChange={selectTool}>
        <TabsList
          aria-label={t('toolsLabel')}
          className="grid h-auto w-full grid-cols-3 gap-1 border border-border bg-card p-1"
        >
          {tools.map(({ name }) => (
            <TabsTrigger
              key={name}
              id={`example-${name}`}
              value={name}
              className="min-h-10 min-w-0 scroll-mt-24 px-1 font-code text-sm text-foreground/70 data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none"
            >
              {t(`${name}.label`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="mt-3 overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-1 border-b border-border px-2 py-2 sm:px-5">
            <fieldset className="flex max-w-full flex-none flex-wrap gap-0 whitespace-nowrap min-[380px]:gap-1">
              <legend className="sr-only">
                {demo ? d('views') : t('languageLabel')}
              </legend>
              {exampleLanguages.map((item) => (
                <label key={item} className="cursor-pointer">
                  <input
                    type="radio"
                    name="example-language"
                    value={item}
                    checked={!browserMode && item === language}
                    onChange={() => selectLanguage(item)}
                    className="peer sr-only"
                  />
                  <span className="inline-flex min-h-9 items-center rounded-md border border-transparent px-1.5 text-sm font-medium text-foreground/70 hover:text-foreground peer-checked:border-border peer-checked:bg-muted peer-checked:text-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 min-[380px]:px-2.5">
                    {item}
                  </span>
                </label>
              ))}
              {demo && (
                <label className="cursor-pointer">
                  <input
                    type="radio"
                    name="example-language"
                    value="browser"
                    checked={browserMode}
                    onChange={() => setShowBrowser(true)}
                    className="peer sr-only"
                  />
                  <span className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-transparent px-1.5 text-sm font-medium text-primary hover:bg-primary/5 peer-checked:border-primary/30 peer-checked:bg-primary/10 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 min-[380px]:px-2.5">
                    <Play
                      className="hidden size-3.5 sm:block"
                      aria-hidden="true"
                    />
                    {d('mode')}
                  </span>
                </label>
              )}
            </fieldset>
            {browserMode ? (
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="ml-auto px-2 text-foreground/75 sm:px-3"
              >
                <a
                  href={`https://github.com/vibe-engineers/${toolName}-ts#using-webllm-in-a-browser`}
                  title={d('browserCode', { tool: toolName })}
                  aria-label={d('browserCode', { tool: toolName })}
                >
                  <BookOpen aria-hidden="true" />
                  <span className="hidden sm:inline">{d('guide')}</span>
                </a>
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={copyExample}
                title={copyLabel}
                className="ml-auto px-2 text-foreground/75 sm:min-w-24 sm:px-3"
              >
                {justCopied ? (
                  <Check aria-hidden="true" />
                ) : (
                  <Clipboard aria-hidden="true" />
                )}
                <span className="sr-only sm:not-sr-only">{copyLabel}</span>
              </Button>
            )}
            <span role="status" className="sr-only">
              {justCopied
                ? t('copied.description', { tool: toolName, language })
                : ''}
            </span>
          </div>
          {tools.map((tool) => {
            const href = tool.packageUrls[language]
            return (
              <TabsContent
                key={tool.name}
                value={tool.name}
                aria-labelledby={`example-${tool.name}`}
                className="m-0 focus-visible:ring-inset"
              >
                {browserMode ? (
                  <BrowserExample tool={tool.name} />
                ) : (
                  <>
                    <pre
                      tabIndex={0}
                      aria-label={t('codeLabel', { tool: tool.name, language })}
                      className="overflow-x-auto whitespace-pre-wrap break-words md:whitespace-pre bg-gray-900 px-4 py-5 font-code text-[13px] leading-relaxed text-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-6 sm:text-sm dark:bg-black"
                    >
                      <code>{codeExamples[tool.name][language]}</code>
                    </pre>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm text-foreground/70 sm:px-6">
                      <p>
                        {t.rich(`${tool.name}.description`, {
                          code: (text) => (
                            <code className="font-code">{text}</code>
                          ),
                        })}
                      </p>
                      <a
                        href={href}
                        className="inline-flex min-h-8 items-center gap-0.5 rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        {t('packageLink', {
                          tool: tool.name,
                          registry: language === 'Python' ? 'PyPI' : 'npm',
                        })}
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </>
                )}
              </TabsContent>
            )
          })}
        </div>
      </Tabs>
    </section>
  )
}
