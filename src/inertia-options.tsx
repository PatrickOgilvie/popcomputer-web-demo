import type { PageName } from '@popcomputer/web/effect'
import type { WebPage } from '@popcomputer/web/react'
import type { ServerRendererOptions } from '@popcomputer/web/react-server'
import type { ReactElement } from 'react'
import PageTransitions from './components/PageTransitions'
import CheckEmail from './pages/Auth/CheckEmail'
import Login from './pages/Auth/Login'
import Register from './pages/Auth/Register'
import VerifyEmail from './pages/Auth/VerifyEmail'
import Dashboard from './pages/Dashboard'
import ErrorPage from './pages/Errors/Error'
import CreateProject from './pages/Projects/Create'
import EditProject from './pages/Projects/Edit'
import ProjectsIndex from './pages/Projects/Index'
import PublicProject from './pages/Projects/Public'
import ShowProject from './pages/Projects/Show'
import SessionsIndex from './pages/Sessions/Index'
import { appTitle } from './title'

// Every registered page's component: a page without one is a type error.
const components: { readonly [Name in PageName]: WebPage<Name> } = {
  'Auth/Login': Login,
  'Auth/Register': Register,
  'Auth/CheckEmail': CheckEmail,
  'Auth/VerifyEmail': VerifyEmail,
  Dashboard,
  'Projects/Index': ProjectsIndex,
  'Projects/Create': CreateProject,
  'Projects/Show': ShowProject,
  'Projects/Edit': EditProject,
  'Projects/Public': PublicProject,
  'Sessions/Index': SessionsIndex,
}

const isPage = (name: string): name is PageName => name in components

/**
 * What the server and the browser both draw a page with, so the HTML the
 * Worker sends is the HTML the browser hydrates. It imports no CSS, which the
 * Worker's bundle cannot take: src/main.tsx imports the styles.
 */
// Typed by the renderer's options, not inferred from the pages: src/app.ts
// gives it to setupWeb, whose type the pages' own types read.
export const inertia: Required<ServerRendererOptions> = {
  title: (title: string) => (title ? `${title} · ${appTitle}` : appTitle),
  // The error page is not a registered page: it answers any other name.
  resolve: (name: string) => (isPage(name) ? components[name] : ErrorPage),
  wrap: (app: ReactElement) => <PageTransitions>{app}</PageTransitions>,
}
