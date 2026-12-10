<script setup lang="ts">
/**
 * The left rail, as plain text: the Wikipedia logo as article pages show
 * it, then what www.wikipedia.org has besides search, written out like an
 * about page — one paragraph per module (languages, the app, a donation
 * ask, other projects, the footer), no headings, links inline, and
 * what were buttons as [bracketed] links. Each paragraph's call to action
 * is bold. (Search floats over the map; the
 * portal's vertical logo is the card in the middle of it.)
 */
import { ALL_LANGUAGES_URL, RAIL_LANGUAGES as LANGUAGES } from './languages'

const base = import.meta.env.BASE_URL
const asset = (file: string) => `${base}portal/${file}`

const PROJECTS = [
  { name: 'Commons', tagline: 'Free media collection', href: 'https://commons.wikimedia.org/' },
  { name: 'Wikivoyage', tagline: 'Free travel guide', href: 'https://www.wikivoyage.org/' },
  { name: 'Wiktionary', tagline: 'Free dictionary', href: 'https://www.wiktionary.org/' },
  { name: 'Wikibooks', tagline: 'Free textbooks', href: 'https://www.wikibooks.org/' },
  { name: 'Wikidata', tagline: 'Free knowledge base', href: 'https://www.wikidata.org/' },
  { name: 'Wikiversity', tagline: 'Free course materials', href: 'https://www.wikiversity.org/' },
  { name: 'Wikiquote', tagline: 'Free quote compendium', href: 'https://www.wikiquote.org/' },
  { name: 'Wikisource', tagline: 'Free content library', href: 'https://www.wikisource.org/' },
  {
    name: 'Wikispecies',
    tagline: 'Free species directory',
    href: 'https://species.wikimedia.org/',
  },
  {
    name: 'Wikifunctions',
    tagline: 'Free function library',
    href: 'https://www.wikifunctions.org/',
  },
  { name: 'MediaWiki', tagline: 'Free & open wiki software', href: 'https://www.mediawiki.org/' },
  { name: 'Meta-Wiki', tagline: 'Community coordination', href: 'https://meta.wikimedia.org/' },
]
</script>

<template>
  <aside class="rail" aria-label="Wikipedia">
    <a class="rail__logo" href="https://en.wikipedia.org/wiki/Main_Page" aria-label="Wikipedia">
      <img class="rail__logo-icon" :src="asset('enwiki-25.svg')" width="50" height="50" alt="" />
      <span class="rail__logo-words">
        <img
          class="rail__wordmark"
          :src="asset('wikipedia-wordmark-en-25.svg')"
          width="120"
          height="18"
          alt="Wikipedia"
        />
        <img
          class="rail__tagline"
          :src="asset('wikipedia-tagline-en-25.svg')"
          width="117"
          height="13"
          alt="The Free Encyclopedia"
        />
      </span>
    </a>

    <p>
      <strong>Read Wikipedia in your language:</strong>{{ ' ' }}
      <!-- Each dot stays on the line of the link before it. -->
      <template v-for="(l, i) in LANGUAGES" :key="l.code">
        <a :href="`https://${l.code}.wikipedia.org/`" :lang="l.code" :title="l.english">{{
          l.name
        }}</a
        >{{ i < LANGUAGES.length - 1 ? '\u00a0· ' : ' ' }}
      </template>
      <a class="rail__bracket" :href="ALL_LANGUAGES_URL">All languages</a>
    </p>

    <p>
      <strong
        >Download Wikipedia for
        <a class="rail__bracket" href="https://play.google.com/store/apps/details?id=org.wikipedia"
          >Android</a
        >
        or
        <a class="rail__bracket" href="https://apps.apple.com/app/apple-store/id324715238">iOS</a
        >.</strong
      >
      Save your favorite articles to read offline, sync your reading lists across devices and
      customize your reading experience.
    </p>

    <p>
      Wikipedia is hosted by the
      <a href="https://wikimediafoundation.org/">Wikimedia Foundation</a>, a non-profit organization
      that also hosts a range of other projects.
      <strong
        >You can support our work with a donation.
        <a class="rail__bracket" href="https://donate.wikimedia.org/">Donate now</a></strong
      >
    </p>

    <p>
      Other projects:
      <template v-for="(p, i) in PROJECTS" :key="p.name">
        <a :href="p.href" :title="p.tagline">{{ p.name }}</a
        >{{ i < PROJECTS.length - 1 ? '\u00a0· ' : '' }}
      </template>
    </p>

    <p class="rail__small">
      This page is available under the
      <a href="https://creativecommons.org/licenses/by-sa/4.0/"
        >Creative Commons Attribution-ShareAlike License</a
      >.
      <a class="rail__bracket" href="https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use"
        >Terms of Use</a
      >{{ ' ' }}
      <a class="rail__bracket" href="https://foundation.wikimedia.org/wiki/Policy:Privacy_policy"
        >Privacy Policy</a
      >
    </p>
  </aside>
</template>

<style scoped>
/* Plain text, like an about page: serif body, underlined links, nothing boxed. */
.rail {
  position: relative;
  z-index: 2;
  box-sizing: border-box;
  flex: 0 0 288px;
  width: 288px;
  height: 100%;
  min-height: 0;
  padding: var(--spacing-100);
  overflow-y: auto;
  overscroll-behavior: contain;
  border-right: var(--border-width-base) var(--border-style-base) var(--border-color-base);
  background-color: var(--background-color-base);
  font-family: var(--font-family-serif);
  font-size: var(--font-size-medium);
  line-height: var(--line-height-medium);
  color: var(--color-base);
}

.rail p {
  margin: 0 0 var(--spacing-100);
}

.rail a {
  color: var(--color-progressive);
  text-decoration: underline;
}

.rail a:visited {
  color: var(--color-visited);
}

.rail__logo {
  display: inline-flex;
  align-items: center;
  gap: var(--spacing-50);
  margin-bottom: var(--spacing-100);
}

.rail a.rail__logo {
  text-decoration: none;
}

.rail__logo-icon {
  display: block;
  width: 50px;
  height: 50px;
}

.rail__logo-words {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.rail__wordmark,
.rail__tagline {
  display: block;
  height: auto;
}

[data-theme='dark'] .rail__wordmark,
[data-theme='dark'] .rail__tagline {
  filter: invert(1) hue-rotate(180deg);
}

/* What were buttons: [bracketed] links, inline with the text. */
.rail__bracket {
  white-space: nowrap;
}

.rail__bracket::before {
  content: '[';
}

.rail__bracket::after {
  content: ']';
}

.rail__small {
  font-size: var(--font-size-small);
  line-height: var(--line-height-small);
  color: var(--color-subtle);
}

/* Narrow screens: the rail becomes a top sheet over a shorter map. */
@media (max-width: 719px) {
  .rail {
    flex: 0 0 auto;
    width: 100%;
    height: auto;
    max-height: 40vh;
  }
}
</style>
