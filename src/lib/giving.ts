// Shared by the giving window (browser) and the server action.
export const MIN_AMOUNT = 10
export const MAX_AMOUNT = 100_000

// Giving is monthly only (a PayFast subscription). Older once-off records may still exist and are tolerated by the notification handler.
export type Frequency = 'monthly'

export type GiftInput = {
  amount: unknown
  frequency: unknown
  firstName: unknown
  lastName: unknown
  email: unknown
}

export type GiftErrors = Partial<Record<'amount' | 'name' | 'email' | 'frequency', string>>

export type ValidGift = {
  amount: number
  frequency: Frequency
  firstName: string
  lastName: string
  email: string
}

const EMAIL_RE = /^[^\s@<>",;:()[\]\\]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/
const NAME_RE = /^[^<>\p{C}]+$/u

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim() : '').slice(0, max)

/**
 * Parses a rand amount typed by a person: digits with at most two decimals
 * ("250", "250.5", "1 000,50" are fine). Anything else returns NaN.
 */
export const parseAmount = (value: unknown): number => {
  const raw = (typeof value === 'number' ? String(value) : typeof value === 'string' ? value : '')
    .replace(/^R\s*/i, '')
    .replace(/[\s ]/g, '')
    .replace(',', '.')
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(raw)) return NaN
  return Math.round(Number(raw) * 100) / 100
}

/** Server-side check of everything the giver sent. Never trust the browser's copy of these rules. */
export const validateGift = (input: GiftInput): { ok: true; gift: ValidGift } | { ok: false; errors: GiftErrors } => {
  const errors: GiftErrors = {}

  // Anything other than exactly 'monthly' is refused; the browser never offers another choice.
  const frequency: Frequency = 'monthly'
  if (input.frequency !== 'monthly') errors.frequency = 'Giving is monthly only.'

  const amount = parseAmount(input.amount)
  if (!Number.isFinite(amount)) errors.amount = 'Please enter an amount in rand, with at most two decimals.'
  else if (amount < MIN_AMOUNT) errors.amount = `Please enter at least R${MIN_AMOUNT}.`
  else if (amount > MAX_AMOUNT) errors.amount = `For gifts over R${MAX_AMOUNT.toLocaleString('en-ZA')}, please use EFT.`

  const firstName = text(input.firstName, 100)
  const lastName = text(input.lastName, 100)
  if (!firstName || !NAME_RE.test(firstName) || (lastName && !NAME_RE.test(lastName))) {
    errors.name = 'Please enter your name.'
  }

  const email = text(input.email, 100).toLowerCase()
  if (!EMAIL_RE.test(email)) errors.email = 'Please enter a valid email address.'

  if (Object.keys(errors).length) return { ok: false, errors }
  return { ok: true, gift: { amount, frequency, firstName, lastName, email } }
}
