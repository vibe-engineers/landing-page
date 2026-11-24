import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { MouseEvent as ReactMouseEvent } from 'react'

/**
 * Concatenates and merges Tailwind class names while removing duplicates.
 *
 * @param inputs - A list of class name values that can include strings, arrays, or conditionals.
 * @returns A single Tailwind-safe class string.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Scrolls the brand link back to the top when its destination is already open.
 */
export function scrollToTop(event: ReactMouseEvent<HTMLAnchorElement>) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return
  const { href } = event.currentTarget
  if (href === window.location.href) {
    event.preventDefault()
    window.scrollTo({ top: 0 })
  }
}
