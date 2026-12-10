/**
 * Languages for the rail, as www.wikipedia.org lists them: the first eight
 * of the ten it puts round the globe (article counts fetched live). More
 * by name, Polish and Portuguese among them, open under "More languages".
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

/** Under "More languages", by name. */
export const MORE_LANGUAGES: PortalLanguage[] = [
  { code: 'ar', name: 'العربية', english: 'Arabic' },
  { code: 'arz', name: 'مصرى', english: 'Egyptian Arabic' },
  { code: 'ast', name: 'Asturianu', english: 'Asturian' },
  { code: 'az', name: 'Azərbaycanca', english: 'Azerbaijani' },
  { code: 'bg', name: 'Български', english: 'Bulgarian' },
  { code: 'bn', name: 'বাংলা', english: 'Bangla' },
  { code: 'ca', name: 'Català', english: 'Catalan' },
  { code: 'ce', name: 'Нохчийн', english: 'Chechen' },
  { code: 'cs', name: 'Čeština', english: 'Czech' },
  { code: 'cy', name: 'Cymraeg', english: 'Welsh' },
  { code: 'da', name: 'Dansk', english: 'Danish' },
  { code: 'el', name: 'Ελληνικά', english: 'Greek' },
  { code: 'eo', name: 'Esperanto', english: 'Esperanto' },
  { code: 'et', name: 'Eesti', english: 'Estonian' },
  { code: 'eu', name: 'Euskara', english: 'Basque' },
  { code: 'fa', name: 'فارسی', english: 'Persian' },
  { code: 'fi', name: 'Suomi', english: 'Finnish' },
  { code: 'gl', name: 'Galego', english: 'Galician' },
  { code: 'he', name: 'עברית', english: 'Hebrew' },
  { code: 'hi', name: 'हिन्दी', english: 'Hindi' },
  { code: 'hu', name: 'Magyar', english: 'Hungarian' },
  { code: 'hy', name: 'Հայերեն', english: 'Armenian' },
  { code: 'id', name: 'Bahasa Indonesia', english: 'Indonesian' },
  { code: 'ko', name: '한국어', english: 'Korean' },
  { code: 'lt', name: 'Lietuvių', english: 'Lithuanian' },
  { code: 'ms', name: 'Bahasa Melayu', english: 'Malay' },
  { code: 'nl', name: 'Nederlands', english: 'Dutch' },
  { code: 'no', name: 'Norsk (bokmål)', english: 'Norwegian (Bokmål)' },
  { code: 'pl', name: 'Polski', english: 'Polish' },
  { code: 'pt', name: 'Português', english: 'Portuguese' },
  { code: 'ro', name: 'Română', english: 'Romanian' },
  { code: 'sh', name: 'Srpskohrvatski', english: 'Serbo-Croatian' },
  { code: 'sk', name: 'Slovenčina', english: 'Slovak' },
  { code: 'sr', name: 'Српски / Srpski', english: 'Serbian' },
  { code: 'sv', name: 'Svenska', english: 'Swedish' },
  { code: 'ta', name: 'தமிழ்', english: 'Tamil' },
  { code: 'th', name: 'ไทย', english: 'Thai' },
  { code: 'tr', name: 'Türkçe', english: 'Turkish' },
  { code: 'uk', name: 'Українська', english: 'Ukrainian' },
  { code: 'ur', name: 'اردو', english: 'Urdu' },
  { code: 'uz', name: 'Oʻzbekcha', english: 'Uzbek' },
  { code: 'vi', name: 'Tiếng Việt', english: 'Vietnamese' },
  { code: 'war', name: 'Winaray', english: 'Waray' },
  { code: 'zh-min-nan', name: 'Bân-lâm-gú', english: 'Min Nan' },
  { code: 'yue', name: '粵語', english: 'Cantonese' },
]

/** Every Wikipedia, at the end of "More languages". */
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
