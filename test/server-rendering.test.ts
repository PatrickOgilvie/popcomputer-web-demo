import { describe, expect, test } from 'bun:test'
import { readDocument } from '@popcomputer/web/testing'
import { paths } from '../src/paths'
import { app, freshEnv, register } from './app'

// setupWeb's ssr: a first load of a page guests reach arrives as HTML, which
// crawlers and link previews read; a signed-in page is drawn in the browser.
describe('server rendering', () => {
  test('sends the sign-in page as HTML the browser takes over', async () => {
    const page = await readDocument(await app.request(paths.login, {}, await freshEnv()))

    expect(page.mode).toBe('server')
    expect(page.component).toBe('Auth/Login')
    expect(page.text).toContain('Sign in')
    expect(page.document).toContain('Sign in · ')
  })

  test('leaves a signed-in page for the browser to draw', async () => {
    const browser = await register(await freshEnv(), 'Ada')
    const page = await readDocument(await browser.request(paths.dashboard))

    expect(page.mode).toBe('client')
    expect(page.html).toBe('')
  })
})
