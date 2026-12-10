/**
 * Languages for the rail, as www.wikipedia.org lists them: the first eight
 * of the ten it puts round the globe (article counts fetched live). The
 * rest, Polish and Portuguese among them, are behind "More languages".
 */
import { wikimediaApiFetchHeaders } from '@/config'

export interface PortalLanguage {
  code: string
  /** Name in its own language. */
  name: string
  /** English name, for the link title. */
  english: string
}

export const TOP_LANGUAGES: PortalLanguage[] = [
  { code: 'en', name: 'English', english: 'English' },
  { code: 'ja', name: '日本語', english: 'Japanese' },
  { code: 'ru', name: 'Русский', english: 'Russian' },
  { code: 'de', name: 'Deutsch', english: 'German' },
  { code: 'es', name: 'Español', english: 'Spanish' },
  { code: 'fr', name: 'Français', english: 'French' },
  { code: 'zh', name: '中文', english: 'Chinese' },
  { code: 'it', name: 'Italiano', english: 'Italian' },
]

/** Every Wikipedia, for "More languages". */
export const ALL_LANGUAGES_URL = 'https://meta.wikimedia.org/wiki/List_of_Wikipedias'

/** A wiki's article count, or null when it can't be fetched. */
export async function fetchArticleCount(
  code: string,
  signal?: AbortSignal,
): Promise<number | null> {
  const params = new URLSearchParams({
    action: 'query',
    meta: 'siteinfo',
    siprop: 'statistics',
    format: 'json',
    formatversion: '2',
    origin: '*',
  })
  const res = await fetch(`https://${code}.wikipedia.org/w/api.php?${params}`, {
    headers: wikimediaApiFetchHeaders('portal-map languages'),
    signal,
  }).catch(() => null)
  if (!res?.ok) return null
  const data = (await res.json().catch(() => null)) as {
    query?: { statistics?: { articles?: number } }
  } | null
  return data?.query?.statistics?.articles ?? null
}

/** As the portal shows it: rounded down to the thousand, "7,123,000+ articles". */
export function formatCount(n: number): string {
  return `${(Math.floor(n / 1000) * 1000).toLocaleString('en')}+ articles`
}
