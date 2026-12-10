<script setup lang="ts">
/**
 * The left rail: what www.wikipedia.org has — the logo, search, languages,
 * the other Wikimedia projects, the apps and the footer — plus a key to
 * today's Main Page sections on the map.
 */
import { onBeforeUnmount, reactive, ref } from 'vue'
import { CdxButton, CdxIcon } from '@wikimedia/codex'
import { cdxIconArrowPrevious, cdxIconCollapse, cdxIconExpand } from '@wikimedia/codex-icons'

import Search from '@/components/Search.vue'
import type { SearchSubmitPayload } from '@/components/Search.vue'
import { MORE_LANGUAGES, TOP_LANGUAGES, fetchArticleCount, formatCount } from './languages'
import { MAIN_PAGE_DATE, SECTIONS } from './mainPage'

const props = defineProps<{
  /** The article the map is centred on after a search, if any. */
  article?: string
}>()

const emit = defineEmits<{
  /** Centre the map on an article. */
  search: [title: string]
  /** Fly to a Main Page section. */
  section: [id: string]
  /** Back to today's Main Page. */
  home: []
}>()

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

const moreLanguages = ref(false)

function onSubmit(payload: SearchSubmitPayload) {
  if (payload.title) emit('search', payload.title)
}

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
      <Search
        class="rail__search"
        placeholder="Search Wikipedia"
        use-button
        @select="emit('search', $event)"
        @submit="onSubmit"
      />
    </header>

    <div class="rail__scroll">
      <section class="rail__section" aria-labelledby="rail-today">
        <div class="rail__section-head">
          <h2 id="rail-today" class="rail__heading">On the map</h2>
          <span class="rail__meta">Main Page · {{ MAIN_PAGE_DATE }}</span>
        </div>
        <CdxButton
          v-if="props.article"
          class="rail__back"
          weight="quiet"
          action="progressive"
          @click="emit('home')"
        >
          <CdxIcon :icon="cdxIconArrowPrevious" />
          Back to today's Main Page
        </CdxButton>
        <ul class="rail__key">
          <li v-for="s in SECTIONS" :key="s.id">
            <button
              type="button"
              class="rail__key-item"
              :style="{ '--key-color': s.color }"
              @click="emit('section', s.id)"
            >
              <span class="rail__key-icon"><CdxIcon :icon="s.icon" size="small" /></span>
              <span class="rail__key-text">
                <span class="rail__key-label">{{ s.label }}</span>
                <span class="rail__key-hub">{{ s.hub }} · {{ s.links.length + 1 }} articles</span>
              </span>
            </button>
          </li>
        </ul>
      </section>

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
        <ul v-if="moreLanguages" class="rail__more-langs">
          <li v-for="l in MORE_LANGUAGES" :key="l.code">
            <a :href="`https://${l.code}.wikipedia.org/`" :lang="l.code" :title="l.english">
              {{ l.name }}
            </a>
          </li>
          <li>
            <a href="https://meta.wikimedia.org/wiki/List_of_Wikipedias">All languages…</a>
          </li>
        </ul>
        <CdxButton class="rail__toggle" weight="quiet" @click="moreLanguages = !moreLanguages">
          <CdxIcon :icon="moreLanguages ? cdxIconCollapse : cdxIconExpand" />
          {{ moreLanguages ? 'Fewer languages' : 'More languages' }}
        </CdxButton>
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
        <p>
          Wikipedia is hosted by the
          <a href="https://wikimediafoundation.org/">Wikimedia Foundation</a>, a non-profit
          organization that also hosts a range of other projects.
        </p>
        <p class="rail__foot-links">
          <a href="https://donate.wikimedia.org/">Donate</a>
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
  background-color: var(--background-color-base, #fff);
  box-shadow:
    0 0 0 1px var(--border-color-subtle, #c8ccd1),
    2px 0 12px rgba(0, 0, 0, 0.08);
  color: var(--color-base, #202122);
}

.rail__head {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-100, 16px);
  padding: var(--spacing-100, 16px) var(--spacing-100, 16px) var(--spacing-75, 12px);
  border-bottom: 1px solid var(--border-color-subtle, #c8ccd1);
}

.rail__logo {
  display: flex;
  align-items: center;
  gap: var(--spacing-50, 8px);
  align-self: flex-start;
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

.rail__search {
  width: 100%;
}

.rail__scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.rail__section {
  padding: var(--spacing-100, 16px);
  border-bottom: 1px solid var(--border-color-subtle, #c8ccd1);
}

.rail__section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0 var(--spacing-50, 8px);
}

.rail__heading {
  margin: 0 0 var(--spacing-50, 8px);
  padding: 0;
  border: 0;
  font-family: var(--font-family-sans, sans-serif);
  font-size: var(--font-size-medium, 16px);
  font-weight: var(--font-weight-bold, 700);
  line-height: var(--line-height-medium, 1.625);
  color: var(--color-emphasized, #101418);
}

.rail__meta {
  font-size: var(--font-size-small, 14px);
  color: var(--color-subtle, #54595d);
}

.rail__back {
  margin: 0 0 var(--spacing-50, 8px) calc(-1 * var(--spacing-50, 8px));
}

.rail__key {
  margin: 0;
  padding: 0;
  list-style: none;
}

.rail__key-item {
  display: flex;
  align-items: center;
  gap: var(--spacing-75, 12px);
  width: calc(100% + 2 * var(--spacing-50, 8px));
  margin: 0 calc(-1 * var(--spacing-50, 8px));
  padding: var(--spacing-50, 8px);
  border: 0;
  border-radius: var(--border-radius-base, 2px);
  background: none;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.rail__key-item:hover {
  background-color: var(--background-color-interactive-subtle--hover, #eaecf0);
}

.rail__key-item:focus-visible {
  outline: 2px solid var(--outline-color-progressive--focus, #36c);
}

.rail__key-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background-color: var(--key-color);
}

.rail__key-icon :deep(.cdx-icon) {
  color: var(--color-inverted-fixed, #fff);
}

.rail__key-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.rail__key-label {
  font-size: var(--font-size-medium, 16px);
  line-height: var(--line-height-small, 1.375);
}

.rail__key-hub {
  overflow: hidden;
  font-size: var(--font-size-small, 14px);
  line-height: var(--line-height-small, 1.375);
  color: var(--color-subtle, #54595d);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.rail__langs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacing-50, 8px) var(--spacing-100, 16px);
  margin: 0 0 var(--spacing-50, 8px);
  padding: 0;
  list-style: none;
}

.rail__lang {
  display: flex;
  flex-direction: column;
  text-decoration: none;
}

.rail__lang-name {
  font-size: var(--font-size-medium, 16px);
  font-weight: var(--font-weight-bold, 700);
  line-height: var(--line-height-small, 1.375);
  color: var(--color-progressive, #36c);
}

.rail__lang:hover .rail__lang-name {
  text-decoration: underline;
}

.rail__lang-count {
  font-size: var(--font-size-x-small, 12px);
  line-height: var(--line-height-x-small, 1.25);
  color: var(--color-subtle, #54595d);
}

.rail__more-langs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-25, 4px) var(--spacing-75, 12px);
  margin: var(--spacing-75, 12px) 0 var(--spacing-50, 8px);
  padding: 0;
  list-style: none;
  font-size: var(--font-size-small, 14px);
}

.rail__toggle {
  margin-left: calc(-1 * var(--spacing-50, 8px));
}

.rail__text {
  margin: 0;
  font-size: var(--font-size-small, 14px);
  line-height: var(--line-height-small, 1.375);
}

.rail__sisters {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacing-75, 12px) var(--spacing-100, 16px);
  margin: 0;
  padding: 0;
  list-style: none;
}

.rail__sister {
  display: flex;
  align-items: center;
  gap: var(--spacing-50, 8px);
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
  font-size: var(--font-size-small, 14px);
  font-weight: var(--font-weight-bold, 700);
  line-height: var(--line-height-x-small, 1.25);
  color: var(--color-progressive, #36c);
}

.rail__sister:hover .rail__sister-name {
  text-decoration: underline;
}

.rail__sister-tag {
  font-size: var(--font-size-x-small, 12px);
  line-height: var(--line-height-x-small, 1.25);
  color: var(--color-subtle, #54595d);
}

.rail__foot {
  padding: var(--spacing-100, 16px);
  font-size: var(--font-size-x-small, 12px);
  line-height: var(--line-height-x-small, 1.25);
  color: var(--color-subtle, #54595d);
}

.rail__foot p {
  margin: 0 0 var(--spacing-50, 8px);
}

.rail__foot-links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-75, 12px);
}

/* Narrow screens: the rail becomes a top sheet over a shorter map. */
@media (max-width: 719px) {
  .rail {
    flex: 0 0 auto;
    width: 100%;
    height: auto;
    max-height: 45vh;
  }
}
</style>
