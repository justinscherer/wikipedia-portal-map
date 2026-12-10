<script setup lang="ts">
/**
 * The left rail: what www.wikipedia.org has besides search — the vertical
 * puzzle-globe logo, then the languages, the app, the other Wikimedia
 * projects and the footer. (Search floats over the map.)
 */
import { onBeforeUnmount, reactive, ref } from 'vue'
import { CdxButton, CdxIcon } from '@wikimedia/codex'
import { cdxIconCollapse, cdxIconExpand } from '@wikimedia/codex-icons'

import { MORE_LANGUAGES, TOP_LANGUAGES, fetchArticleCount, formatCount } from './languages'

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
      <a class="rail__logo" href="https://en.wikipedia.org/wiki/Main_Page">
        <img
          class="rail__globe"
          :src="asset('Wikipedia-logo-v2@2x.png')"
          width="150"
          height="137"
          alt=""
        />
        <h1 class="rail__wordmark-wrap">
          <span
            class="rail__wordmark"
            :style="{ backgroundImage: `url(${asset('portal-sprite.svg')})` }"
          >
            Wikipedia
          </span>
          <strong class="rail__slogan">The Free Encyclopedia</strong>
        </h1>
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
  overflow-y: auto;
  overscroll-behavior: contain;
  background-color: var(--background-color-base);
  box-shadow: var(--box-shadow-drop-medium);
  border-right: var(--border-width-base) var(--border-style-base) var(--border-color-subtle);
  color: var(--color-base);
}

/* The portal's vertical logo: puzzle globe, wordmark, slogan. */
.rail__head {
  padding: var(--spacing-150) var(--spacing-100) var(--spacing-100);
  border-bottom: var(--border-width-base) var(--border-style-base) var(--border-color-subtle);
  text-align: center;
}

.rail__logo {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-50);
  color: var(--color-base);
  text-decoration: none;
}

.rail__globe {
  display: block;
  width: 150px;
  height: auto;
}

.rail__wordmark-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-25);
  margin: 0;
  padding: 0;
  border: 0;
  font-family: var(--font-family-serif);
  font-size: inherit;
  font-weight: normal;
  line-height: normal;
}

/* The portal's sprite, at its wordmark (as www.wikipedia.org draws it). */
.rail__wordmark {
  display: block;
  width: 176px;
  height: 32px;
  overflow: hidden;
  background-position: 0 -304px;
  background-repeat: no-repeat;
  color: transparent;
  text-indent: -10000px;
}

.rail__slogan {
  display: block;
  font-family: var(--font-family-serif);
  font-size: var(--font-size-large);
  font-weight: normal;
  line-height: var(--line-height-small);
  color: var(--color-base);
}

[data-theme='dark'] .rail__wordmark {
  filter: invert(1);
}

/* Logo and all: the whole rail scrolls. */
.rail__scroll {
  flex: none;
}

.rail__section {
  padding: var(--spacing-100);
  border-bottom: var(--border-width-base) var(--border-style-base) var(--border-color-subtle);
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

.rail__more-langs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-25) var(--spacing-75);
  margin: var(--spacing-75) 0 var(--spacing-50);
  padding: 0;
  list-style: none;
  font-size: var(--font-size-small);
}

.rail__toggle {
  margin-left: calc(-1 * var(--spacing-50));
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
  .rail__head {
    padding: var(--spacing-75);
  }
  .rail__globe {
    width: 64px;
  }
}
</style>
