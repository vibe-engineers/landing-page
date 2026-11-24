import { createNavigation } from 'next-intl/navigation'
import { routing } from './i18n/routing'

/**
 * Provides typed navigation helpers that are aware of the locales supported by the app.
 */
export const { Link, redirect, usePathname, useRouter } =
  createNavigation(routing)
