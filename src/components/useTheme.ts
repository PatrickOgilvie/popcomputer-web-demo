import { useSyncExternalStore } from 'react'

import { readTheme, themeStorageKey, type Theme } from '~/theme'

/** The choice this browser keeps, or the device's when it keeps none, or cannot. */
function kept(): Theme {
  try {
    return readTheme(localStorage.getItem(themeStorageKey))
  } catch {
    return 'system'
  }
}

/** Writes a choice on the page, and has the browser's own chrome follow it. */
function show(theme: Theme): void {
  const root = document.documentElement

  if (theme === 'system') delete root.dataset.theme
  else root.dataset.theme = theme

  // Each theme-color tag says which scheme its colour is for (src/app.ts).
  for (const tag of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"][data-scheme]')) {
    const scheme = tag.dataset.scheme ?? 'light'

    tag.media = theme === 'system' ? `(prefers-color-scheme: ${scheme})` : theme === scheme ? 'all' : 'not all'
  }
}

// Read once, then held here: a browser that keeps nothing still changes the page it is on.
let chosen: Theme | undefined

const listeners = new Set<() => void>()

const current = (): Theme => (chosen ??= kept())

function announce(theme: Theme): void {
  chosen = theme
  show(theme)
  for (const listener of listeners) listener()
}

/** Shows the kept choice as the app starts: the template's script has set the page, and this the browser's chrome. */
export function showKeptTheme(): void {
  show(current())
}

/** Changes the theme now, and keeps the choice for this browser's next visit. */
export function chooseTheme(theme: Theme): void {
  try {
    if (theme === 'system') localStorage.removeItem(themeStorageKey)
    else localStorage.setItem(themeStorageKey, theme)
  } catch {
    // Kept for this page only, where the browser keeps nothing.
  }
  announce(theme)
}

// A choice made in another tab is this one's too.
function followOtherTabs(event: StorageEvent): void {
  if (event.key === themeStorageKey || event.key === null) announce(kept())
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener('storage', followOtherTabs)
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener('storage', followOtherTabs)
  }
}

/** The visitor's choice of theme, which changes as they or another tab choose. */
export default function useTheme(): Theme {
  return useSyncExternalStore(subscribe, current, () => 'system')
}
