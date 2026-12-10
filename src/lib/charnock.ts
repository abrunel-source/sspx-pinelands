/**
 * Turns one of Fr Gregory Charnock's daily-notes emails into news posts.
 *
 * Pure text handling, no database: the email body is plain text with *asterisk*
 * emphasis, hard-wrapped lines and Substack tracking links. Each "(1) ... (2) ..."
 * part becomes one post in the Liturgical Year category. The words are kept as
 * sent; only the line wrapping, the tracking links and the image links are removed.
 * The email carries no pictures: they come from the public Substack post
 * (see substack.ts) and are placed by charnock-images.ts.
 */
import { slugify } from './format'

export const CHARNOCK_AUTHOR = 'Fr. Gregory Charnock'
export const CHARNOCK_CATEGORY = 'liturgical-year' as const

export type CharnockEmail = { subject?: string; body: string; date?: string }

/** A picture of a post. The first one is the cover; the others replace their caption paragraph. */
export type CharnockImage = {
  /** File name in the media library. */
  name: string
  alt: string
  caption: string
  /** Where to fetch it (importer) or ... */
  url?: string
  /** ... the file in the repository (content already committed). */
  file?: string
}

export type CharnockPost = {
  title: string
  slug: string
  html: string
  excerpt: string
  /** Search and share title, at most 60 characters with the site name. */
  metaTitle?: string
  /** Search and share description, 120 to 160 characters. */
  metaDescription?: string
  images?: CharnockImage[]
  /** ISO timestamp, midday in Cape Town on the day of the email. */
  publishedAt: string
  author: string
  category: typeof CHARNOCK_CATEGORY
}

const WRAP = 78 // the email is hard-wrapped at about 76 characters
const URL_ONLY = /^<https?:\/\/[^>\s]+>\s*$/
const INLINE_URL = /\s*<https?:\/\/[^>\s]+>(\s*[.,;:])?/g
const SMALL_WORDS = new Set(['the', 'a', 'an', 'in', 'on', 'of', 'at', 'st.', 'to', 'and'])

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
// *emphasis* becomes <em>; spaces left behind by removed links ("History </em> .") are closed up.
const inline = (s: string) =>
  escapeHtml(s)
    .replace(/\*([^*]+?)(\s*)\*/g, '<em>$1</em>$2')
    .replace(/\s+([.,;:])(?=\s|$)/g, '$1')
    .replace(/ {2,}/g, ' ')
const squash = (lines: string[]) => lines.map((l) => l.trim()).filter(Boolean).join(' ').replace(/\s{2,}/g, ' ')

/** "10 December 2026" for a timestamp, in Cape Town time. */
const longDate = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Johannesburg', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))

const isoDay = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))

/** One part of the email (the lines after its "(n) label -" line) to HTML. */
export function bodyToHtml(text: string): string {
  const out: string[] = []
  let para: string[] = []
  let caption = false
  let afterImage = false
  let list: string[] | null = null
  let item: string[] | null = null

  const flushPara = () => {
    if (para.length) out.push(caption ? `<p><em>${inline(squash(para))}</em></p>` : `<p>${inline(squash(para))}</p>`)
    para = []
  }
  const flushItem = () => {
    if (item && squash(item)) list!.push(`<li>${inline(squash(item))}</li>`)
    item = null
  }
  const closeList = () => {
    if (!list) return
    flushItem()
    out.push(`<ul>${list.join('')}</ul>`)
    list = null
  }

  const lines = text.replace(/\r/g, '').split('\n')
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]

    if (list) {
      if (/^\s+-\s*$/.test(line)) {
        flushItem()
        item = []
        continue
      }
      if (!line.trim()) continue
      if (/^\s{2,}\S/.test(line)) {
        item!.push(line.replace(INLINE_URL, (_m, p) => (p ? p.trim() : '')))
        continue
      }
      closeList()
    }

    if (!line.trim()) {
      flushPara()
      caption = false
      afterImage = false
      continue
    }
    if (/^-{5,}\s*$/.test(line)) {
      flushPara()
      caption = false
      out.push('<hr>')
      continue
    }
    if (/^\s+-\s*$/.test(line)) {
      flushPara()
      list = []
      item = []
      continue
    }
    if (URL_ONLY.test(line)) {
      // An image or title link: the link is dropped, and what follows it up to the
      // next blank line is the image's caption.
      flushPara()
      caption = true
      afterImage = true
      continue
    }

    line = line.replace(INLINE_URL, (_m, p) => (p ? p.trim() : ''))

    if (afterImage) {
      afterImage = false
      // The image's alt text ("Pope") sits on a line of its own before the caption.
      const t = line.trim()
      if (/^\S+$/.test(t) && !SMALL_WORDS.has(t.toLowerCase())) continue
    }

    const heading = /^\*([^*]{1,80})\*\s*$/.exec(line.trim())
    if (heading && !/[.:]$/.test(heading[1].trim())) {
      flushPara()
      caption = false
      const name = heading[1].trim()
      // A heading straight under another heading is a sub-heading.
      const underHeading = /^<h[23]>/.test(out[out.length - 1] ?? '')
      const tag = /^Lesson [IVX]+$/.test(name) || underHeading ? 'h3' : 'h2'
      out.push(`<${tag}>${escapeHtml(name)}</${tag}>`)
      continue
    }

    para.push(line)
    // A line that ends a sentence well short of the wrap width is a real break.
    const next = lines[i + 1]?.trim().split(/\s+/)[0] ?? ''
    const t = line.trim()
    if (!caption && /[.!?]\*?$/.test(t) && next && !URL_ONLY.test(lines[i + 1]) && t.length + 1 + next.length <= WRAP) flushPara()
  }
  flushPara()
  closeList()
  return out.join('\n')
}

