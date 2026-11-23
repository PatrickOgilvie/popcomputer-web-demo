import { Effect, Option, Schema as S } from 'effect'
import {
  action,
  flash,
  form,
  intendedUrl,
  invalid,
  prefersJson,
  redirect,
  render,
  validateRequest,
  type ValidationError,
} from '@popcomputer/web/effect'
import { betterAuthRedirect, type BetterAuthActionError } from '@popcomputer/web/auth'
import { href } from '@popcomputer/web/paths'
import { requiredString } from '@popcomputer/web/schema'
import { env } from '../env'
import { Register, SignIn } from '../forms'
import { paths } from '../paths'

// Better Auth turns away a form without the Origin header every browser sends,
// so only a script such as curl meets these, and its email isn't to blame.
// Signing in before confirming the address emails a new link (sendOnSignIn).
const rejected = (error: BetterAuthActionError) =>
  error.code?.endsWith('ORIGIN') === true
    ? { form: `${error.message}: send the app's address as the Origin header, as a browser does.` }
    : error.code === 'EMAIL_NOT_VERIFIED'
      ? { email: 'Confirm your email address first: we’ve sent you a new link. Follow it, then sign in.' }
      : { email: error.message }

const tooManyAttempts = (seconds: number | undefined) =>
  invalid({ email: `Too many attempts. Try again in ${seconds ?? 60} seconds.` })

export const signIn = action(form(SignIn), (input) =>
  Effect.gen(function* () {
    const redirectTo = yield* intendedUrl(paths.dashboard)

    return yield* betterAuthRedirect('signInEmail', { body: input }, {
      redirectTo,
      errors: rejected,
    })
  }).pipe(Effect.catchTag('AuthRateLimitError', (error) => tooManyAttempts(error.retryAfterSeconds)))
)

// Signs no one in: Better Auth emails a link to prove the address, and a
// sign-up for a registered address is answered the same, so the form tells
// no one who has an account. It sends nothing to a proven address, and a
// new link to one not yet proven (src/auth.ts's onExistingUserSignUp).
export const signUp = action(form(Register), (input) =>
  betterAuthRedirect('signUpEmail', { body: input }, {
    redirectTo: paths.checkEmail,
    errors: rejected,
  }).pipe(Effect.catchTag('AuthRateLimitError', (error) => tooManyAttempts(error.retryAfterSeconds)))
)

// Says where the link went: an app without Cloudflare Email Sending writes it to the log.
export const showCheckEmail = action(
  Effect.gen(function* () {
    const sender = yield* env.config.EMAIL_FROM

    return yield* render('Auth/CheckEmail', { sendsEmail: Option.isSome(sender) })
  })
)

const Link = S.Struct({ token: requiredString })
// A JSON client gets the 422 every failure gives it, never a redirect to sign in.
const expired = (error: ValidationError) =>
  Effect.flatMap(prefersJson, (json) => (json ? Effect.fail(error) : redirect(href(paths.login, {}, { error: 'link_expired' }))))

// The emailed link opens a page whose button proves the address, so a mail
// scanner's or a link preview's fetch of the link proves nothing. These two
// read their input with validateRequest, not form(), because they answer a
// missing token themselves.
export const showVerifyEmail = action(
  Effect.gen(function* () {
    const input = yield* validateRequest(Link)

    return yield* render('Auth/VerifyEmail', input)
  }).pipe(Effect.catchTag('ValidationError', expired))
)

// The page's button: it proves the address and signs nobody in. A link that
// expired, after an hour, or was used already lands on sign-in with ?error=.
export const verifyEmail = action(
  Effect.gen(function* () {
    const input = yield* validateRequest(Link)
    const confirmed = yield* betterAuthRedirect('verifyEmail', { query: input }, { redirectTo: paths.login })
    yield* flash('success', 'Your email address is confirmed. Sign in to continue.')

    return confirmed
  }).pipe(Effect.catchTag('ValidationError', expired))
)
