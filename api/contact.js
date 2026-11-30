import { createElement as h } from 'react'
import AutoReplyEmail from '../emails/templates/AutoReplyEmail.js'
import ContactFormEmail from '../emails/templates/ContactFormEmail.js'
import { pacificTimestamp, sendAutoReply, sendNotification } from '../emails/send.js'
import { passedTurnstile, TURNSTILE_FAILED } from './_turnstile.js'

const str = (v, max = 2000) => String(v ?? '').trim().slice(0, max)

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const name = str(req.body.name, 120)
  const email = str(req.body.email, 200)
  const phone = str(req.body.phone, 40)
  const subject = str(req.body.subject, 200)
  const message = str(req.body.message, 5000)

  // Honeypot: "website" is an off-screen input no human sees. Bots fill every
  // field they find, so any value here means automation. Answer 200 so the bot
  // cannot tell it was blocked, but log the details in case a real person
  // somehow tripped it — a dropped message should still be recoverable.
  if (str(req.body.website, 200)) {
    console.warn('[honeypot] contact submission dropped:',
      JSON.stringify({ name, email, phone, subject }))
    return res.status(200).json({ success: true })
  }

  // Cloudflare's "Verify you are human" check (turnstile.js on the page)
  if (!(await passedTurnstile(req))) {
    return res.status(403).json({ error: TURNSTILE_FAILED })
  }

  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Name, email, and message are required.' })
  }

  try {
    const { error } = await sendNotification({
      subject: subject ? `[Website] ${subject}` : `[Website] New message from ${name}`,
      react: h(ContactFormEmail, {
        name,
        email,
        phone,
        subject,
        message,
        submittedAt: pacificTimestamp(),
      }),
      replyTo: email,
    })
    if (error) throw error

    // Best effort — a failed confirmation must not fail the submission.
    try {
      await sendAutoReply({
        to: email,
        subject: "We've received your message — PantherCreek Physical Therapy",
        react: h(AutoReplyEmail, {
          firstName: name.split(' ')[0],
          heading: "We've Received Your Message",
          message:
            "Thanks for reaching out to PantherCreek Physical Therapy & Balance. We've received your message and will be back with you soon.",
        }),
      })
    } catch (e) {
      console.error('Auto-reply error:', e)
    }

    return res.status(200).json({ success: true })
  } catch (err) {
    console.error('Resend error:', err)
    return res.status(500).json({ error: 'Failed to send message. Please try again.' })
  }
}
