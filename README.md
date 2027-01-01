# SSPX Cape Town website

Website and content management system for the **Chapel of Our Lady of the Blessed Sacrament**, Society of Saint Pius X, Pinelands, Cape Town.

- **Website:** Next.js 16, built from the approved design (Cormorant Garamond and Public Sans, chapel wine `#7A1F2B`).
- **CMS:** Payload 3 running inside the same app at `/admin`, with the SSPX logo on the admin screens.
- **Database:** Postgres. **Uploads:** Vercel Blob in production, `./media` locally. **Email:** Resend.

## What editors can do

| Area in the admin | What it controls |
| --- | --- |
| **Content › Home page** | Every heading, paragraph and photo on the home page. |
| **Content › Mass schedule** | Mass times (home page schedule, hero box, footer), the First Fridays note, and an optional notice bar on every page. A description that starts with a date (`3 Jan: Sung Mass`) is a one-off Mass and leaves the site at midnight after that day; without one the row is a weekly time. When none are left, the site says times will be published soon and links to the latest news post with "chapel notice" in its title, or to News. |
| **Content › News & articles** | News posts with rich text, cover image, author, category and SEO fields. Old WordPress links redirect here. |
| **Content › Events** | The next upcoming event appears in the Community section. Otherwise it reads "Coming soon". |
| **Content › Media library** | Photos, with focal point and required alt text. |
| **Inbox › Donations** | Every gift made with the Give button, confirmed by PayFast. Giving is monthly only; each monthly payment is listed. |
| **Inbox › Form submissions** | Every contact message, mailing-list sign-up and school registration, with a status and internal notes. Messages the spam filter caught are marked **Spam** and are not emailed. |
| **Settings › Site settings** | Phone, email, address, map, YouTube and podcast links, and **the address website forms are emailed to** (default `capetown@sspx.org.za`). |
| **Admin › Users / Roles** | Who can sign in, and what each person can see and change. |

**Drafts and live preview.** The home page, Mass schedule, news posts and events autosave as drafts. Open **Live preview** to see the real page update as you type, on phone, tablet or desktop sizes, then press **Publish**. Visitors only ever see published content. Every change is kept under **Versions** and can be restored. News posts can also be scheduled to publish later.

## Users, roles and permissions

Access is role-based. A **role** is a set of permissions, and a **user** can have several roles.

For each part of the CMS, a role can grant:

- **See**: the section appears in the menu and can be opened. Without it, the section is hidden from that person.
- **Create**, **Edit**, **Delete**.
- **Publish** (content with drafts): without it, the person can only save drafts for someone else to publish.
- **Own items only** (news, events, media): limits the permissions above to items that person created.

The seed creates four starter roles, which you can change or delete:

| Role | For |
| --- | --- |
| Administrator | Everything, including users and roles |
| Editor | All content, including publishing. No users or settings. |
| Contributor | Drafts their own news posts and events. Cannot publish. |
| Chapel office | Form submissions, the Mass schedule and events |

**Super admins** (a checkbox on the user) can do everything. The first account ever created becomes a super admin automatically.

Built-in safeguards:

- Only super admins can make or edit super admins.
- Nobody but a super admin can change their own roles.
- Nobody but a super admin can edit a role they hold.
- Everyone can always edit their own name, email and password.

Anyone with "Edit users" can still give *other* accounts any role, so give that permission only to people you trust with everything.

**Adding someone:** Admin › Users › Create new. Enter their name and email, choose their roles and set a temporary password. Then ask them to use **Forgot password?** on the login screen to choose their own.

## Spam protection

The website forms have no puzzle for visitors to solve. Instead, every message has to pass these checks on the server:

- **Form ticket.** The page fetches a signed ticket once it has loaded in a browser. Bots that post straight to the server never get one. A contact message sent less than 3 seconds after the page loaded is treated as a bot (1.5 seconds for the email-only forms).
- **Hidden field.** A field people never see; bots tend to fill it in.
- **Rate limits** (counted in the database, so they hold on every server): 5 messages per sender per 10 minutes, and at most 30 emailed messages per hour for the whole site. Senders are recognised by a one-way code of their IP address; the address itself is never stored.
- **Duplicates.** The same message from the same email within a day is only sent once.
- **Link spam.** Messages with HTML or BBCode links, a link in the name, or more than two links are saved as **Spam** and not emailed. Check the Spam status now and then in case a real message was caught.

Bots that fail the ticket or hidden-field checks are shown the normal thank-you message, so they cannot tell what stopped them. The limits are at the top of `src/app/(frontend)/actions.ts`.

## Online giving (PayFast)

The **Give** button opens a giving window on the site: monthly giving only (there is no once-off option), suggested amounts (set in **Home page › Give › Giving window**) or any other amount, then name and email. Payment happens in PayFast's own secure window on top of the page (PayFast Onsite), or on PayFast's payment page if that window is unavailable. Every gift is a monthly PayFast subscription (card only). The server refuses any other frequency. The window shows "Secured by PayFast" and a short privacy notice, and a "Test mode" notice while the sandbox is in use.

