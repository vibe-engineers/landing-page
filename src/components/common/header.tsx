'use client'

import { useState, type MouseEvent as ReactMouseEvent } from 'react'
import { Link, usePathname } from '@/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { Menu, Github, Languages, FileText, Shield, Users } from 'lucide-react'
import { FaDiscord } from 'react-icons/fa6'
import { ThemeToggle } from '@/components/common/theme-toggle'
import { Button } from '@/components/common/ui/button'
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@/components/common/ui/sheet'
import { navLinks, siteConfig } from '@/lib/content'
import { ThemedLogo } from '@/components/common/themed-logo'
import { scrollToTop } from '@/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/common/ui/dropdown-menu'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/common/ui/accordion'
import { useToast } from '@/hooks/use-toast'

/** Builds language links from the current location when their menu opens. */
function LanguageMenu() {
  const t = useTranslations('language')
  const pathname = usePathname()
  const { toast } = useToast()
  const [suffix, setSuffix] = useState({ search: '', hash: '' })

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) {
          const { search, hash } = window.location
          setSuffix({ search, hash })
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('choose')}>
          <Languages className="h-5 w-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {(['en', 'zh'] as const).map((language) => (
          <DropdownMenuItem asChild key={language}>
            <Link
              href={{ pathname, ...suffix }}
              locale={language}
              scroll={false}
              className="flex items-center"
              onClick={() =>
                toast({
                  title: t('toast.title'),
                  description: t('toast.description', { lang: t(language) }),
                })
              }
            >
              <span className="mr-2" aria-hidden="true">
                {language === 'en' ? '🇺🇸' : '🇨🇳'}
              </span>
              {t(language)}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Displays the site header with navigation, language selection, and theming controls.
 *
 * @returns The sticky header element rendered at the top of the viewport.
 */
export default function Header() {
  const t = useTranslations()
  const locale = useLocale()
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  const legalLinks = [
    { href: '/team', label: t('legal.team'), icon: Users },
    { href: '/terms-of-service', label: t('legal.terms'), icon: FileText },
    { href: '/privacy-policy', label: t('legal.privacy'), icon: Shield },
  ]

  /**
   * Handles closing the mobile menu after navigating to a section.
   *
   * @param event - The anchor click event triggered from the sheet menu.
   */
  function handleMobileNavigationClick(
    event: ReactMouseEvent<HTMLAnchorElement>
  ) {
    if (!event.currentTarget.hash) scrollToTop(event)
    setIsMenuOpen(false)
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background">
      <div className="mx-auto flex h-14 w-full max-w-screen-2xl items-center justify-between px-4">
        <div className="flex items-center gap-4 lg:gap-10">
          <Link
            href="/"
            onClick={scrollToTop}
            aria-label={t('siteConfig.name')}
            className="flex items-center space-x-2"
          >
            <ThemedLogo
              darkSrc="/images/dark-theme-logo.webp"
              lightSrc="/images/light-theme-logo.webp"
              alt=""
              width={40}
              height={40}
              className="h-10 w-10"
            />
            <span className="hidden font-bold sm:inline-block">
              {t('siteConfig.name')}
            </span>
          </Link>
          <nav
            aria-label={t('controls.menu')}
            className="hidden items-center gap-3 text-sm md:flex lg:gap-8"
          >
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={`/${locale}${link.href}`}
                className="px-2 text-muted-foreground transition-colors hover:text-foreground"
              >
                {t(`navLinks.${link.key}`)}
              </a>
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger className="px-2 text-muted-foreground transition-colors hover:text-foreground">
                {t('legal.title')}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {legalLinks.map((item) => (
                  <DropdownMenuItem asChild key={item.href}>
                    <Link href={item.href} className="flex items-center">
                      <item.icon className="mr-2 h-4 w-4" />
                      {item.label}
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-2">
            <Button asChild variant="ghost" size="icon">
              <a
                href={siteConfig.links.github}
                target="_blank"
                rel="noreferrer"
                aria-label="GitHub"
              >
                <Github className="h-5 w-5" />
              </a>
            </Button>
            <Button asChild variant="ghost" size="icon">
              <a
                href={siteConfig.links.discord}
                target="_blank"
                rel="noreferrer"
                aria-label="Discord"
              >
                <FaDiscord className="h-5 w-5" />
              </a>
            </Button>
            <ThemeToggle />
            <LanguageMenu />
          </div>

          {/* Mobile Menu */}
          <Sheet open={isMenuOpen} onOpenChange={setIsMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden">
                <Menu className="h-5 w-5" />
                <span className="sr-only">{t('controls.menu')}</span>
              </Button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="flex w-[85%] flex-col gap-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] supports-[height:100dvh]:h-dvh"
              aria-describedby={undefined}
              closeLabel={t('controls.close')}
            >
              <SheetTitle className="sr-only">{t('controls.menu')}</SheetTitle>
              <Link
                href="/"
                onClick={handleMobileNavigationClick}
                className="flex min-h-11 w-fit shrink-0 items-center space-x-2 pr-10"
              >
                <ThemedLogo
                  darkSrc="/images/dark-theme-logo.webp"
                  lightSrc="/images/light-theme-logo.webp"
                  alt=""
                  width={40}
                  height={40}
                  className="h-10 w-10"
                />
                <span className="font-bold">{t('siteConfig.name')}</span>
              </Link>
              <nav
                aria-label={t('controls.menu')}
                className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 py-1"
              >
                <div className="flex flex-col gap-1">
                  {navLinks.map((link) => (
                    <a
                      key={link.href}
                      href={`/${locale}${link.href}`}
                      onClick={handleMobileNavigationClick}
                      className="flex min-h-11 items-center gap-2 rounded-md p-2 text-foreground/80 transition-colors hover:bg-accent hover:text-foreground"
                    >
                      <link.icon className="h-4 w-4" />
                      {t(`navLinks.${link.key}`)}
                    </a>
                  ))}
                  <Accordion type="single" collapsible>
                    <AccordionItem value="about-us" className="border-none">
                      <AccordionTrigger className="flex min-h-11 items-center gap-2 rounded-md p-2 text-foreground/80 transition-colors hover:bg-accent hover:text-foreground [&[data-state=open]>svg]:rotate-180">
                        {t('legal.title')}
                      </AccordionTrigger>
                      <AccordionContent className="pb-0">
                        <div className="mt-1 flex flex-col gap-1 pl-4">
                          {legalLinks.map((item) => (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => setIsMenuOpen(false)}
                              className="flex min-h-11 items-center gap-2 rounded-md p-2 text-foreground/80 transition-colors hover:bg-accent hover:text-foreground"
                            >
                              <item.icon className="h-4 w-4" />
                              {item.label}
                            </Link>
                          ))}
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </div>
              </nav>

              <div className="flex shrink-0 items-center justify-center gap-1 border-t pt-3 [&>a]:size-11 [&>button]:size-11">
                <Button asChild variant="ghost" size="icon">
                  <a
                    href={siteConfig.links.github}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="GitHub"
                  >
                    <Github className="h-5 w-5" />
                  </a>
                </Button>
                <Button asChild variant="ghost" size="icon">
                  <a
                    href={siteConfig.links.discord}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Discord"
                  >
                    <FaDiscord className="h-5 w-5" />
                  </a>
                </Button>
                <ThemeToggle />
                <LanguageMenu />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  )
}
