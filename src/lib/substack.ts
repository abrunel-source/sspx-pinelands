/**
 * Reads the pictures of a public Substack post.
 *
 * The daily-notes email reaches us as plain text: the pictures are gone and only
 * their captions are left. The same piece is public on Substack, and its HTML has
 * every picture with its caption, so the importer fetches that instead of
 * guessing. Pure parsing here (no database); only `fetchSubstackImages` uses the network.
 */
import { JSDOM } from 'jsdom'

export type SubstackImage = {
  /** Full-size file on Substack's own storage (not the resized CDN copy). */
  url: string
  alt: string
  caption: string
}

/** `post_id=228643095` in the email's own "read online" link. */
export const substackPostId = (text: string): string | null => /[?&]post_id=(\d+)/.exec(text)?.[1] ?? null

/** The CDN link wraps the real file: `.../image/fetch/<options>/https%3A%2F%2Fbucket%2F...`. */
export const originalImageUrl = (src: string): string => {
  const wrapped = /\/(https?%3A%2F%2F[^\s"']+)$/i.exec(src)
  return wrapped ? decodeURIComponent(wrapped[1]) : src
}

/** One clause of the caption as alt text when the author wrote none. */
const altFromCaption = (caption: string) => {
  // "St." and "Fr." are not the end of a clause.
  const clause = caption.split(/,\s|(?<!\b(?:St|Sts|Fr|Dr|Mr|Mgr|Bl))\.\s/)[0]?.trim() || caption
  return clause.length <= 125 ? clause : `${clause.slice(0, clause.lastIndexOf(' ', 125))}`
}

/** Every picture of the post body, in reading order, with its caption. */
export function substackImages(bodyHtml: string): SubstackImage[] {
  const doc = new JSDOM(bodyHtml).window.document
  const found: SubstackImage[] = []
  for (const fig of Array.from(doc.querySelectorAll('figure'))) {
    const img = fig.querySelector('img')
    const src = img?.getAttribute('src')
    if (!img || !src) continue
    const caption = (fig.querySelector('figcaption')?.textContent ?? '').replace(/\s+/g, ' ').trim()
    const alt = (img.getAttribute('alt') ?? '').trim() || altFromCaption(caption)
    found.push({ url: originalImageUrl(src), alt, caption })
  }
  return found
}

/** The public post, by the id found in the email. Returns no pictures if it cannot be read. */
export async function fetchSubstackImages(postId: string, fetchImpl: typeof fetch = fetch): Promise<SubstackImage[]> {
  const res = await fetchImpl(`https://substack.com/api/v1/posts/by-id/${encodeURIComponent(postId)}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; sspx-pinelands-importer)' },
  })
  if (!res.ok) throw new Error(`Substack post ${postId}: HTTP ${res.status}`)
  const data = (await res.json()) as { post?: { body_html?: string | null } }
  const html = data.post?.body_html
  if (!html) throw new Error(`Substack post ${postId}: no public body (paid or removed?)`)
  return substackImages(html)
}
