import { useSyncExternalStore } from 'react'

const motionPreference = '(prefers-reduced-motion: no-preference)'

/** Updates mounted sections when a visitor changes their motion preference. */
function subscribe(onChange: () => void) {
  const query = window.matchMedia?.(motionPreference)
  query?.addEventListener('change', onChange)
  return () => query?.removeEventListener('change', onChange)
}

/** Keeps exported content visible and enables its entrance effects after hydration. */
export function useEntranceMotion() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia?.(motionPreference).matches ?? false,
    () => false
  )
}