**Switching it on.** Online giving turns itself on once `PAYFAST_MERCHANT_ID`, `PAYFAST_MERCHANT_KEY` and `PAYFAST_PASSPHRASE` are all set (and the site is redeployed). Until then the button behaves as before (the admin's "Donation link", or "Online giving coming soon") and nothing else on the site changes.

| Variable | Sandbox test | Live |
| --- | --- | --- |
| `PAYFAST_MODE` | `sandbox` | `live` |
| `PAYFAST_MERCHANT_ID` | `10063474` (the chapel's sandbox account) | the live merchant ID |
| `PAYFAST_MERCHANT_KEY` | sandbox dashboard › Settings › Developer settings | live dashboard, same page |
| `PAYFAST_PASSPHRASE` | sandbox dashboard › Settings › **Salt passphrase** | live dashboard, same page (required: monthly gifts are subscriptions) |
| `NEXT_PUBLIC_SERVER_URL` | `https://fsspx.co.za` (already set) | `https://fsspx.co.za` |
| `DONATIONS_ALERT_EMAIL` (optional) | who gets alerts if **Site settings › Send donation alerts to** is empty | same |

Set them in the Vercel **Production** environment only. Giving is deliberately switched off on Preview deployments: previews sit behind Vercel's login, which blocks PayFast's notifications, and the return, cancel and notify addresses always point at the production domain. The site also refuses to start a gift if `NEXT_PUBLIC_SERVER_URL` is not an https address or is a `*.vercel.app` host.

### Go-live checklist (in order)

1. **Merge** this change (the database migrations run on the next deploy; they only add things).
2. **Verify the Resend sending domain** (e.g. `fsspx.co.za`) so thank-you and alert emails arrive. Check that `NEXT_PUBLIC_SERVER_URL` is `https://fsspx.co.za` in Production.
3. **Choose the alert address**: Site settings › Contact › *Send donation alerts to* (empty = the forms address).
4. **Sandbox end-to-end test**, before the live switch. In the PayFast **sandbox** account turn on **Recurring Billing** and set a **Salt passphrase** (Settings). In Vercel Production set `PAYFAST_MODE=sandbox`, `PAYFAST_MERCHANT_ID=10063474`, `PAYFAST_MERCHANT_KEY` and `PAYFAST_PASSPHRASE` (the sandbox values), then redeploy. The giving window shows "Test mode: no real money is taken". Make one monthly test gift (sandbox card or wallet from the PayFast sandbox docs). Check both appear in **Inbox › Donations** (marked *Sandbox*, the monthly one with its subscription token) and in the sandbox dashboard, that the giver's thank-you email and the chapel alert arrive, then cancel the test subscription in the sandbox dashboard and check it shows as *Monthly: cancelled* here with a cancellation alert. Test gifts can be deleted afterwards.
5. **Live account**: get the live PayFast account approved, enable **Recurring Billing** and set the Salt passphrase.
6. **Switch to live**: in Vercel Production replace the three values with the live ones, set `PAYFAST_MODE=live`, redeploy, and make one small real gift to confirm.
7. **Decide** whether 18A tax certificates are wanted (not built: the thank-you email says it is not a tax certificate), and have the chapel sign off the short privacy line shown in the giving window.

### How it works

**What happens after a payment.** PayFast calls `/payfast/notify` for every payment, every later monthly payment, failures and cancellations. The site checks the signature, the merchant ID, asks PayFast to confirm the notification, and only then records it, inside a database transaction that locks that gift so a repeated or simultaneous notification is recorded once (PayFast payment IDs are also unique in the database). It answers PayFast straight away and sends the emails afterwards:

- the **giver** gets a thank-you email on their first payment (with how to change the card or cancel a monthly gift; PayFast also sends its own receipt, and ours says it is not a tax certificate);
- the **chapel alert address** gets an email for each new gift, each cancelled monthly gift and each failed payment.

Amounts that differ from the gift, or notifications from an unlisted address, are marked *Needs checking*. A failed monthly payment shows as *Monthly: last payment failed* and recovers on the next good payment; failed, pending and cancelled notifications are listed under **Payment events**.

**Givers changing or cancelling a monthly gift.** The giver's thank-you email links to PayFast's own "update card details" page for their subscription, and PayFast's emails carry their own manage link. Givers can also write to the chapel, who cancel it in the PayFast dashboard and the cancellation is recorded here automatically.

**For the treasurer.** **Inbox › Donations** lists date, name, email, frequency, amount, total received, status, test or live and reference, with search and filters. Above the list, **Download CSV** exports a date range (live gifts by default) for people whose role includes *See* on Donations. Anyone signed out, or without that permission, is refused.

**Safeguards.** The server re-checks every amount (R10 to R100 000, at most two decimals), frequency, name and email; at most 8 giving windows per visitor in 10 minutes; a hidden field and a signed page ticket stop bots.

### Tests

```bash
npm run typecheck
npm run test:unit    # validation, signatures, URLs, emails, CSV (no database needed)
npm run test:itn     # payment notifications against a migrated Postgres in DATABASE_URL (PayFast's confirm call is stubbed)
```

`test:itn` (and so `npm test`) writes to whatever `DATABASE_URL` points at, a value already set in the shell included. Outside production mode Payload also pushes the schema to that database and leaves a `dev` row in `payload_migrations`, which makes the next `payload migrate` stop and ask before running. Only use a throwaway database: check `DATABASE_URL` first.

## Automatic updates

Scheduled tasks keep the home page current without anyone editing it (schedules in `vercel.json`, in UTC):

| When (Cape Town) | What |
| --- | --- |
| Every day, 07:00 | Fetches the newest video from the chapel's YouTube channel (the Sunday homily) and shows it in the Homilies section. If YouTube's feed is down, it reads the channel's Videos page instead; if both fail, the last homily stays up. |
| Fridays, 18:00 | Tops up **Feasts & calendar** for the next ten weeks from the 1962 Roman calendar ([Missale Meum](https://www.missalemeum.com)): Sundays and feasts of the first and second class, with their liturgical colours. Feasts added by hand are never changed and replace the automatic entry for that day. |
| Every day, 00:05 | Marks the cached pages for a fresh render, so yesterday's Masses are gone. Visitors' browsers also drop them at midnight, on their own. |

The homily and feast tasks also run on every deploy, and can be run by hand with `npm run sync`. Set `CRON_SECRET` in Vercel so only Vercel's scheduler can trigger the tasks; the 00:05 one does not run without it.

**Seeing another day (Preview only).** On a Vercel Preview or in local development, `/?asOf=2026-12-14` shows the published Mass times as the home page would on that date. Production ignores it.

## Local development

Requirements: Node 20.9+ and a Postgres database.

```bash
cp .env.example .env        # then fill in DATABASE_URL, PAYLOAD_SECRET, PREVIEW_SECRET
npm install
npm run migrate             # create the tables
SEED_ADMIN_EMAIL=you@example.com SEED_ADMIN_PASSWORD='choose-one' npm run seed
npm run dev                 # http://localhost:3000 and http://localhost:3000/admin
```

Without `RESEND_API_KEY`, emails (form notifications, password resets) are printed to the terminal instead of sent.

`npm run seed` loads the current site content: home page text, Mass times, contact details, the photos, the *Open Letter to Confused Catholics* post migrated from WordPress, and the starter roles. It never overwrites anything that already exists.

## Deploying (Vercel)

1. Create a Postgres database (for example Neon, from the Vercel Marketplace) and a **Vercel Blob** store, and connect both to the project.
2. In Resend, verify the sending domain (e.g. `fsspx.co.za`) and create an API key.
3. Set the environment variables from `.env.example` in Vercel: `DATABASE_URL`, `PAYLOAD_SECRET`, `PREVIEW_SECRET`, `NEXT_PUBLIC_SERVER_URL=https://fsspx.co.za`, `RESEND_API_KEY`, `RESEND_FROM_ADDRESS`, `BLOB_READ_WRITE_TOKEN`, and the PayFast values when online giving is ready (see above).
4. Deploy. `vercel.json` runs `npm run ci`, which applies database migrations, loads the starting content if the media library is still empty (photos, home page, Mass times, the migrated post, starter roles), then builds. Content is only loaded on a database without photos, so later edits and deletions are never undone by a deploy. Without a Blob store connected, the text content loads and the photos follow on the first deploy after you connect one.
5. Open `/admin` and create the first account; it becomes a super admin.

## Changing the content model

After you add or change fields in `src/collections` or `src/globals`:

```bash
npm run generate:types                       # refresh src/payload-types.ts
npm run generate:importmap                   # if you added admin components
npm run migrate:create -- describe-change    # commit the new file in src/migrations
```

To make a new collection or global permissionable, add it to `src/access/resources.ts`. It then appears on the Roles screen automatically. Protect it with `collectionAccess()` or `globalAccess()` from `src/access/permissions.ts`. A global with drafts must use `globalAccess(slug, 'published')` with `publishedOrNotFound(slug)`, and its drafts are read through `src/lib/reads.ts`, which checks the editor again on every preview.

## Project layout

```
src/
  access/          role-based permissions (resources list + access helpers)
  collections/     Posts, Events, Media, FormSubmissions, Donations, Users, Roles
  globals/         HomePage, MassSchedule, SiteSettings
  app/(frontend)/  the public website, form and giving server actions, preview routes
  app/payfast/     PayFast payment notifications (ITN)
  app/(payload)/   the admin panel and REST/GraphQL API (generated by Payload)
  components/      site components and admin branding
  migrations/      database migrations
  seed/            initial content, photos and the migrated WordPress post
  styles/          site stylesheet (design tokens from the approved design)
```
