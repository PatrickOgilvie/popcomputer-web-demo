<img src="src/assets/popcomputer.png" alt="Popcomputer" width="374" height="69">

# @popcomputer/web demo

A complete application on @popcomputer/web, to start yours from.

React pages served by Inertia from a Cloudflare Worker, with Effect actions,
D1 and Better Auth, built on
[@popcomputer/web](https://github.com/PatrickOgilvie/popcomputer-web). Its
[README](https://github.com/PatrickOgilvie/popcomputer-web#readme) explains
each part; this repository shows them working together. Use it as a
template, or deploy it as it is.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/PatrickOgilvie/popcomputer-web-demo)

```ts
// src/actions/projects.ts
export const updateProject = action(form(ProjectForm, { page: paths.editProject }), (input) =>
  Effect.gen(function* () {
    // Only its owner's: the binding is ownedBy 'userId', so another member's is a 404.
    const project = yield* bound('project')
    const updatedAt = DateTime.toDateUtc(yield* DateTime.now)

    yield* dbMutation((db) =>
      db.update(projects)
        .set({ ...input, updatedAt })
        .where(and(eq(projects.id, project.id), eq(projects.userId, project.userId)))
    )
    yield* flash('success', 'Project saved.')

    return yield* redirect(paths.project, { project: project.id })
  })
)
```

## Contents

- [What it does](#what-it-does) · [How it's built](#how-its-built) · [Running it locally](#running-it-locally) · [Checks](#checks)
- [Changing the database](#changing-the-database) · [The local database's data](#the-local-databases-data) · [Vars and secrets](#vars-and-secrets) · [Sending email](#sending-email) · [Deploying](#deploying)
- [Upgrading](#upgrading) · [Working with coding agents](#working-with-coding-agents)

## What it does

- **Accounts.** Register, confirm the address with the emailed link, sign in
  and sign out through Better Auth. Attempts are limited per address by
  Cloudflare's Rate Limiting binding and per account in D1, and a daily cron
  clears the counts. The template sends no email until you turn on Cloudflare
  Email Sending, which needs Workers Paid and a domain on Cloudflare; until
  then each link is written to the log, as [Sending email](#sending-email)
  says.
- **Projects.** Create, edit and delete projects only their owner can see.
  Another member's project is the same 404 as a missing one.
- **A public page.** Anyone can read a project its owner made public, at
  `/showcase/projects/{id}`, until the next request after it is made private.
- **Signed-in devices.** List the devices signed in to the account, and sign
  any other one, or all of them, out.
- **Light and dark.** The account menu's Theme switches the pages to light,
  dark or the device's setting. The choice is kept in the browser and put on
  the page before it paints (`src/theme.ts`), so a page chosen dark never
  flashes light, and every `dark:` utility follows it (`src/styles.css`).

Each page past sign-in, and the public project page, ends with an "Under the
hood" panel naming the action that answers it and what the framework
guarantees there.

## How it's built

- **Every name is declared once, and the rest derives from it.** A renamed
  column, prop or path placeholder is a type error wherever it is used:

  | File | Declares |
  | --- | --- |
  | `src/paths.ts` | Every URL. Actions redirect to them and React links to them with `href`. |
  | `src/schema.ts` | The D1 tables, with their limits as `CHECK` constraints. |
  | `src/forms.ts` | The schemas forms are validated with, which type the forms in React too. |
  | `src/pages.ts` | Each page's props, taken from the tables' columns. A column a page doesn't name never reaches the browser. |
  | `src/env.ts` | The Worker's vars and secrets, with their schemas. The Worker, `bun run dev`, `bun run env:check` and `bun run deploy` check them. |
  | `src/app.ts` | `setupWeb`: rendering, D1, Better Auth, route model binding, flash messages and the error page. |
  | `src/routes.ts` | Every route and the action that answers it. |

- **An action reads its record from the URL** rather than querying for it,
  and its binding says who may load it, so no action checks: another
  member's project is the 404 a missing one is, from the lookup's own query.

  ```ts
  // src/app.ts
  bindings: {
    project: routeBinding(schema.projects, { ownedBy: 'userId' }),
    publicProject: routeBinding(schema.projects, { publicWhen: { visibility: 'public' } }),
    session: routeBinding(schema.session, { ownedBy: 'userId' }),
  },
  ```

- **A failed form goes back to its page** with its errors beside the fields,
  and the page keeps everything it showed.

The rest of the tree:

```text
src/
  actions/      the actions, one module per feature
  pages/        the React pages, each listed in src/inertia-options.tsx
  components/   shared React components
  auth.ts       Better Auth's options
  email.ts      sends email, or writes it to the log while Email Sending is off
  worker.ts     the Worker: its fetch and scheduled handlers
migrations/     D1 migrations, generated by drizzle-kit
test/           tests through the app, each on a D1 database of its own
```

## Running it locally

### Once per computer

You need [Node.js](https://nodejs.org) 22 or later, and better 24,
[Bun](https://bun.sh) and [portless](https://github.com/vercel-labs/portless)
running in the background. Wrangler, Vite and everything else come with each
app. Wrangler needs Node.js 22, and `bun run dev` stops with directions on
anything older; portless is built for 24, and its `portless doctor` check fails
below 24, though it runs on 22.

1. Install Node.js with the LTS installer from <https://nodejs.org>. It asks
   for your password. If you use [nvm](https://github.com/nvm-sh/nvm), its
   Node.js comes first instead: run `nvm install 24`, `nvm alias default 24`
   and `nvm use 24`.
2. Install Bun, then open a new terminal:

   ```bash
   curl -fsSL https://bun.sh/install | bash
   ```

3. Install portless, and have it start with your computer:

   ```bash
   bun add -g portless@0.15.8
   portless service install
   ```

   `portless service install` asks for your password once. It trusts a local
   certificate for `https://*.localhost` and serves those addresses on port
   443, after every restart too. A coding agent can't enter a password, so run
   this in your own terminal.

### Each app

```bash
bun create PatrickOgilvie/popcomputer-web-demo my-app
cd my-app
bun run dev
```

`bun create` suggests `bun dev` when it finishes, which runs the same script.
Open <https://my-app.localhost>. The app's address is its name, which
`bun create` takes from the folder you chose. Its Worker and database on
Cloudflare take the same name when you first set it up there.

`bun run dev` does the setup a new app needs. The first time, it writes
`.dev.vars` with a new secret for signing in, and each time it applies any new
migrations to the local D1 database and gives the app its own address as
`APP_URL`, so the links sign-up emails come back to it. It stops, saying what to add, if
`.dev.vars` lacks a secret `src/env.ts` says the app needs, as
[Vars and secrets](#vars-and-secrets) shows. Then it runs Vite, with Cloudflare's
Vite plugin running the Worker inside it, so the pages and their scripts share
one address, and an edit shows in the browser as you save it. Portless gives
that address the app's name instead of a port. If Node.js is missing, it says
so and stops. Once Vite is ready it says which address to open. Stop the app
with Ctrl-C, or, when it runs in another terminal or in the background, with
`bun run stop` in its folder. If it stops by itself, it says so. Apps made
from the template can run at once, each at its own address.

When a coding agent runs `bun run dev`, its output also names the Local
Explorer, at `/cdn-cgi/local/explorer` on the app's address: Cloudflare's page
for looking at the local database, KV and traces, with an API for agents at
`/cdn-cgi/local/explorer/api`. The app itself is at its address's other paths.

Until you first deploy the app, `wrangler.jsonc` holds the template's names,
so a build's `dist/popcomputer_web_demo` folder shows them;
`bun run deploy` gives the Worker and its database the app's name.
`bun run dev` already uses the app's name. The local database keeps its data
through that first deploy, which writes the new database's id into
`wrangler.jsonc`: `preview_database_id` names the local one `local`, whatever
the id.

If the address shows portless's "404 - Not Found" page, the app isn't running:
start it with `bun run dev`, whatever command that page suggests.

To try a form from a terminal, post its fields with curl, which the app
answers as a command-line client: a form that fails validation gets a 422
with the errors as JSON, a sign-up a 303 to `/register/check-email`, and a
sign-in a 303 to `/` with its session cookie, which curl keeps in
`cookies.txt` (git ignores it). Send the `Origin` a browser would: Better
Auth refuses a sign-up or sign-in without one, here as in production. Put
your app's name in place of `my-app`. The example signs up
`sam@example.com`, since `bun run db:seed` creates `ada@example.com`.

```bash
curl -isS https://my-app.localhost/register \
  -H 'Origin: https://my-app.localhost' \
  --data-urlencode 'name=Sam' --data-urlencode 'email=sam@example.com' \
  --data-urlencode 'password=at least twelve characters'
```

A sign-up signs no one in: it emails a link that confirms the address, and
until you turn on [Sending email](#sending-email), `bun run dev`'s terminal
prints the email instead. Open its link,
`https://my-app.localhost/verify-email?token=…`, in a browser: it shows a
page whose button confirms the address, so a mail scanner that fetches the
link confirms nothing. With curl, post the token as the button does, which
answers 303 to `/login`:

```bash
curl -isS https://my-app.localhost/verify-email \
  -H 'Origin: https://my-app.localhost' \
  --data-urlencode 'token=…'
```

Then sign in:

```bash
curl -isS https://my-app.localhost/login -c cookies.txt \
  -H 'Origin: https://my-app.localhost' \
  --data-urlencode 'email=sam@example.com' \
  --data-urlencode 'password=at least twelve characters'
curl -sS -b cookies.txt https://my-app.localhost/
```

Signed in, the second command prints the dashboard's HTML page, with your name
in the page data it carries; signed out, it prints the JSON 401. A wrong
password gets a 422, and so does a sign-in before the address is confirmed,
which sends a new link. A browser that isn't signed in is sent from `/` to the
sign-in page, which a browser's headers show:
`curl -isS -A Mozilla/5.0 -H 'Accept: text/html' https://my-app.localhost/`
answers 302 with `location: /login?redirect=%2F`.

Without the portless service, `bun run dev` asks for your password the first
time it runs, and again after a restart. `PORTLESS=0 bun run dev` skips
portless and serves the app at <http://localhost:5173>.

A build (`bun run build`) writes the client to `dist/client`, with the manifest
the Worker reads its bundle's file names from, and the Worker to `dist/`
beside it, with a copy of `wrangler.jsonc` that `wrangler deploy` uses. The
package scripts pass `-c wrangler.jsonc` to Wrangler's other commands, so they
read your own config rather than that copy.

In a copy you cloned or made with GitHub's "Use this template", run
`bun install` first; the app's address then comes from `name` in
`package.json`.

## Checks

```bash
bun run check
```

`check` runs the type check, the framework's lint rules (`oxlint`), the
tests and the debt check. The type check runs the Effect language service,
which `bun install` patches in, so an Effect that is neither yielded nor
assigned fails it. The tests send requests through the app, signing in
through the real registration form, each against a D1 database of its own
in Miniflare, in process. `test/requests.test.ts` sends generated requests
to every route, as a visitor and as two members, and checks that none sees
or changes another's records; `bun run fuzz` sends 5,000 of them from a new
seed. `bun run mutate` plants small bugs in the `src/` lines a change
touches and lists the ones no test catches, as the framework's
`docs/mutation.md` explains.

### The fence for coding agents

`bun install` sets `core.hooksPath` to `.githooks`, whose `pre-commit` runs
the same checks before every commit; a repository already using another
hooks directory keeps it. `.claude/settings.json` and `.cursor/hooks.json`
send each command an agent runs through `popweb-fence hook`, which refuses
one that skips the gate and asks you before one that deploys, touches the
live database, sets a secret or pushes. `lint-debt.json` counts the
comments that turn a rule off, and the check fails when the count grows.
The framework's `docs/agent-fence.md` explains each.

## Changing the database

Edit `src/schema.ts`, then generate a migration and apply it locally:

```bash
bun run db:generate
```

```bash
bun run db:migrate:local
```

`bun run dev` also applies new migrations when it starts, so restarting it
does the same. `bun run deploy` won't deploy a change to `src/schema.ts`
until there's a migration for it.

Don't edit a migration that has been applied anywhere; add another.

## The local database's data

To start the local database again with something in it:

```bash
bun run db:seed
```

It deletes everything in the local database, applies the migrations to a
new one, then runs `src/seed.ts`. The template's seed creates a member to
sign in as, `ada@example.com` with the password `at least twelve characters`,
with a private project and a public one. A seed exports a function that
takes the database and the Worker's bindings, and inserts with Drizzle, so
`bun run check` reports a seed a schema change has broken:

```ts
// src/seed.ts
export async function seed(db: Database, env: Bindings): Promise<void> {
  // Through Better Auth, as the sign-up form does, so the password signs in.
  const auth = createAuth({ db, secret: env.BETTER_AUTH_SECRET, baseURL: 'http://localhost' })
  const { user } = await auth.api.signUpEmail({ body: { ...seedMember } })

  await db.insert(projects).values([{ userId: user.id, name: 'Apollo' }])
}
```

`bun run db:seed --file seeds/demo.sql` runs a SQL file instead, or another
module that exports a seed. To empty the local database without seeding it:

```bash
bun run db:reset
```

Both ask before deleting anything. Without a terminal to ask in, as when a
coding agent runs them, they stop and say to add `--yes`. Neither runs while
`bun run dev` has the database open: stop it with `bun run stop` first. Only
the local database is ever reset; the one on Cloudflare keeps its data.

To run one SQL statement on the local database, and see what it returns:

```bash
bun run db:execute "SELECT email, created_at FROM user"
```

With `--remote`, it runs on the database on Cloudflare, the live app's.
A statement that only reads, such as a `SELECT`, runs straight away; one that
could change data asks first, since `bun run rollback` won't undo it, and
without a terminal it wants `--yes`. Put the statement in quotes, so the
shell passes it whole. Wrangler's output calls the database on Cloudflare the
"preview database" there, as it does when a deploy applies migrations,
because `preview_database_id` is set; it's the live database all the same,
with the id in brackets.

## Vars and secrets

`src/env.ts` declares each var and secret the Worker reads, once, with an
Effect schema for its value. The Worker checks its own against it before it
serves: a missing or invalid one fails every request, and its log names which.
The commands below check them before that can happen. The template has
four: `BETTER_AUTH_SECRET`, which signs sessions; `APP_URL`, the app's
address, which emailed links name, as [APP_URL](#app_url) says;
`EMAIL_FROM`, which turns [Sending email](#sending-email) on and is
otherwise left out; and `ENVIRONMENT`.

A secret, such as another service's API key, is declared with `secret(...)`.
A secret nobody has to choose, such as `BETTER_AUTH_SECRET`, has a
`generate`, and `bun run dev` and `bun run deploy` each make one where it's
missing:

```ts
export const env = defineEnv({
  BETTER_AUTH_SECRET: secret(S.String.check(S.isMinLength(32)), { generate: randomSecret }),
  RESEND_API_KEY: secret(S.String.check(S.isStartingWith('re_'))),
  ENVIRONMENT: variable(S.Literals(['development', 'production', 'test'])),
})
```

Then give it a value in each place the app runs:

- **On this computer**, in `.dev.vars` (git ignores it): add a line
  `RESEND_API_KEY=re_...`. `bun run dev` won't start without it.
- **On Cloudflare**, with `bun run secret RESEND_API_KEY`. It asks for the
  value without showing it, checks it against `src/env.ts`, and uploads it.
  An agent pipes the value in instead:
  `printf %s "$RESEND_API_KEY" | bun run secret RESEND_API_KEY`.
- **In the tests**, in `test/app.ts`'s bindings.
- **For the Deploy to Cloudflare button**, as a line in `.dev.vars.example`,
  so it asks for the value; a test checks every secret is there.

A plain var, such as `ENVIRONMENT`, is declared with `variable(...)` and set
in `vars` in `wrangler.jsonc`, which is committed, so never a secret there.
`{ optional: true }` declares one the app runs without.

To check them at any time:

```bash
bun run env:check
```

checks `.dev.vars` and `wrangler.jsonc`'s vars, as `bun run dev` would.

```bash
bun run env:check --remote
```

checks every secret is set on Cloudflare, and `wrangler.jsonc`'s vars, as
`bun run deploy` would. Cloudflare never shows a secret's value, so it checks
each one is set, not what it holds. Neither shows a value.

### APP_URL

Better Auth's emailed links name `APP_URL`, such as `https://app.example.com`,
never the address a request arrived at, which whoever sends the request
chooses: a link can't be made to point at another site. It's an origin, with
no path or trailing slash, and each place the app runs sets it:

- **`bun run dev`** sets it to the address it serves the app at, such as
  `https://my-app.localhost`, or `http://localhost:5173` with `PORTLESS=0`.
  A line in `.dev.vars` sets another, such as a tunnel's.
- **The tests** set it to `http://localhost`, in `test/app.ts`.
- **`bun run deploy`**, the first time, writes the Worker's `workers.dev`
  address into `wrangler.jsonc`'s vars, from your account's `workers.dev`
  subdomain, which it asks Cloudflare for with Wrangler's login; commit that
  change. To serve the app at a domain of its own, set `APP_URL` there to
  that address instead: a deploy keeps one that's set.
- **The Deploy to Cloudflare button** can't know the address before
  Cloudflare makes the Worker, so its deploy, `bun run deploy`, works it out
  the same way on each build, until you commit `APP_URL` to `wrangler.jsonc`
  in the repository it made.

Signing in works at each address the Worker answers at, a Version URL from
`bun run preview` too: Better Auth trusts the page's own address beside
`APP_URL`, as setupWeb's cross-site check does. Only the emailed links are
fixed to `APP_URL`.

## Sending email

Signing up emails a link that confirms the address, and only then does the
password sign in; signing in before that, with the right password, or
signing up again, emails a new link. The template sends no email until you turn on
[Cloudflare Email Sending](https://developers.cloudflare.com/email-service/),
because it needs two things a new app may not have:

- **Workers Paid**, $5 a month, which includes 3,000 emails a month, then
  $0.35 per 1,000. On the free plan, Email Sending reaches only addresses
  you've verified in your own account.
- **A domain on Cloudflare**, onboarded to Email Sending, to send from. On
  the dashboard, open **Compute**, then **Email Service**, then **Email
  Sending**, and select **Onboard Domain**; Cloudflare adds the DNS records
  that get its mail delivered.

Until then the Worker writes each email to the log instead: `bun run dev`'s
terminal, or `bun run logs` once deployed, where you can copy the link. No
one else can confirm an address and sign in, so `bun run deploy` and
`bun run env:check --remote` say so each time, and the page after signing up
tells the visitor where the link went.

To turn it on, give `wrangler.jsonc` the binding, and the address to send
from on the onboarded domain, then deploy:

```jsonc
"send_email": [{ "name": "EMAIL" }],
"vars": { "EMAIL_FROM": "hello@my-app.example", "ENVIRONMENT": "production" }
```

It takes both: `bun run deploy` and `bun run env:check` stop, saying what to
add, while there's one without the other. `src/email.ts` sends each email
from `EMAIL_FROM`, in the app's name. `bun run dev` still sends nothing:
Wrangler's stand-in prints each email's sender, recipient and subject, and
the file under `.wrangler/tmp/email/` that holds its text and link. Add
`"remote": true` to the binding to send real email from `bun run dev`.

## Deploying

**With the button** above, Cloudflare copies the repository to your account,
creates the D1 database and asks for `BETTER_AUTH_SECRET`, and any other
secret in `.dev.vars.example`: give it a new value from
`openssl rand -base64 32`, not the placeholder. Its deploy works out the
app's address for [APP_URL](#app_url), applies the migrations, then deploys
the Worker. It sends no email until you turn [Sending email](#sending-email)
on.

**From your computer**, the first time, sign in to Cloudflare. This opens your
browser to allow Wrangler into your account; a free account is enough:

```bash
bun run cloudflare:login
```

Then deploy, now and after every change:

```bash
bun run deploy
```

It's safe to run again at any time. Each run:

1. Names the Worker and its database after the app, in `wrangler.jsonc`.
2. Stops if `src/schema.ts` has a change with no migration, and says to run
   `bun run db:generate`.
3. Stops if Wrangler isn't signed in, and says to run
   `bun run cloudflare:login`.
4. Writes the Worker's `workers.dev` address into `wrangler.jsonc` as
   `APP_URL` the first time, as [APP_URL](#app_url) says; commit that
   change. One already there is kept.
5. Stops if `wrangler.jsonc` turns [Sending email](#sending-email) half on,
   and says so while it's off.
6. Stops, before changing anything on Cloudflare, if the Worker lacks a
   secret `src/env.ts` says it needs and nothing can make, naming the
   `bun run secret NAME` that sets it, or if `wrangler.jsonc` lacks a var.
   Then uploads a new value for each secret `src/env.ts` can make, such as
   `BETTER_AUTH_SECRET`, the first time. It never replaces one, so a redeploy
   keeps everyone signed in.
7. Creates the app's D1 database the first time, and writes its id into
   `wrangler.jsonc`; commit that change. If the id is lost, the next run finds
   the database by its name instead of making another.
8. Builds the app and applies new migrations to the D1 database.
9. Uploads the build as a new version of the Worker, beside the live one,
   and checks it answers at its own address, its Version URL: `/login`,
   a page that needs no sign-in, has 30 seconds to answer. Only then does the
   new version go live, with the cron schedule and `workers.dev` settings in
   `wrangler.jsonc`, and the deploy prints the app's address.

When the new version doesn't answer, the live one stays as it was. The
deploy says what the new version answered, and at which address, then
stops; open that address to see the problem, fix it, and deploy again.
Migrations the run applied stay applied, as after a rollback, so the live
code has to work with the newer tables.

The first deploy has no live version to keep, so it goes live straight away,
as `wrangler deploy` does, and is checked at its `workers.dev` address once
it's live. So is a version Cloudflare gives no Version URL. `"preview_urls":
true` in `wrangler.jsonc` keeps them on, and the first deploy turns them on.
Version URLs are public, as the `workers.dev` address is; if
[Cloudflare Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)
asks visitors to sign in there, the check can't see the app, so the deploy
goes live without it and says so.

To share a change for feedback before it goes live:

```bash
bun run preview
```

It builds the app, uploads it as a version that takes none of the live
app's requests, checks it answers, and prints its address, such as
`https://1a2b3c4d-my-app.my-subdomain.workers.dev`. `bun run deploy` makes
the same code live. A preview runs on the live app's database and secrets:
what someone does there, signing up or editing a project, they do to the
live app's data. It never applies migrations, so it says when the database
on Cloudflare hasn't had one yet: pages that need it fail on the preview
until a deploy applies it. The app has to be deployed once first, and it
stops, as a deploy does, while the Worker lacks a secret `src/env.ts` says it
needs.

To see what's live, and whether each database has every migration:

```bash
bun run status
```

It says which version is live, when it was deployed and by whom, and names
any migration the database on Cloudflare or the local one hasn't had yet.
Without a Cloudflare login, it says how the local database is, then how to
sign in.

To watch the live app's requests, errors and `console.log` lines as they
happen, until you stop it with Ctrl-C:

```bash
bun run logs
```

To go back to the deploy before the current one:

```bash
bun run rollback
```

In a terminal, it asks you to confirm first. A rollback puts back the Worker's
code, not the database: migrations stay applied, so the older code has to work
with the newer tables. Requests to a Version URL, from `bun run preview` or a
deploy's check, don't show in `bun run logs`.

Signing in works on `workers.dev`, at the Worker's Version URLs and on any
custom domain routed to it. Emailed links name `APP_URL` whichever of them a
request reached: when you route a domain of its own to the Worker, set
`APP_URL` in `wrangler.jsonc` to its address.

## Upgrading

An app made from this template keeps the version of @popcomputer/web it
started with. To move it to a newer release, follow the framework's
[upgrade guide](https://github.com/PatrickOgilvie/popcomputer-web/blob/main/UPGRADING.md),
whose installed copy is `node_modules/@popcomputer/web/UPGRADING.md`; its
[changelog](https://github.com/PatrickOgilvie/popcomputer-web/blob/main/CHANGELOG.md)
lists what each release changes.

## Working with coding agents

`AGENTS.md` tells an agent where each thing is declared and how to add a page.
`CLAUDE.md` loads it along with the framework's own rules, from
`node_modules/@popcomputer/web/AGENTS.md`, which name the one API to use for
each task. The framework's
[Which API for which task](https://github.com/PatrickOgilvie/popcomputer-web#which-api-for-which-task)
table lists the same for people.

## License

[MIT](LICENSE)