const excerptOf = (html: string) => {
  const first = /<p>(.*?)<\/p>/s.exec(html)?.[1] ?? ''
  const text = first.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  if (text.length <= 220) return text
  const cut = text.slice(0, 220)
  // The last full sentence that fits, not counting "St." or "Fr." as a sentence end.
  const ends = [...cut.matchAll(/(\S+)[.!?](?=\s)/g)].filter((m) => !/^(St|Sts|Fr|Dr|Mr|Mgr|Bl)$/i.test(m[1]))
  const last = ends[ends.length - 1]
  const end = last ? last.index! + last[0].length : 0
  return end > 80 ? cut.slice(0, end) : `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

/** The saint or feast from the subject: "10 December: St. Melchiades, Pope and Martyr - (1) ..." */
const feastOf = (subject: string) => {
  const m = /^\s*\d{1,2}\s+\w+:\s*(.+?)\s+-\s+\(1\)/.exec(subject)
  return m?.[1] ?? subject.replace(/\s+-\s+\(1\).*$/, '').replace(/^\s*\d{1,2}\s+\w+:\s*/, '').trim()
}

const SITE_SUFFIX = ' · SSPX Cape Town'

/** "He Lived to See the Triumph of the Cross · SSPX Cape Town": 60 characters at most. */
export function metaTitleOf(title: string): string {
  const short = title.replace(/^.*?\swrites:\s*/i, '').replace(/:\s*from\s.*$/i, '').trim()
  const max = 60 - SITE_SUFFIX.length
  if (short.length <= max) return short + SITE_SUFFIX
  const cut = short.slice(0, max - 1)
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:.-]+$/, '')}…${SITE_SUFFIX}`
}

/** 120 to 160 characters from the excerpt: cut at a word when long, a closing line added when short. */
export function metaDescriptionOf(excerpt: string): string {
  let text = excerpt.replace(/\s+/g, ' ').trim()
  if (text.length > 160) {
    const cut = text.slice(0, 159)
    text = `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:.-]+$/, '')}…`
  }
  if (text.length < 120) text = `${text} From Fr. Gregory Charnock's daily notes.`
  return text.length > 160 ? text.slice(0, 159).replace(/\s+\S*$/, '') + '…' : text
}

const normal = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')

/**
 * Pictures of the public Substack post. The email keeps each caption (cut short,
 * without the photo credit) but not the picture; `placeImages` puts each picture
 * where the email's caption paragraph is.
 */
export type SubstackPicture = { url: string; alt: string; caption: string }
export function toCharnockImages(pictures: SubstackPicture[]): CharnockImage[] {
  return pictures.map((p, i) => ({
    name: `${new URL(p.url).pathname.split('/').pop() || `image-${i + 1}`}`,
    alt: p.alt,
    caption: p.caption,
    url: p.url,
  }))
}

export function parseCharnockEmail(email: CharnockEmail, pictures: SubstackPicture[] = []): CharnockPost[] {
  const body = email.body.replace(/\r/g, '')
  const when = email.date ?? new Date().toISOString()
  const day = isoDay(when)
  const publishedAt = `${day}T10:00:00.000Z`
  const sourceLine = `<hr>\n<p><em>From Fr. Gregory Charnock's daily notes, ${longDate(publishedAt)}.</em></p>`
  const feast = feastOf(email.subject ?? '')

  const marks = [...body.matchAll(/^\((\d+)\)\s+(.+?)\s*-?\s*$/gm)]
  if (!marks.length) throw new Error('No "(1) ..." part found in the email body: is this one of the daily notes?')

  return marks.map((m, i) => {
    const start = m.index! + m[0].length
    const end = i + 1 < marks.length ? marks[i + 1].index! : body.length
    let text = body.slice(start, end)
    const label = m[2].trim()

    let title: string
    if (/writes$/i.test(label)) {
      // "Chris Jackson writes -" is followed by the piece's own title.
      const firstLine = text.split('\n').find((l) => l.trim())!
      text = text.slice(text.indexOf(firstLine) + firstLine.length)
      title = `${label}: ${firstLine.trim()}`
    } else {
      const source = label.replace(/^From\s+/i, 'from ')
      title = feast ? `${feast}: ${source}` : label
    }

    const html = `${bodyToHtml(text)}\n${sourceLine}`
    const excerpt = excerptOf(html)
    return {
      title,
      slug: slugify(title),
      html,
      excerpt,
      metaTitle: metaTitleOf(title),
      metaDescription: metaDescriptionOf(excerpt),
      // The Substack post is the "... writes" piece; the other parts are the priest's own text.
      images: /writes$/i.test(label) ? toCharnockImages(pictures) : [],
      publishedAt,
      author: CHARNOCK_AUTHOR,
      category: CHARNOCK_CATEGORY,
    }
  })
}
