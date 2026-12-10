<script setup lang="ts">
/**
 * The left rail: the Wikipedia logo as article pages show it, then what
 * www.wikipedia.org has besides search — the languages, a donation ask, the
 * app, the other Wikimedia projects and the footer. (Search floats over the
 * map; the portal's vertical logo is the card in the middle of it.)
 */
import { onBeforeUnmount, reactive, ref } from 'vue'
import { CdxButton, CdxIcon } from '@wikimedia/codex'
import { cdxIconCollapse, cdxIconExpand, cdxIconHeart } from '@wikimedia/codex-icons'

import {
  ALL_LANGUAGES_URL,
  MORE_LANGUAGES,
  TOP_LANGUAGES,
  fetchArticleCount,
  formatCount,
} from './languages'

const base = import.meta.env.BASE_URL
const asset = (file: string) => `${base}portal/${file}`

/* Live article counts for the top languages. */
const counts = reactive(new Map<string, number | null>())
const abort = new AbortController()
for (const l of TOP_LANGUAGES) {
  void fetchArticleCount(l.code, abort.signal).then((n) => {
    if (!abort.signal.aborted) counts.set(l.code, n)
  })
}
onBeforeUnmount(() => abort.abort())

/** "More languages" accordion. */
const moreLanguages = ref(false)

const SISTERS = [
  {
    name: 'Commons',
    tagline: 'Free media collection',
    href: 'https://commons.wikimedia.org/',
    icon: 'Commons-logo.svg.png',
  },
  {
    name: 'Wikivoyage',
    tagline: 'Free travel guide',
    href: 'https://www.wikivoyage.org/',
    icon: 'Wikivoyage-Logo-v3-icon.svg.png',
  },
  {
    name: 'Wiktionary',
    tagline: 'Free dictionary',
    href: 'https://www.wiktionary.org/',
    icon: 'Wiktionary-logo-en-v2.svg.png',
  },
  {
    name: 'Wikibooks',
    tagline: 'Free textbooks',
    href: 'https://www.wikibooks.org/',
    icon: 'Wikibooks-logo.svg.png',
  },
  {
    name: 'Wikidata',
    tagline: 'Free knowledge base',
    href: 'https://www.wikidata.org/',
    icon: 'Wikidata-logo.svg.png',
  },
  {
    name: 'Wikiversity',
    tagline: 'Free course materials',
    href: 'https://www.wikiversity.org/',
    icon: 'Wikiversity_logo_2017.svg.png',
  },
  {
    name: 'Wikiquote',
    tagline: 'Free quote compendium',
    href: 'https://www.wikiquote.org/',
    icon: 'Wikiquote-logo.svg.png',
  },
  {
    name: 'Wikisource',
    tagline: 'Free content library',
    href: 'https://www.wikisource.org/',
    icon: 'Wikisource-logo.svg.png',
  },
  {
    name: 'Wikispecies',
    tagline: 'Free species directory',
    href: 'https://species.wikimedia.org/',
    icon: 'Wikispecies-logo.svg.png',
  },
  {
    name: 'Wikifunctions',
    tagline: 'Free function library',
    href: 'https://www.wikifunctions.org/',
    icon: 'Wikifunctions-logo.svg.png',
  },
  {
    name: 'MediaWiki',
    tagline: 'Free & open wiki software',
    href: 'https://www.mediawiki.org/',
    icon: 'MediaWiki-2020-icon.svg.png',
  },
  {
    name: 'Meta-Wiki',
    tagline: 'Community coordination',
    href: 'https://meta.wikimedia.org/',
    icon: 'Wikimedia_Community_Logo.svg.png',
  },
]
</script>

