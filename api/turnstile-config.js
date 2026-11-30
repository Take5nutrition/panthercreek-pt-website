import { turnstileOn } from './_turnstile.js'

/** The public site key for turnstile.js, once Turnstile is set up (both keys in Vercel). */
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300')
  return res.status(200).json({ siteKey: turnstileOn() ? process.env.TURNSTILE_SITE_KEY : '' })
}
