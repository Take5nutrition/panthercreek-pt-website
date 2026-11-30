/* Cloudflare Turnstile: checks the "Verify you are human" token from the
   appointment and contact forms before anything is emailed (Nov 2026).
   The leading underscore keeps Vercel from serving this as its own endpoint.

   It only switches on when both TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY
   are set, so a half-finished setup never blocks real patients. If
   Cloudflare can't be reached the request goes through: a missed patient
   costs more than a stray bot. */

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export const TURNSTILE_FAILED =
  'Please finish the “Verify you are human” check and send it again. If you don’t see it, call us at (503) 698-5500.'

export function turnstileOn() {
  return !!(process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY)
}

/** true = a person (or the check is off); false = no token, or Cloudflare said no. */
export async function passedTurnstile(req) {
  if (!turnstileOn()) return true
  const token = String(req.body?.['cf-turnstile-response'] ?? '').trim()
  if (!token || token.length > 2048) return false
  const fwd = req.headers['x-forwarded-for']
  const ip = req.headers['x-real-ip'] || (typeof fwd === 'string' ? fwd.split(',')[0].trim() : '')
  try {
    const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: token })
    if (ip) body.set('remoteip', ip)
    const res = await fetch(VERIFY_URL, { method: 'POST', body, signal: AbortSignal.timeout(8000) })
    if (!res.ok) {
      console.error(`[turnstile] Cloudflare answered ${res.status}; letting it through`)
      return true
    }
    const out = await res.json()
    if (!out.success) console.warn('[turnstile] blocked:', (out['error-codes'] || []).join(','))
    return out.success === true
  } catch (err) {
    console.error('[turnstile] Cloudflare unreachable; letting it through', err)
    return true
  }
}