<template>
  <aside class="rail" aria-label="Wikipedia">
    <header class="rail__head">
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
    </header>

    <div class="rail__scroll">
      <section class="rail__section" aria-labelledby="rail-langs">
        <h2 id="rail-langs" class="rail__heading">Read Wikipedia in your language</h2>
        <ul class="rail__langs">
          <li v-for="l in TOP_LANGUAGES" :key="l.code">
            <a
              class="rail__lang"
              :href="`https://${l.code}.wikipedia.org/`"
              :lang="l.code"
              :title="`${l.english} — Wikipedia`"
            >
              <span class="rail__lang-name">{{ l.name }}</span>
              <span class="rail__lang-count" lang="en">
                {{ counts.get(l.code) ? formatCount(counts.get(l.code)!) : ' ' }}
              </span>
            </a>
          </li>
        </ul>
        <div class="rail__accordion" :class="{ 'rail__accordion--open': moreLanguages }">
          <div id="rail-more-langs" class="rail__accordion-inner" :inert="!moreLanguages">
            <ul class="rail__more-langs">
              <li v-for="l in MORE_LANGUAGES" :key="l.code">
                <a :href="`https://${l.code}.wikipedia.org/`" :lang="l.code" :title="l.english">
                  {{ l.name }}
                </a>
              </li>
              <li>
                <a :href="ALL_LANGUAGES_URL">All languages…</a>
              </li>
            </ul>
          </div>
        </div>
        <CdxButton
          class="rail__more"
          action="progressive"
          weight="quiet"
          :aria-expanded="moreLanguages"
          aria-controls="rail-more-langs"
          @click="moreLanguages = !moreLanguages"
        >
          {{ moreLanguages ? 'Fewer languages' : 'More languages' }}
          <CdxIcon :icon="moreLanguages ? cdxIconCollapse : cdxIconExpand" />
        </CdxButton>
      </section>

      <section class="rail__section" aria-labelledby="rail-donate">
        <h2 id="rail-donate" class="rail__heading">Support Wikipedia</h2>
        <p class="rail__text">
          Wikipedia is hosted by the
          <a href="https://wikimediafoundation.org/">Wikimedia Foundation</a>, a non-profit
          organization that also hosts a range of other projects. You can support our work with a
          donation.
        </p>
        <a
          class="rail__donate cdx-button cdx-button--fake-button cdx-button--fake-button--enabled cdx-button--action-progressive cdx-button--weight-primary"
          href="https://donate.wikimedia.org/"
        >
          <CdxIcon :icon="cdxIconHeart" />
          Donate now
        </a>
      </section>

      <section class="rail__section" aria-labelledby="rail-app">
        <h2 id="rail-app" class="rail__heading">Wikipedia on your phone</h2>
        <p class="rail__text">
          Download Wikipedia for
          <a href="https://play.google.com/store/apps/details?id=org.wikipedia">Android</a> or
          <a href="https://apps.apple.com/app/apple-store/id324715238">iOS</a>. Save your favorite
          articles to read offline, sync your reading lists across devices and customize your
          reading experience.
        </p>
      </section>

      <section class="rail__section" aria-labelledby="rail-projects">
        <h2 id="rail-projects" class="rail__heading">Other projects</h2>
        <ul class="rail__sisters">
          <li v-for="p in SISTERS" :key="p.name">
            <a class="rail__sister" :href="p.href">
              <img :src="asset(p.icon)" width="28" height="28" alt="" />
              <span>
                <span class="rail__sister-name">{{ p.name }}</span>
                <span class="rail__sister-tag">{{ p.tagline }}</span>
              </span>
            </a>
          </li>
        </ul>
      </section>

      <footer class="rail__foot">
        <p class="rail__foot-links">
          <a href="https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use">Terms of Use</a>
          <a href="https://foundation.wikimedia.org/wiki/Policy:Privacy_policy">Privacy Policy</a>
        </p>
        <p>
          This page is available under the
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">
            Creative Commons Attribution-ShareAlike License</a
          >.
        </p>
      </footer>
    </div>
  </aside>
</template>

