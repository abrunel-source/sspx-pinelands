import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

// Content only: the contact block now matches the chapel notices sheet of
// 5 December (phone, public email; the website forms go to the same address),
// and the Ignatian retreat no longer carries the past "pay and tell Fr Ginoux
// by 30 November" line. Every change is guarded on the current value, so
// nothing an editor has changed is overwritten. A migration runs once per
// database.

const context = () => ({ disableRevalidate: true })

const OLD = {
  phone: '+27 11 763 1050',
  email: 'sspxcapetown@gmail.com',
  formsRecipient: 'o.keiser@fsspx.email',
  retreatSummary:
    'The Spiritual Exercises, open to all adults, preached by Frs Esposito and Ginoux. R2,700 per person. You can still register: forms are at the back of the chapel. Speak to Fr Keiser for more information.',
  retreatExcerpt:
    'A five-day Ignatian retreat in Pretoria, open to all adults, preached by Frs Esposito and Ginoux. You can still register: there is still time to sign up.',
  payment:
    'Payment may be made in cash, given to Fr Ginoux before 30 November, or by EFT, using the bank details on the registration form with your name and “retreat” as the reference. If you need to pay in instalments, or have any dietary requirements, please let Fr Ginoux know by 30 November.',
}

const NEW = {
  phone: '+27 (011) 7631050',
  email: 'capetown@sspx.org.za',
  retreatSummary:
    'The Spiritual Exercises, open to all adults, preached by Frs Esposito and Ginoux. R2,700 per person. You can still register (forms at the back of the church). Still time to sign up: speak to Fr Keiser for more information.',
  retreatExcerpt:
    'A five-day Ignatian retreat in Pretoria, open to all adults, preached by Frs Esposito and Ginoux. You can still register (forms at the back of the church). Still time to sign up: speak to Fr Keiser for more information.',
  payment: 'You can still register (forms at the back of the church). Still time to sign up, speak to Fr Keiser for more information.',
}

// Replace the text of every text node equal to `from`; returns how many changed.
const replaceText = (node: unknown, from: string, to: string): number => {
  if (!node || typeof node !== 'object') return 0
  let n = 0
  const rec = node as { text?: unknown; children?: unknown[]; root?: unknown }
  if (rec.text === from) {
    rec.text = to
    n += 1
  }
  if (Array.isArray(rec.children)) for (const c of rec.children) n += replaceText(c, from, to)
  if (rec.root) n += replaceText(rec.root, from, to)
  return n
}

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  // Column defaults follow the config defaults (SiteSettings.ts).
  await db.execute(sql`ALTER TABLE "site_settings" ALTER COLUMN "phone" SET DEFAULT '+27 (011) 7631050';`)
  await db.execute(sql`ALTER TABLE "site_settings" ALTER COLUMN "email" SET DEFAULT 'capetown@sspx.org.za';`)
  await db.execute(sql`ALTER TABLE "site_settings" ALTER COLUMN "forms_recipient" SET DEFAULT 'capetown@sspx.org.za';`)

  // 1. Contact block (header, footer, contact section, structured data).
  const settings = await payload.findGlobal({ slug: 'site-settings', depth: 0, req })
  const data: Record<string, string> = {}
  if (settings.phone === OLD.phone) data.phone = NEW.phone
  if (settings.email === OLD.email) data.email = NEW.email
  if (settings.formsRecipient === OLD.formsRecipient) data.formsRecipient = NEW.email
  if (Object.keys(data).length) {
    await payload.updateGlobal({ slug: 'site-settings', data, context: context(), req })
  }

  // 2. Retreat event summary.
  const retreat = (
    await payload.find({ collection: 'events', where: { title: { equals: 'Ignatian retreat' } }, limit: 1, depth: 0, req })
  ).docs[0]
  if (retreat?.summary === OLD.retreatSummary) {
    await payload.update({
      collection: 'events',
      id: retreat.id,
      data: { summary: NEW.retreatSummary, _status: 'published' },
      context: context(),
      req,
    })
  }

  // 3. Retreat post: the past payment deadline paragraph and the excerpt.
  const post = (
    await payload.find({ collection: 'posts', where: { slug: { equals: 'ignatian-retreat-2026' } }, limit: 1, depth: 0, req })
  ).docs[0]
  if (post) {
    const content = structuredClone(post.content)
    const changed = replaceText(content, OLD.payment, NEW.payment)
    const update: Record<string, unknown> = {}
    if (changed) update.content = content
    if (post.excerpt === OLD.retreatExcerpt) update.excerpt = NEW.retreatExcerpt
    if (Object.keys(update).length) {
      await payload.update({
        collection: 'posts',
        id: post.id,
        data: { ...update, _status: 'published' },
        context: context(),
        req,
      })
    }
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Content stays: editors can change it in the admin. Only the defaults revert.
  await db.execute(sql`ALTER TABLE "site_settings" ALTER COLUMN "phone" SET DEFAULT '+27 11 763 1050';`)
  await db.execute(sql`ALTER TABLE "site_settings" ALTER COLUMN "email" SET DEFAULT 'sspxcapetown@gmail.com';`)
  await db.execute(sql`ALTER TABLE "site_settings" ALTER COLUMN "forms_recipient" SET DEFAULT 'o.keiser@fsspx.email';`)
}
