import { describe, expect, test } from 'bun:test'

import { readTheme, themeScript, themeStorageKey, themes } from './theme'

describe('the theme', () => {
  test('is light or dark when that was chosen, and the device’s for anything else', () => {
    expect(readTheme('light')).toBe('light')
    expect(readTheme('dark')).toBe('dark')
    expect(readTheme('system')).toBe('system')
    // Nothing kept, or something another version kept.
    expect(readTheme(null)).toBe('system')
    expect(readTheme('sepia')).toBe('system')
    expect(themes).toEqual(['light', 'dark', 'system'])
  })

  test('is put on the page before it paints, from where the menu keeps it', () => {
    const page: { dataset: Record<string, string> } = { dataset: {} }
    const run = (kept: string | null) => {
      page.dataset = {}
      // The script as a browser runs it, given the two things it reads.
      new Function('localStorage', 'document', themeScript)({ getItem: (key: string) => (key === themeStorageKey ? kept : null) }, { documentElement: page })

      return page.dataset.theme
    }

    expect(run('dark')).toBe('dark')
    expect(run('light')).toBe('light')
    expect(run(null)).toBeUndefined()
    expect(run('sepia')).toBeUndefined()
  })

  test('leaves the page to the device in a browser that keeps nothing', () => {
    const page: { dataset: Record<string, string> } = { dataset: {} }
    const refuses = {
      getItem: () => {
        throw new Error('storage is off')
      },
    }

    expect(() => new Function('localStorage', 'document', themeScript)(refuses, { documentElement: page })).not.toThrow()
    expect(page.dataset.theme).toBeUndefined()
  })
})
