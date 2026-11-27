'use client'

import { useEffect, useState } from 'react'
import {
  Clipboard,
  Check,
  ArrowUpRight,
  Play,
  BookOpen,
  Terminal,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/common/ui/tabs'
import { Button } from '@/components/common/ui/button'
import { useToast } from '@/hooks/use-toast'
import { ThemedLogo } from '@/components/common/themed-logo'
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
type CopyTarget = 'code' | 'install'

/** Finds the example addressed by a toolkit card or a shared page link. */
function linkedTool() {
  return tools.find((tool) => window.location.hash === `#example-${tool.name}`)
}

/** Highlight the literals and control flow in the six authored snippets. */
function highlightedCode(source: string) {
  return source
    .split(
      /("""[\s\S]*?"""|f?"(?:\\.|[^"\\\n])*"|`[^`]*`|@\w+|\b(?:from|import|const|new|if|await|def|return|function)\b)/g
    )
    .map((part, index) =>
      index % 2 ? (
        <span
          key={index}
          className={
            /^(?:f?"|`)/.test(part) ? 'example-literal' : 'example-keyword'
          }
        >
          {part}
        </span>
      ) : (
        part
      )
    )
}

/** Keeps the action the same width while it confirms a successful copy. */
function CopyButton({
  label,
  copied,
  onCopy,
}: {
  label: string
  copied: boolean
  onCopy: () => void
}) {
  const t = useTranslations('codeExamples')
  const feedback = copied ? t('copied.title') : label
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onCopy}
      aria-label={feedback}
      title={feedback}
      className="example-utility"
    >
      {copied ? <Check aria-hidden="true" /> : <Clipboard aria-hidden="true" />}
      <span aria-hidden="true" className="relative hidden sm:inline">
        <span className={copied ? 'invisible' : undefined}>{label}</span>
        {copied && <span className="absolute inset-0">{feedback}</span>}
      </span>
    </Button>
  )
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
    target: CopyTarget
  } | null>(null)
  const copiedTarget =
    !browserMode && copied?.tool === toolName && copied.language === language
      ? copied.target
      : null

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

  const install =
    language === 'Python'
      ? `python -m pip install ${toolName}`
      : `npm install @vibe-engineers/${toolName}`

  /** Confirms a copy for the tool and language that supplied the clipboard text. */
  async function copy(target: CopyTarget) {
    setCopied(null)
    try {
      const text =
        target === 'install' ? install : codeExamples[toolName][language]
      await navigator.clipboard.writeText(text)
      setCopied({ tool: toolName, language, target })
    } catch {
      toast({
        title: t('copyError.title'),
        description: t('copyError.description'),
        variant: 'destructive',
      })
    }
  }

  const views: readonly (ExampleLanguage | 'browser')[] = demo
    ? [...exampleLanguages, 'browser']
    : exampleLanguages
  return (
    <section
      id="examples"
      className="mx-auto w-full max-w-4xl scroll-mt-20 px-4 py-16 md:scroll-mt-28 md:py-24"
    >
      <div className="mx-auto mb-6 max-w-2xl text-center">
        <h2 className="font-headline text-3xl font-bold tracking-tighter sm:text-4xl">
          {t('title')}
        </h2>
        <p className="mt-3 text-base leading-relaxed text-foreground/70">
          {demo ? d('intro') : t('intro')}
        </p>
      </div>
      <Tabs value={toolName} onValueChange={selectTool}>
        <TabsList
          aria-label={t('toolsLabel')}
          className="mx-auto grid h-auto w-full max-w-md grid-cols-3 gap-0.5 rounded-2xl border border-primary/15 bg-primary/5 p-1"
        >
          {tools.map((tool) => (
            <TabsTrigger
              key={tool.name}
              id={`example-${tool.name}`}
              value={tool.name}
              className="min-h-11 min-w-0 scroll-mt-24 gap-1 rounded-xl px-1 py-1 font-code text-[13px] text-foreground/75 hover:text-primary data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-sm sm:gap-2 sm:text-sm"
            >
              <ThemedLogo
                lightSrc={tool.lightImageSrc}
                darkSrc={tool.darkImageSrc}
                alt=""
                width={32}
                height={32}
                className="hidden size-7 object-contain min-[420px]:block"
              />
              {t(`${tool.name}.label`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="example-workspace">
          <div className="example-toolbar">
            <fieldset className="flex min-w-0 flex-wrap items-center gap-0.5">
              <legend className="sr-only">
                {demo ? d('views') : t('languageLabel')}
              </legend>
              {views.map((view) => (
                <label key={view} className="cursor-pointer">
                  <input
                    type="radio"
                    name="example-language"
                    value={view}
                    checked={
                      view === 'browser'
                        ? browserMode
                        : !browserMode && language === view
                    }
                    onChange={() =>
                      view === 'browser'
                        ? setShowBrowser(true)
                        : selectLanguage(view)
                    }
                    className="peer sr-only"
                  />
                  <span className="example-view">
                    {view === 'browser' && (
                      <Play
                        aria-hidden="true"
                        className="hidden size-3.5 min-[420px]:block"
                      />
                    )}
                    {view === 'browser' ? d('mode') : view}
                  </span>
                </label>
              ))}
            </fieldset>
            {browserMode ? (
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="example-utility"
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
              <CopyButton
                label={t('copy')}
                copied={copiedTarget === 'code'}
                onCopy={() => copy('code')}
              />
            )}
            <span role="status" className="sr-only">
              {copiedTarget
                ? t(
                    copiedTarget === 'install'
                      ? 'copied.installDescription'
                      : 'copied.description',
                    { tool: toolName, language }
                  )
                : ''}
            </span>
          </div>
          {tools.map((tool) => (
            <TabsContent
              key={tool.name}
              value={tool.name}
              aria-labelledby={`example-${tool.name}`}
              className="m-0 min-w-0 focus-visible:ring-inset"
            >
              {browserMode ? (
                <BrowserExample tool={tool.name} />
              ) : (
                <>
                  <pre
                    tabIndex={0}
                    aria-label={t('codeLabel', { tool: tool.name, language })}
                    className="example-source"
                  >
                    <code>
                      {highlightedCode(codeExamples[tool.name][language])}
                    </code>
                  </pre>
                  <div className="example-setup">
                    <Terminal
                      aria-hidden="true"
                      className="hidden size-4 shrink-0 text-primary sm:block"
                    />
                    <code className="min-w-0 select-all font-code text-foreground">
                      {install}
                    </code>
                    <CopyButton
                      label={t('copyInstall')}
                      copied={copiedTarget === 'install'}
                      onCopy={() => copy('install')}
                    />
                  </div>
                  <div className="example-footer">
                    <p>
                      {t.rich(`${tool.name}.description`, {
                        code: (text) => (
                          <code className="font-code text-foreground">
                            {text}
                          </code>
                        ),
                      })}
                    </p>
                    <a
                      href={tool.packageUrls[language]}
                      className="inline-flex min-h-9 items-center gap-1 rounded font-medium text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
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
          ))}
        </div>
      </Tabs>
    </section>
  )
}
