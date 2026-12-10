/**
 * How Wikidata relates two Wikipedia articles, for "Links only":
 * each article's Wikidata item (from English Wikipedia's page props), then
 * one Wikidata Query Service request for the properties that link each
 * pair of items, in either direction, then those properties' English names
 * from the Wikidata API. (Asking the query service for the names itself
 * made the query ~100× slower.)
 */
import { wikimediaApiFetchHeaders } from '@/config'
import { norm } from './exploreApi'

/** A property that links two items; `reversed` when it's the second item's statement about the first. */
export interface Relation {
  label: string
  reversed: boolean
}

const ACTION = 'https://en.wikipedia.org/w/api.php'
const SPARQL = 'https://query.wikidata.org/sparql'
const WIKIDATA = 'https://www.wikidata.org/w/api.php'
const DIRECT = 'http://www.wikidata.org/prop/direct/'

/** Property names (English) by id, for the session. */
const propertyLabels = new Map<string, string>()

/** English names for these property ids, 50 a request. */
async function fetchPropertyLabels(ids: string[], signal?: AbortSignal): Promise<void> {
  const wanted = [...new Set(ids)].filter((id) => !propertyLabels.has(id))
  for (let i = 0; i < wanted.length; i += 50) {
    const batch = wanted.slice(i, i + 50)
    const params = new URLSearchParams({
      action: 'wbgetentities',
      ids: batch.join('|'),
      props: 'labels',
      languages: 'en',
      format: 'json',
      origin: '*',
    })
    const res = await fetch(`${WIKIDATA}?${params}`, {
      headers: wikimediaApiFetchHeaders('portal-map links only'),
      signal,
    }).catch(() => null)
    const data = (await res?.json().catch(() => null)) as {
      entities?: Record<string, { labels?: { en?: { value: string } } }>
    } | null
    for (const id of batch) propertyLabels.set(id, data?.entities?.[id]?.labels?.en?.value ?? id)
  }
}

/** Wikidata item ids by normalised article title, for the session. `null`: none. */
const itemIds = new Map<string, string | null>()

/** Each title's Wikidata item id (following redirects), 50 titles a request. */
export async function fetchItemIds(
  titles: string[],
  signal?: AbortSignal,
): Promise<Map<string, string | null>> {
  const wanted = [...new Set(titles)].filter((t) => !itemIds.has(norm(t)))
  for (let i = 0; i < wanted.length; i += 50) {
    const batch = wanted.slice(i, i + 50)
    const params = new URLSearchParams({
      action: 'query',
      prop: 'pageprops',
      ppprop: 'wikibase_item',
      redirects: '1',
      titles: batch.join('|'),
      format: 'json',
      formatversion: '2',
      origin: '*',
    })
    const res = await fetch(`${ACTION}?${params}`, {
      headers: wikimediaApiFetchHeaders('portal-map links only'),
      signal,
    }).catch(() => null)
    const data = (await res?.json().catch(() => null)) as {
      query?: {
        normalized?: { from: string; to: string }[]
        redirects?: { from: string; to: string }[]
        pages?: { title: string; pageprops?: { wikibase_item?: string } }[]
      }
    } | null
    if (!data?.query) continue
    const normalized = new Map((data.query.normalized ?? []).map((r) => [r.from, r.to]))
    const redirects = new Map((data.query.redirects ?? []).map((r) => [r.from, r.to]))
    const byTitle = new Map(
      (data.query.pages ?? []).map((p) => [p.title, p.pageprops?.wikibase_item ?? null]),
    )
    for (const t of batch) {
      const n = normalized.get(t) ?? t
      const page = redirects.get(n) ?? n
      itemIds.set(norm(t), byTitle.get(page) ?? null)
    }
  }
  return new Map(titles.map((t) => [norm(t), itemIds.get(norm(t)) ?? null]))
}

/** Relations by `itemA|itemB`, for the session. */
const relations = new Map<string, Relation[]>()

const pairKey = (a: string, b: string) => `${a}|${b}`

/**
 * The properties linking each pair of items, either way round: an `a → b`
 * statement reads forward; a `b → a` one is marked `reversed`. Up to 100
 * pairs a query.
 */
export async function fetchRelations(
  pairs: [string, string][],
  signal?: AbortSignal,
): Promise<Map<string, Relation[]>> {
  const todo = pairs.filter(([a, b]) => !relations.has(pairKey(a, b)))
  for (let i = 0; i < todo.length; i += 100) {
    const batch = todo.slice(i, i + 100)
    const values = batch.map(([a, b]) => `(wd:${a} wd:${b})`).join(' ')
    const query = `SELECT ?a ?b ?dir ?d WHERE {
  VALUES (?a ?b) { ${values} }
  { ?a ?d ?b . BIND("f" AS ?dir) } UNION { ?b ?d ?a . BIND("r" AS ?dir) }
  FILTER(STRSTARTS(STR(?d), "${DIRECT}"))
}`
    // No custom headers here: the query service is read cross-site without a preflight.
    const res = await fetch(`${SPARQL}?${new URLSearchParams({ query, format: 'json' })}`, {
      signal,
    }).catch(() => null)
    const data = (await res?.json().catch(() => null)) as {
      results?: {
        bindings?: {
          a: { value: string }
          b: { value: string }
          dir: { value: string }
          d: { value: string }
        }[]
      }
    } | null
    if (!data?.results) continue
    const rows = data.results.bindings ?? []
    const id = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1)
    await fetchPropertyLabels(
      rows.map((r) => id(r.d.value)),
      signal,
    )
    if (signal?.aborted) return new Map()
    // Every pair asked about gets an answer, even if it's "none".
    for (const [a, b] of batch) relations.set(pairKey(a, b), [])
    for (const row of rows) {
      const key = pairKey(id(row.a.value), id(row.b.value))
      const label = propertyLabels.get(id(row.d.value))
      if (!label) continue
      const list = relations.get(key) ?? []
      const reversed = row.dir.value === 'r'
      if (!list.some((r) => r.label === label && r.reversed === reversed))
        list.push({ label, reversed })
      relations.set(key, list)
    }
  }
  // Only pairs with an answer: one whose query failed stays unknown (not "none").
  const out = new Map<string, Relation[]>()
  for (const [a, b] of pairs) {
    const known = relations.get(pairKey(a, b))
    if (known) out.set(pairKey(a, b), known)
  }
  return out
}

export { pairKey }
