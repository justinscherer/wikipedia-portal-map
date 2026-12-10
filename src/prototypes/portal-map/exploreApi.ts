/**
 * Wikipedia calls for the portal map, copied from the rabbit-hole Explore map
 * (rabbitholes → rabbit-hole-path/explore), itself ported from the Explore
 * prototype (Minerva prototypes / page previews). Plain data in, plain data
 * out — DOM only to parse lead HTML.
 */
import { wikimediaApiFetchHeaders } from '@/config'

const LANG = 'en'
const REST = `https://${LANG}.wikipedia.org/api/rest_v1`
const ACTION = `https://${LANG}.wikipedia.org/w/api.php`
const headers = () => wikimediaApiFetchHeaders('portal-map')

export interface PageSummary {
  /** Canonical title, spaces not underscores. */
  title: string
  description: string
  thumbnail: string | null
  /** First sentence of the lead, plain text. */
  sentence: string
}

export interface IntroLink {
  title: string
  /** Index of the paragraph it was found in — earlier is more central. */
  paraIdx: number
}

/** Titles compare with spaces, case-insensitively (Explore's `norm`). */
export const norm = (t: string) => t.replace(/_/g, ' ').toLowerCase()

const summaries = new Map<string, Promise<PageSummary | null>>()

/** REST page summary, cached for the session. `null` when it can't be fetched. */
export function fetchPageSummary(title: string, signal?: AbortSignal): Promise<PageSummary | null> {
  const key = norm(title)
  const cached = summaries.get(key)
  if (cached) return cached
  const promise = (async () => {
    const res = await fetch(
      `${REST}/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`,
      {
        headers: headers(),
        signal,
      },
    )
    if (!res.ok) throw new Error(String(res.status))
    const data = (await res.json()) as {
      title?: string
      titles?: { normalized?: string }
      description?: string
      thumbnail?: { source?: string }
      extract?: string
    }
    return {
      title: (data.titles?.normalized ?? data.title ?? title).replace(/_/g, ' '),
      description: data.description ?? '',
      thumbnail: data.thumbnail?.source ?? null,
      sentence: firstSentence(data.extract ?? ''),
    }
  })().catch(() => {
    // Don't cache failures (including aborts) — the next open can try again.
    summaries.delete(key)
    return null
  })
  summaries.set(key, promise)
  return promise
}

/** The first sentence of a plain-text extract (Explore's `extractFirstSentence`). */
export function firstSentence(text: string): string {
  const m = text.search(/\.\s/)
  return m === -1 ? text : text.slice(0, m + 1)
}

const introLinks = new Map<string, Promise<IntroLink[]>>()

/**
 * Article links in the lead section's paragraphs, in reading order. Cached
 * for the session, so a link list fetched ahead (on hover) is there at once.
 */
export function fetchArticleIntroLinks(title: string, signal?: AbortSignal): Promise<IntroLink[]> {
  const key = norm(title)
  const cached = introLinks.get(key)
  if (cached) return cached
  const promise = loadArticleIntroLinks(title, signal).then((links) => {
    // Don't keep a failed (empty) answer: the next ask can try again.
    if (!links.length) introLinks.delete(key)
    return links
  })
  introLinks.set(key, promise)
  return promise
}

