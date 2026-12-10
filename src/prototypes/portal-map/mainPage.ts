/**
 * Every article linked from English Wikipedia's Main Page, grouped by the
 * section it appears in. Taken from a saved copy of the Main Page on
 * 10 December 2026 (namespace links — Wikipedia:, Template:, Special:, Talk:
 * — left out).
 *
 * Each section's `hub` is the article that section leads with (bold on the
 * Main Page, or the one its picture shows); it's drawn as a card and the
 * section's other links bloom around it.
 *
 * Section colours are Codex's "option" colour tokens — one hue per section,
 * each with a text, a background and a border shade that follow dark mode.
 */
import {
  cdxIconCalendar,
  cdxIconEdit,
  cdxIconImage,
  cdxIconLightbulb,
  cdxIconLogoWikipedia,
  cdxIconNewspaper,
  cdxIconStar,
} from '@wikimedia/codex-icons'
import type { Icon } from '@wikimedia/codex-icons'

export const MAIN_PAGE_DATE = '10 December 2026'

export interface Tone {
  /** Text and icons. */
  text: string
  /** Fills behind text (tiles without an image, the key's icon discs). */
  bg: string
  /** Dots, lines and card edges. */
  line: string
}

type Hue = 'red' | 'orange' | 'yellow' | 'lime' | 'green' | 'blue' | 'purple' | 'pink' | 'maroon'

/** A Codex option hue: `--color-option-*`, `--background-color-option-*`, `--border-color-option-*`. */
export const optionTone = (hue: Hue): Tone => ({
  text: `var(--color-option-${hue})`,
  bg: `var(--background-color-option-${hue})`,
  line: `var(--border-color-option-${hue})`,
})

/** Neutral Codex tones for the centre. */
export const NEUTRAL_TONE: Tone = {
  text: 'var(--color-base)',
  bg: 'var(--background-color-interactive)',
  line: 'var(--border-color-emphasized)',
}

export interface MainPageSection {
  id: string
  /** Chip and card eyebrow label. */
  label: string
  icon: Icon
  /** Codex colour tokens for the section. */
  tone: Tone
  hub: string
  links: string[]
}

/** The Main Page's welcome banner — the centre of the map. */
export const WELCOME: MainPageSection = {
  id: 'welcome',
  label: 'Welcome to Wikipedia',
  icon: cdxIconLogoWikipedia,
  tone: NEUTRAL_TONE,
  hub: 'Wikipedia',
  links: ['Free content', 'English language'],
}

export const SECTIONS: MainPageSection[] = [
  {
    id: 'tfa',
    label: "Today's featured article",
    icon: cdxIconStar,
    tone: optionTone('blue'),
    hub: 'Louis Slotin',
    links: [
      'Physicist',
      'Chemist',
      'Manhattan Project',
      'Pit (nuclear weapon)',
      'Los Alamos National Laboratory',
      'New Mexico',
      'Nuclear chain reaction',
      'Ionizing radiation',
      'Criticality accident',
      'Harry Daghlian',
      'Demon core',
      'Sicilian Baroque',
      'Hilda Dajč',
      'Map',
    ],
  },
  {
    id: 'itn',
    label: 'In the news',
    icon: cdxIconNewspaper,
    tone: optionTone('red'),
    hub: 'Frank Miller',
    links: [
      'Adama Barrow',
      '2026 Gambian presidential election',
      '2026 Papua riots',
      'Western New Guinea',
      'Papua conflict',
      'Kendari',
      'World Meteorological Organization',
      '2026–2027 El Niño event',
      'Super El Niño events',
      '2026 Iran war',
      'Russo-Ukrainian war (2022–present)',
      'Timeline of the Russo-Ukrainian war (1 September 2026 – present)',
      '2026 Yemen offensives',
      'Deaths in 2026',
      "Charles O'Rear",
      'Alain Lombard',
      'Oleksandr Melnyk (musician)',
      'Win Variation',
      'Jeanne Pruett',
      'Chi McBride',
    ],
  },
  {
    id: 'dyk',
    label: 'Did you know …',
    icon: cdxIconLightbulb,
    tone: optionTone('green'),
    hub: 'Anatolian hieroglyph inscriptions',
    links: [
      'Carchemish',
      'Hittite language',
      'Luwian language',
      'Carolyn Bessette Kennedy',
      'John F. Kennedy Jr.',
      'France at the 1958 FIFA World Cup',
      'Just Fontaine',
      'Manohara Odelia Pinot',
      'Alfredo Sánchez Monteseirín',
      'Connie Francis Sings the All-Time International Hits',
      'Connie Francis',
      'Charles Harrington',
      'New Karakorum',
      'Crystal River Archaeological State Park',
    ],
  },
  {
    id: 'otd',
    label: 'On this day',
    icon: cdxIconCalendar,
    tone: optionTone('orange'),
    hub: 'Alfred Nobel',
    links: [
      'December 10',
      'Human Rights Day',
      'Nobel Banquet',
      '1861',
      'Nguyễn Trung Trực',
      'Lorcha (boat)',
      '1901',
      'Nobel Prize',
      '1911',
      'Calbraith Perry Rodgers',
      'Transcontinental flight',
      '1936',
      'Edward VIII',
      'Wallis Simpson',
      'Abdication of Edward VIII',
      'George VI',
      'Michael IV the Paphlagonian',
      'Melvil Dewey',
      'Harold Alexander, 1st Earl Alexander of Tunis',
      'Kang Daniel',
      'December 9',
      'December 11',
      'List of days of the year',
    ],
  },
  {
    id: 'tfp',
    label: "Today's featured picture",
    icon: cdxIconImage,
    tone: optionTone('purple'),
    hub: 'Tree swallow',
    links: [
      'Bird migration',
      'Swallow',
      'Species description',
      'Louis Pierre Vieillot',
      'Tachycineta',
      'Phylogenetics',
      'Glossary of bird terms',
      'Climate change',
      'Monogamy',
      'Extra-pair copulation',
      'Nest box',
      'Jamaica Bay Wildlife Refuge',
    ],
  },
  {
    id: 'afi',
    label: "Today's article for improvement",
    icon: cdxIconEdit,
    tone: optionTone('yellow'),
    hub: 'Sports governing body',
    // Its links are left off the map.
    links: [],
  },
]
