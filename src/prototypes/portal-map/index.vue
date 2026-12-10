<script setup lang="ts">
/**
 * www.wikipedia.org laid out like a map app's default view: the portal's
 * logo, languages and links in a rail on the left, and the rest of the page
 * a map of today's Main Page that blooms open on load (the rabbit-hole
 * Explore animation), with search floating over its top-left corner and a
 * collapsed key in its bottom-left. Searching re-centres the map on that
 * article (`?article=`), the way a map flies to a place.
 */
definePage({
  meta: {
    // title + description: left for the author (gallery falls back to the folder name).
    platform: 'web',
  },
})

import { computed, nextTick, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CdxProgressBar } from '@wikimedia/codex'

import Search from '@/components/Search.vue'
import type { SearchSubmitPayload } from '@/components/Search.vue'
import { globalTheme } from '@/theme'
import LinksList from './LinksList.vue'
import MapLegend from './MapLegend.vue'
import PortalMap from './PortalMap.vue'
import PortalRail from './PortalRail.vue'

const route = useRoute()
const router = useRouter()

const article = computed(() => {
  const a = route.query.article
  return typeof a === 'string' && a.trim() ? a.trim() : undefined
})

const map = ref<InstanceType<typeof PortalMap> | null>(null)
const loading = ref(false)
/** The "Links only" list is showing in place of the map. */
const linksOnly = ref(false)

function setArticle(title: string | undefined) {
  const query = { ...route.query }
  if (title) query.article = title
  else delete query.article
  return router.push({ query })
}

/** Search: fly to it if it's already on the map, otherwise centre the map on it. */
function onSearch(title: string) {
  if (map.value?.goTo(title)) return
  void setArticle(title)
}

function onSubmit(payload: SearchSubmitPayload) {
  if (payload.title) onSearch(payload.title)
}

async function onSection(id: string) {
  // The key flies the map, so bring the map back first.
  linksOnly.value = false
  if (article.value) {
    await setArticle(undefined)
    await nextTick()
  }
  map.value?.goToSection(id)
}
</script>

<template>
  <div class="portal" :data-theme="globalTheme">
    <PortalRail />
    <main class="portal__map">
      <CdxProgressBar v-if="loading" class="portal__progress" inline aria-label="Loading the map" />
      <PortalMap
        :key="article ?? 'main-page'"
        ref="map"
        :article="article"
        @loading="loading = $event"
      />
      <div class="portal__search">
        <Search
          class="portal__search-box"
          placeholder="Search Wikipedia"
          @select="onSearch"
          @submit="onSubmit"
        />
        <button v-if="article" type="button" class="portal__back" @click="setArticle(undefined)">
          Back to today's Main Page
        </button>
      </div>
      <!-- "Links only": the map wiped away for a plain list of its links. -->
      <Transition name="wipe">
        <LinksList v-if="linksOnly" :pairs="map?.linkPairs ?? []" />
      </Transition>
      <MapLegend :links-only="linksOnly" @section="onSection" @links="linksOnly = !linksOnly" />
    </main>
  </div>
</template>

<style scoped>
.portal {
  position: fixed;
  inset: 0;
  display: flex;
  overflow: hidden;
  background-color: var(--background-color-base);
  color: var(--color-base);
  font-family: var(--font-family-sans);
}

.portal__map {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
}

/* Search floats over the map's top-left corner, as on a map. */
.portal__search {
  position: absolute;
  top: var(--spacing-100);
  left: var(--spacing-100);
  z-index: 5;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--spacing-50);
  width: calc(100% - 2 * var(--spacing-100));
  pointer-events: none;
}

.portal__search > * {
  pointer-events: auto;
}

.portal__search-box {
  flex: 0 1 420px;
  min-width: 0;
  background-color: var(--background-color-base);
}

/* A [bracketed] link in a flat box, like the key. */
.portal__back {
  padding: var(--spacing-25) var(--spacing-50);
  border: var(--border-width-base) var(--border-style-base) var(--border-color-base);
  border-radius: 0;
  background-color: var(--background-color-base);
  font-family: var(--font-family-serif);
  font-size: var(--font-size-small);
  line-height: var(--line-height-small);
  color: var(--color-progressive);
  text-decoration: underline;
  cursor: pointer;
}

.portal__back::before {
  content: '[';
}

.portal__back::after {
  content: ']';
}

/* The list wipes across the map from the left, and back again. */
.wipe-enter-active,
.wipe-leave-active {
  transition: clip-path 500ms cubic-bezier(0.65, 0, 0.35, 1);
}

.wipe-enter-from,
.wipe-leave-to {
  clip-path: inset(0 100% 0 0);
}

.wipe-enter-to,
.wipe-leave-from {
  clip-path: inset(0 0 0 0);
}

@media (prefers-reduced-motion: reduce) {
  .wipe-enter-active,
  .wipe-leave-active {
    transition: none;
  }
}

.portal__progress {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  z-index: 4;
}

@media (max-width: 719px) {
  .portal {
    flex-direction: column;
  }
}
</style>
