import { useEffect, useState, type RefObject } from 'react'

/** Allow motion while the element is on screen, its tab is visible, and the visitor permits it. */
export function useVisibleMotion(element: RefObject<Element>, enabled = true) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (
      !enabled ||
      !element.current ||
      !window.IntersectionObserver ||
      !window.matchMedia
    )
      return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (typeof motion.addEventListener !== 'function') return
    let onScreen = false
    const update = () =>
      setVisible(
        onScreen && document.visibilityState === 'visible' && !motion.matches
      )
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      update()
    })
    observer.observe(element.current)
    motion.addEventListener('change', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      observer.disconnect()
      motion.removeEventListener('change', update)
      document.removeEventListener('visibilitychange', update)
      setVisible(false)
    }
  }, [element, enabled])

  return enabled && visible
}
