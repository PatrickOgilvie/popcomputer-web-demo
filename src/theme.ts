// Light or dark pages, as the visitor chose in the account menu. The choice is
// kept in their browser and written on the page as <html data-theme>: `light`
// or `dark` when they chose one, and absent to follow their device, which is
// what the stylesheet's dark styles read (src/styles.css). This module
// imports nothing, so the Worker's template and the pages share it.

export const themes = ['light', 'dark', 'system'] as const

export type Theme = (typeof themes)[number]

/** The name the browser keeps the choice under. Following the device keeps nothing. */
export const themeStorageKey = 'theme'

/** A kept value as a choice: anything but `light` or `dark` follows the device. */
export function readTheme(value: unknown): Theme {
  return value === 'light' || value === 'dark' ? value : 'system'
}

/**
 * Puts a kept choice on the page before it first paints, so a page chosen
 * dark never flashes light on a light device. It goes in the template's
 * head, ahead of the stylesheet, and does nothing in a browser that keeps
 * nothing.
 */
export const themeScript = `(()=>{try{const t=localStorage.getItem(${JSON.stringify(themeStorageKey)});if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch{}})()`