<style scoped>
.rail {
  position: relative;
  z-index: 2;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  flex: 0 0 360px;
  width: 360px;
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  background-color: var(--background-color-base);
  box-shadow: var(--box-shadow-drop-medium);
  border-right: var(--border-width-base) var(--border-style-base) var(--border-color-subtle);
  color: var(--color-base);
}

.rail__head {
  padding: var(--spacing-100) var(--spacing-100) var(--spacing-75);
  border-bottom: var(--border-width-base) var(--border-style-base) var(--border-color-subtle);
}

.rail__logo {
  display: inline-flex;
  align-items: center;
  gap: var(--spacing-50);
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

/* The whole rail scrolls. */
.rail__scroll {
  flex: none;
}

.rail__section {
  padding: var(--spacing-100);
  border-bottom: var(--border-width-base) var(--border-style-base) var(--border-color-subtle);
}

.rail__donate {
  margin-top: var(--spacing-75);
}

.rail__heading {
  margin: 0 0 var(--spacing-50);
  padding: 0;
  border: 0;
  font-family: var(--font-family-sans);
  font-size: var(--font-size-medium);
  font-weight: var(--font-weight-bold);
  line-height: var(--line-height-medium);
  color: var(--color-emphasized);
}

.rail__langs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacing-50) var(--spacing-100);
  margin: 0 0 var(--spacing-50);
  padding: 0;
  list-style: none;
}

.rail__lang {
  display: flex;
  flex-direction: column;
  text-decoration: none;
}

.rail__lang-name {
  font-size: var(--font-size-medium);
  font-weight: var(--font-weight-bold);
  line-height: var(--line-height-small);
  color: var(--color-progressive);
}

.rail__lang:hover .rail__lang-name {
  text-decoration: underline;
}

.rail__lang-count {
  font-size: var(--font-size-x-small);
  line-height: var(--line-height-x-small);
  color: var(--color-subtle);
}

.rail__more {
  margin-left: calc(-1 * var(--spacing-50));
}

/* Accordion: the list's height opens smoothly (0fr → 1fr). */
.rail__accordion {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 300ms ease;
}

.rail__accordion--open {
  grid-template-rows: 1fr;
}

.rail__accordion-inner {
  min-height: 0;
  overflow: hidden;
  opacity: 0;
  transition: opacity 200ms ease;
}

.rail__accordion--open .rail__accordion-inner {
  opacity: 1;
  transition-delay: 100ms;
}

.rail__more-langs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-25) var(--spacing-75);
  margin: var(--spacing-25) 0 var(--spacing-50);
  padding: 0;
  list-style: none;
  font-size: var(--font-size-small);
}

@media (prefers-reduced-motion: reduce) {
  .rail__accordion,
  .rail__accordion-inner {
    transition: none;
  }
}

.rail__text {
  margin: 0;
  font-size: var(--font-size-small);
  line-height: var(--line-height-small);
}

.rail__sisters {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacing-75) var(--spacing-100);
  margin: 0;
  padding: 0;
  list-style: none;
}

.rail__sister {
  display: flex;
  align-items: center;
  gap: var(--spacing-50);
  text-decoration: none;
}

.rail__sister img {
  flex-shrink: 0;
  object-fit: contain;
}

.rail__sister > span {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.rail__sister-name {
  font-size: var(--font-size-small);
  font-weight: var(--font-weight-bold);
  line-height: var(--line-height-x-small);
  color: var(--color-progressive);
}

.rail__sister:hover .rail__sister-name {
  text-decoration: underline;
}

.rail__sister-tag {
  font-size: var(--font-size-x-small);
  line-height: var(--line-height-x-small);
  color: var(--color-subtle);
}

.rail__foot {
  padding: var(--spacing-100);
  font-size: var(--font-size-x-small);
  line-height: var(--line-height-x-small);
  color: var(--color-subtle);
}

.rail__foot p {
  margin: 0 0 var(--spacing-50);
}

.rail__foot-links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-75);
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
