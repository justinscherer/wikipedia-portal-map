<script setup lang="ts">
/**
 * www.wikipedia.org laid out like a map app's default view: the portal's
 * logo, search, languages and links in a rail on the left, and the rest of
 * the page a map of today's Main Page that blooms open on load (the
 * rabbit-hole Explore animation). Searching re-centres the map on that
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

import { globalTheme } from '@/theme'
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

async function onSection(id: string) {
  if (article.value) {
    await setArticle(undefined)
    await nextTick()
  }
  map.value?.goToSection(id)
}
</script>

<template>
  <div class="portal" :data-theme="globalTheme">
    <PortalRail
      :article="article"
      @search="onSearch"
      @section="onSection"
      @home="setArticle(undefined)"
    />
    <main class="portal__map">
      <CdxProgressBar v-if="loading" class="portal__progress" inline aria-label="Loading the map" />
      <PortalMap
        :key="article ?? 'main-page'"
        ref="map"
        :article="article"
        @loading="loading = $event"
      />
    </main>
  </div>
</template>

<style scoped>
.portal {
  position: fixed;
  inset: 0;
  display: flex;
  overflow: hidden;
  background-color: var(--background-color-base, #fff);
  color: var(--color-base, #202122);
  font-family: var(--font-family-sans, sans-serif);
}

.portal__map {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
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