async function loadArticleIntroLinks(title: string, signal?: AbortSignal): Promise<IntroLink[]> {
  const params = new URLSearchParams({
    action: 'parse',
    page: title,
    prop: 'text',
    section: '0',
    redirects: '1',
    format: 'json',
    formatversion: '2',
    origin: '*',
  })
  const res = await fetch(`${ACTION}?${params}`, { headers: headers(), signal }).catch(() => null)
  if (!res?.ok) return []
  const data = (await res.json().catch(() => null)) as { parse?: { text?: string } } | null
  const html = data?.parse?.text
  if (!html) return []

  const doc = new DOMParser().parseFromString(html, 'text/html')
  const output = doc.querySelector('.mw-parser-output') ?? doc.body
  output
    .querySelectorAll(
      'sup,.reference,.reflist,.infobox,table.infobox,.taxobox,.sidebar,.navbox,.mw-editsection',
    )
    .forEach((el) => el.remove())

  const seen = new Set<string>()
  const links: IntroLink[] = []
  Array.from(output.querySelectorAll('p'))
    .filter((p) => p.textContent?.trim())
    .forEach((p, paraIdx) => {
      p.querySelectorAll('a[href^="/wiki/"]').forEach((a) => {
        const href = a.getAttribute('href') ?? ''
        if (/\/wiki\/(Help|Wikipedia|Special|File|Category|Template|Talk|Portal):/.test(href))
          return
        const text = a.textContent?.trim()
        if (!text || /^\[\d+\]$/.test(text)) return
        const t = decodeURIComponent(href.split('#')[0].slice(6)).replace(/_/g, ' ')
        if (seen.has(norm(t))) return
        seen.add(norm(t))
        links.push({ title: t, paraIdx })
      })
    })
  return links
}

/**
 * Which of these titles link to each other on Wikipedia. Returns sorted
 * `a|||b` keys of normalised titles (Explore's `ppAllConnections`). Asks only
 * for links among the titles themselves (`pltitles`), 50 × 50 at a time, so
 * any number of titles works and no page's long link list gets cut off.
 */
export async function fetchNodeConnections(
  titles: string[],
  signal?: AbortSignal,
): Promise<Set<string>> {
  const connections = new Set<string>()
  const unique = [...new Map(titles.map((t) => [norm(t), t])).values()]
  if (unique.length < 2) return connections
  const chunks: string[][] = []
  for (let i = 0; i < unique.length; i += 50) chunks.push(unique.slice(i, i + 50))
  const wanted = new Set(unique.map(norm))

  async function pair(from: string[], to: string[]) {
    let cont: Record<string, string> = {}
    for (let guard = 0; guard < 20; guard++) {
      const params = new URLSearchParams({
        action: 'query',
        prop: 'links',
        titles: from.join('|'),
        pltitles: to.join('|'),
        pllimit: 'max',
        redirects: '1',
        format: 'json',
        formatversion: '2',
        origin: '*',
        ...cont,
      })
      const res = await fetch(`${ACTION}?${params}`, { headers: headers(), signal }).catch(
        () => null,
      )
      if (!res?.ok) return
      const data = (await res.json().catch(() => null)) as {
        continue?: Record<string, string>
        query?: {
          pages?: { title: string; links?: { title: string }[] }[]
          redirects?: { from: string; to: string }[]
        }
      } | null
      // A title that redirects answers under its target's name.
      const alias = new Map((data?.query?.redirects ?? []).map((r) => [norm(r.to), norm(r.from)]))
      for (const page of data?.query?.pages ?? []) {
        const a = alias.get(norm(page.title)) ?? norm(page.title)
        for (const link of page.links ?? []) {
          const b = norm(link.title)
          if (wanted.has(a) && wanted.has(b) && a !== b) connections.add(edgeKey(a, b))
        }
      }
      if (!data?.continue) return
      cont = data.continue
    }
  }

  await Promise.all(chunks.flatMap((from) => chunks.map((to) => pair(from, to))))
  return connections
}

export const edgeKey = (a: string, b: string) => [norm(a), norm(b)].sort().join('|||')

/** Rank a summary as a graph thumbnail: people, then places, then anything with an image. */
export function scoreNode(summary: PageSummary): number {
  const desc = summary.description.toLowerCase()
  if (
    /\b(born|actor|actress|singer|musician|composer|politician|scientist|writer|poet|director|athlete|inventor|engineer|philosopher)\b/.test(
      desc,
    )
  )
    return 3
  if (
    /\b(city|town|village|country|nation|state|province|region|district|island|mountain|river|lake|municipality)\b/.test(
      desc,
    )
  )
    return 2
  if (summary.thumbnail) return 1
  return 0
}
