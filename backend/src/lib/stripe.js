import { config } from '../config.js'
import { ApiError } from './errors.js'

/*
  Card payments through Stripe Checkout, in Stripe's TEST MODE only. Stripe does not take Pakistani
  businesses, so this is for the prototype: people pay with Stripe's test cards and no real money
  moves. Talks to Stripe's web API directly, so no extra package is needed.

  Flow: the adopter asks for a checkout -> Stripe's hosted page -> Stripe sends them back to Timar ->
  we ask Stripe for that checkout and only mark the adoption paid if Stripe says it was paid, for the
  right adoption and the right amount. Nothing the browser says is trusted on its own.
*/

const API = 'https://api.stripe.com/v1'

// only a test key (sk_test_...) switches card payments on; a live key is refused on purpose
export const cardsOn = () => /^sk_test_[A-Za-z0-9]+$/.test(config.stripe.secret)

export function cardsOff() {
  if (/^sk_live_/.test(config.stripe.secret)) {
    // a live key is refused on purpose: this project only takes test payments
    console.error('[stripe] STRIPE_SECRET_KEY is a live key; card payments stay off until a sk_test_ key is used.')
    return new ApiError(503, 'Card payments are not available right now. Please pay by bank transfer or JazzCash.', { code: 'stripe_live_key' })
  }
  return new ApiError(503, 'Card payments are not set up yet. Pay by bank transfer or JazzCash for now.', { code: 'stripe_off' })
}

// Stripe takes form fields with nested names, like line_items[0][quantity]
function form(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}[${k}]` : k
    if (v !== null && typeof v === 'object') form(v, key, out)
    else if (v !== undefined) out.append(key, String(v))
  }
  return out
}

async function call(method, path, body) {
  let res
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: { authorization: `Bearer ${config.stripe.secret}`, ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
      body: body ? form(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    })
  } catch {
    throw new ApiError(502, 'Could not reach Stripe. Check the internet connection and try again.', { code: 'stripe_unreachable' })
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new ApiError(502, `Stripe did not accept the payment request: ${data.error?.message ?? `error ${res.status}`}`, { code: 'stripe_error' })
  }
  return data
}

// Where Stripe sends the person back to: the website they came from when it is ours, else the
// configured one. Never an address taken blindly from the request.
export const returnTo = (req) => {
  const origin = req.get('origin') ?? ''
  return /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(origin) || origin === config.clientOrigin ? origin : config.clientOrigin
}

// A Stripe Checkout page for one payment: an adoption or a trip booking. Amounts are in paisa
// (Rs. 300 = 30000). back: the query added to /dashboard when Stripe sends the person back.
export function createCheckout({ name, amountPkr, metadata, email, returnTo: site, back }) {
  return call('POST', '/checkout/sessions', {
    mode: 'payment',
    customer_email: email,
    metadata,
    line_items: {
      0: {
        quantity: 1,
        price_data: {
          currency: 'pkr',
          unit_amount: amountPkr * 100,
          product_data: { name, description: 'Saltwater Marina, Rehri Goth, Karachi' },
        },
      },
    },
    success_url: `${site}/dashboard?checkout=done&${back}&session={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/dashboard?checkout=cancelled&${back}`,
  })
}

export const getCheckout = (id) => call('GET', `/checkout/sessions/${encodeURIComponent(id)}`)
