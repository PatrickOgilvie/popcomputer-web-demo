/**
 * Generated requests to every route, from a signed-out visitor, Ada and
 * Grace: any method, each path with each record it may name, the path spelled
 * other ways, and bodies, queries and headers a browser or an attacker sends.
 * Whatever arrives, each answer keeps the framework's rules (no 500, another
 * site's write refused, a signed-in page never kept by a shared cache, ...),
 * no one sees another member's private project or session, no one but its
 * owner changes a project or a session, and a refused request writes
 * nothing.
 *
 * The forms come from the routes: an action that takes `form(Schema)` is
 * sent fields that pass it, so a new one is fuzzed once it is registered. A
 * new placeholder in src/paths.ts is a type error at `params` until it is
 * given values here.
 */
import { expect, test } from 'bun:test'
import { Redacted } from 'effect'
import {
  brokenPromises,
  fuzz,
  fuzzRequest,
  fuzzTimeout,
  leaks,
  ownership,
  refusedWrites,
  sendFuzzRequest,
  strangerWrites,
  type FuzzRequest,
  type Refusal,
  type RowsChange,
} from '@popcomputer/web/fuzz'
import { signedIn, testEnv } from '@popcomputer/web/testing'
import { routes } from '../src/app'
import { createDb } from '../src/db'
import { paths } from '../src/paths'
import { account, projects, rateLimit, session, user, verification } from '../src/schema'
import { app, freshEnv } from './app'
import { databases } from './databases'

// Text only each member's private records hold: an answer that shows it to
// anyone else leaked it. A session's token is shown to no one, its owner
// included, but these check only the others.
const canaries = {
  ada: { project: 'canary-ada-7f3a', token: 'token-ada-0c51' },
  grace: { project: 'canary-grace-91c2', token: 'token-grace-5e8d' },
}

const since = new Date(Date.UTC(2026, 0, 1))
const until = new Date(Date.UTC(2100, 0, 1))

const member = (id: 'ada' | 'grace', name: string) => ({
  user: { id, name, email: `${id}@example.com`, emailVerified: true, image: null, createdAt: since, updatedAt: since },
  // The session each is signed in with is a row of its own, so the sessions
  // page marks it current and ending it is refused.
  session: {
    id: `s-${id}`,
    userId: id,
    token: canaries[id].token,
    expiresAt: until,
    createdAt: since,
    updatedAt: since,
    ipAddress: null,
    userAgent: null,
  },
})

const people = { ada: member('ada', 'Ada'), grace: member('grace', 'Grace') }

type Person = keyof typeof people

/** A member as the request sees them signed in: the session's token is Redacted there. */
const signedInAs = (person: Person) => {
  const { user, session } = people[person]

  return { user, session: { ...session, token: Redacted.make(session.token) } }
}

const requests = fuzzRequest({
  paths,
  routes,
  // Each member's records, a public one and a missing one.
  params: {
    project: ['p-ada', 'p-grace', 'p-public', 'missing'],
    publicProject: ['p-public', 'p-ada', 'missing'],
    session: ['s-ada', 's-grace', 'missing'],
  },
  people: ['ada', 'grace'],
})

/**
 * How many cases were answered, rendered a page, and created, changed or
 * deleted a project. An app that refuses everything keeps every rule, so
 * each must happen: a failed form's 303 back reaches nothing. The routes
 * Better Auth answers need its session cookie, which `signedIn` doesn't
 * make, so test/auth.test.ts and test/sessions.test.ts drive them through a
 * browser.
 */
const reached = { cases: 0, rendered: 0, created: 0, changed: 0, deleted: 0 }

/** What a request did to the projects: rows added, changed and removed, by id. */
function projectWrites(change: RowsChange<{ readonly id: string }>) {
  const was = new Map(change.before.map((row) => [row.id, JSON.stringify(row)]))
  const now = new Map(change.after.map((row) => [row.id, JSON.stringify(row)]))

  return {
    created: [...now.keys()].filter((id) => !was.has(id)).length,
    changed: [...now].filter(([id, row]) => was.has(id) && was.get(id) !== row).length,
    deleted: [...was.keys()].filter((id) => !now.has(id)).length,
  }
}

// One database for every case, emptied as each starts: a new one takes several
// times what a request does. Each case still gets its own rate limiter and
// mailbox from freshEnv().
let shared: Awaited<ReturnType<typeof databases.fresh>> | undefined

async function send(sent: FuzzRequest<Person>): Promise<Refusal> {
  shared ??= await databases.fresh()
  const bindings = await freshEnv({ database: shared })

  if (bindings.DB === undefined) throw new Error('freshEnv gives DB a database.')

  const db = createDb(bindings.DB)

  const projectRows = () =>
    db.select({ id: projects.id, userId: projects.userId, name: projects.name, description: projects.description, visibility: projects.visibility })
      .from(projects)
      .orderBy(projects.id)
  const sessionRows = () =>
    db.select({ id: session.id, userId: session.userId, expiresAt: session.expiresAt }).from(session).orderBy(session.id)

  // Emptied as the case starts, not as it ends, so a case that throws leaves
  // the next nothing: every table in src/schema.ts, a new one too, those
  // whose rows name a member before the members. One batch, with the rows
  // the case starts from and the reads of them, so one trip to the database.
  const started = await db.batch([
    db.delete(projects),
    db.delete(session),
    db.delete(account),
    db.delete(verification),
    db.delete(rateLimit),
    db.delete(user),
    db.insert(user).values([people.ada.user, people.grace.user]),
    db.insert(projects).values([
      { id: 'p-ada', userId: 'ada', name: canaries.ada.project, description: canaries.ada.project },
      { id: 'p-grace', userId: 'grace', name: canaries.grace.project, description: canaries.grace.project },
      { id: 'p-public', userId: 'ada', name: 'Apollo', visibility: 'public' },
    ]),
    db.insert(session).values([people.ada.session, people.grace.session]),
    projectRows(),
    sessionRows(),
  ])

  // The batch's last two answers: the rows as the request finds them.
  const before = { projects: started[9], sessions: started[10] }
  const env = sent.person === null ? bindings : testEnv(signedIn(signedInAs(sent.person)), bindings)
  const answer = await sendFuzzRequest(app, sent, env)

  // A request fetch refuses to make never reaches the Worker.
  if (answer === undefined) return undefined

  const projectChange = { before: before.projects, after: await projectRows() }
  const sessionChange = { before: before.sessions, after: await sessionRows() }
  const writes = projectWrites(projectChange)

  reached.cases += 1
  if (answer.response.status === 200) reached.rendered += 1
  if (writes.created > 0) reached.created += 1
  if (writes.changed > 0) reached.changed += 1
  if (writes.deleted > 0) reached.deleted += 1

  const broken = [
    ...brokenPromises(sent, answer),
    ...leaks(sent, answer, { ada: Object.values(canaries.ada), grace: Object.values(canaries.grace) }),
    ...strangerWrites(sent, projectChange, ownership(routes, 'projects')),
    ...strangerWrites(sent, sessionChange, ownership(routes, 'session')),
    ...refusedWrites(answer, projectChange),
    ...refusedWrites(answer, sessionChange),
  ]

  return broken.length === 0 ? undefined : `${sent.method} ${sent.path}: ${broken.join('; ')}`
}

test('any request keeps the rules, and the project forms reach their actions', async () => {
  await fuzz(requests, send, { runs: 200 })

  // A replay runs one case; a full run must have done each.
  if (reached.cases < 100) return

  expect(Object.entries(reached).filter(([, count]) => count === 0).map(([what]) => what)).toEqual([])
}, fuzzTimeout)
