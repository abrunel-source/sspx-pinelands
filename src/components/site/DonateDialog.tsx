'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'

import { type DonationStart, type Frequency, startDonation } from '@/app/(frontend)/give/actions'
import { getFormTicket } from '@/app/(frontend)/actions'
import { MAX_AMOUNT, MIN_AMOUNT, parseAmount } from '@/lib/giving'

declare global {
  interface Window {
    payfast_do_onsite_payment?: (options: { uuid: string }, callback?: (result: boolean) => void) => void
  }
}

type Props = {
  buttonLabel: string
  amounts: number[]
  defaultAmount?: number | null
  allowMonthly: boolean
  monthlyFirst: boolean
  intro?: string | null
  thankYou?: string | null
  sandbox: boolean
}

type Step = 'form' | 'paying' | 'thanks' | 'closed'
type Errors = Extract<DonationStart, { status: 'error' }>['errors']

const rand = (n: number) => `R${n.toLocaleString('en-ZA', { maximumFractionDigits: 2 })}`

/** Loads PayFast's modal script once. */
const loadEngine = (src: string) =>
  new Promise<void>((resolve, reject) => {
    if (window.payfast_do_onsite_payment) return resolve()
    let script = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`)
    if (!script) {
      script = document.createElement('script')
      script.src = src
      script.async = true
      document.head.appendChild(script)
    }
    script.addEventListener('load', () => resolve(), { once: true })
    script.addEventListener('error', () => reject(new Error('PayFast script failed to load')), { once: true })
  })

/** Full-page PayFast checkout, used when the modal is unavailable. */
const redirectToPayfast = (action: string, fields: [string, string][]) => {
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = action
  for (const [name, value] of fields) {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = name
    input.value = value
    form.appendChild(input)
  }
  document.body.appendChild(form)
  form.submit()
}

export const DonateDialog = ({ buttonLabel, amounts, defaultAmount, allowMonthly, monthlyFirst, intro, thankYou, sandbox }: Props) => {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [step, setStep] = useState<Step>('form')
  const [frequency, setFrequency] = useState<Frequency>(allowMonthly && monthlyFirst ? 'monthly' : 'once')
  const [choice, setChoice] = useState<number | 'other' | null>(
    defaultAmount && amounts.includes(defaultAmount) ? defaultAmount : null,
  )
  const [other, setOther] = useState('')
  const [ticket, setTicket] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState<Errors>({})

  const amount = choice === 'other' ? (parseAmount(other) || 0) : choice ?? 0
  const monthly = frequency === 'monthly'

  const open = useCallback(() => {
    setStep('form')
    setMessage('')
    dialog.current?.showModal()
    // A fresh spam-check ticket each time the window opens.
    getFormTicket()
      .then(setTicket)
      .catch(() => {})
  }, [])

  // /#donate (from the menu or a link anywhere) opens the window.
  useEffect(() => {
    const check = () => {
      if (window.location.hash === '#donate') open()
    }
    check()
    window.addEventListener('hashchange', check)
    return () => window.removeEventListener('hashchange', check)
  }, [open])

  const close = () => {
    dialog.current?.close()
    if (window.location.hash === '#donate') history.replaceState(null, '', '#give')
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    setErrors({})
    setMessage('')
    const data = new FormData(event.currentTarget)
    data.set('amount', String(amount))
    data.set('frequency', frequency)
    data.set('ticket', ticket)
    try {
      const result = await startDonation(data)
      if (result.status === 'error') {
        setErrors(result.errors ?? {})
        setMessage(result.message)
        return
      }
      if (result.status === 'redirect') {
        redirectToPayfast(result.action, result.fields)
        return
      }
      try {
        await loadEngine(result.engine)
      } catch {
        setMessage('The secure payment window could not load. Please check your connection and try again.')
        return
      }
      // PayFast's window sits above the page, so ours steps aside while it is open.
      dialog.current?.close()
      setStep('paying')
      window.payfast_do_onsite_payment!({ uuid: result.uuid }, (completed) => {
        setStep(completed ? 'thanks' : 'closed')
        dialog.current?.showModal()
      })
    } catch {
      setMessage('Something went wrong. Please try again in a moment.')
    } finally {
      setPending(false)
      getFormTicket()
        .then(setTicket)
        .catch(() => {})
    }
  }

  const amountValid = amount >= MIN_AMOUNT && amount <= MAX_AMOUNT

  return (
    <>
      <button type="button" className="btn btn-gold" onClick={open} aria-haspopup="dialog">
        {buttonLabel}
      </button>

      <dialog ref={dialog} className="donate" aria-labelledby={`${id}-title`} onClose={() => setPending(false)}>
        <button type="button" className="donate-close" onClick={close} aria-label="Close">
          ×
        </button>

        {step === 'thanks' ? (
          <div className="donate-done">
            <h2 id={`${id}-title`}>Thank you</h2>
            <p>{thankYou || 'Thank you for your generosity. May God reward you.'}</p>
            {frequency === 'monthly' && (
              <p>To change the card or cancel your monthly gift, use the link in your PayFast email, or write to the chapel.</p>
            )}
            <button type="button" className="btn btn-wine" onClick={close}>
              Close
            </button>
          </div>
        ) : step === 'closed' ? (
          <div className="donate-done">
            <h2 id={`${id}-title`}>Payment not completed</h2>
            <p>The payment window was closed before the gift went through. Nothing has been charged.</p>
            <button type="button" className="btn btn-wine" onClick={() => setStep('form')}>
              Try again
            </button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <h2 id={`${id}-title`}>Support the chapel</h2>
            {sandbox && <p className="donate-test">Test mode: no real money is taken.</p>}
            {intro && <p className="donate-intro">{intro}</p>}

            {allowMonthly && (
              <fieldset className="donate-frequency">
                <legend className="visually-hidden">How often</legend>
                {(['once', 'monthly'] as const).map((value) => (
                  <label key={value} className={frequency === value ? 'is-selected' : undefined}>
                    <input
                      type="radio"
                      name="frequency-choice"
                      value={value}
                      checked={frequency === value}
                      onChange={() => setFrequency(value)}
                    />
                    {value === 'once' ? 'Give once' : 'Give monthly'}
                  </label>
                ))}
              </fieldset>
            )}

            <fieldset className="donate-amounts" aria-describedby={errors?.amount ? `${id}-amount-error` : undefined}>
              <legend>Amount{monthly ? ' each month' : ''}</legend>
              <div className="donate-chips">
                {amounts.map((value) => (
                  <label key={value} className={choice === value ? 'is-selected' : undefined}>
                    <input type="radio" name="amount-choice" checked={choice === value} onChange={() => setChoice(value)} />
                    {rand(value)}
                  </label>
                ))}
                <label className={choice === 'other' ? 'is-selected' : undefined}>
                  <input type="radio" name="amount-choice" checked={choice === 'other'} onChange={() => setChoice('other')} />
                  Other
                </label>
              </div>
              {choice === 'other' && (
                <div className="donate-other">
                  <span aria-hidden="true">R</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoFocus
                    className="input"
                    aria-label="Other amount in rand"
                    placeholder={`${MIN_AMOUNT} or more`}
                    value={other}
                    onChange={(e) => setOther(e.target.value)}
                    aria-invalid={Boolean(errors?.amount)}
                  />
                </div>
              )}
              {errors?.amount && (
                <span id={`${id}-amount-error`} className="field-error">
                  {errors.amount}
                </span>
              )}
            </fieldset>

            <div className="donate-row">
              <div className="field">
                <label htmlFor={`${id}-first`}>First name</label>
                <input id={`${id}-first`} name="firstName" required autoComplete="given-name" className="input" aria-invalid={Boolean(errors?.name)} aria-describedby={errors?.name ? `${id}-name-error` : undefined} />
                {errors?.name && <span id={`${id}-name-error`} className="field-error">{errors.name}</span>}
              </div>
              <div className="field">
                <label htmlFor={`${id}-last`}>Surname</label>
                <input id={`${id}-last`} name="lastName" autoComplete="family-name" className="input" />
              </div>
            </div>
            <div className="field">
              <label htmlFor={`${id}-email`}>Email</label>
              <input id={`${id}-email`} name="email" type="email" required autoComplete="email" className="input" aria-invalid={Boolean(errors?.email)} aria-describedby={errors?.email ? `${id}-email-error` : undefined} />
              {errors?.email && <span id={`${id}-email-error`} className="field-error">{errors.email}</span>}
            </div>

            <div className="honeypot" aria-hidden="true">
              <label>
                Leave this empty
                <input type="text" name="website" tabIndex={-1} autoComplete="off" />
              </label>
            </div>

            <button type="submit" className="btn btn-wine donate-submit" disabled={pending || !amountValid}>
              {pending ? 'Opening secure payment…' : amountValid ? `Give ${rand(amount)}${monthly ? ' a month' : ''}` : 'Choose an amount'}
            </button>
            <p className={`form-status${message ? ' is-error' : ''}`} role="status" aria-live="polite">
              {message}
            </p>
            <p className="donate-note">
              {monthly
                ? 'Monthly gifts are charged to your card today and then on the same day each month. You can cancel at any time from the link in your PayFast email, or by writing to the chapel.'
                : 'Pay by card, instant EFT, SnapScan, Apple Pay and more.'}{' '}
              <span className="donate-secured">Secured by PayFast.</span>
            </p>
            <p className="donate-note donate-privacy">
              We use your name and email only to record and thank you for your gift. They are shared with PayFast to take the payment and are never sold. Card details are entered with PayFast and never reach this website.
            </p>
          </form>
        )}
      </dialog>
    </>
  )
}
