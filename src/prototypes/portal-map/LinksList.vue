<script setup lang="ts">
/**
 * "Links only": the map as a plain list. One link per line — the page it
 * came from, five bullets, how Wikidata relates the two (if it does), five
 * more bullets, the page it leads to — in as many columns as fit.
 *
 * A link opens that article in the rabbit holes prototype with the pair as
 * its trail (the first page alone, for the first link).
 */
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'

import { norm } from './exploreApi'
import { rabbitHoleHref } from './rabbitHoles'
import { fetchItemIds, fetchRelations, pairKey, type LinkPair, type Relation } from './wikidata'

const props = defineProps<{
  pairs: LinkPair[]
}>()

/** Wikidata item per normalised title (`null`: none). */
const items = shallowRef(new Map<string, string | null>())
/** Relations per item pair; missing while they load. */
const relations = shallowRef(new Map<string, Relation[]>())
const loading = ref(false)

let abort: AbortController | null = null

async function load(pairs: LinkPair[]) {
  abort?.abort()
  abort = new AbortController()
  const { signal } = abort
  loading.value = true
  try {
    const titles = pairs.flatMap((p) => [p.from, p.to])
    const ids = await fetchItemIds(titles, signal)
    if (signal.aborted) return
    items.value = ids
    const itemPairs: [string, string][] = []
    for (const p of pairs) {
      const a = ids.get(norm(p.from))
      const b = ids.get(norm(p.to))
      if (a && b && a !== b) itemPairs.push([a, b])
    }
    const rels = await fetchRelations(itemPairs, signal)
    if (!signal.aborted) relations.value = rels
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

// Fetch again only when the set of links changes, not on every re-render.
watch(
  () => props.pairs.map((p) => `${p.from}→${p.to}`).join('\n'),
  () => void load(props.pairs),
  { immediate: true },
)
onBeforeUnmount(() => abort?.abort())

/** What goes between the bullets: the relation(s), `…` while loading, nothing if none. */
function relationText(p: LinkPair): string {
  const a = items.value.get(norm(p.from))
  const b = items.value.get(norm(p.to))
  if (!a || !b) return items.value.has(norm(p.from)) && items.value.has(norm(p.to)) ? '' : '…'
  const rels = relations.value.get(pairKey(a, b))
  if (!rels) return '…'
  return rels.map((r) => (r.reversed ? `← ${r.label}` : r.label)).join(', ')
}

const found = () => props.pairs.filter((p) => relationText(p) && relationText(p) !== '…').length
</script>

<template>
  <section class="links" aria-label="Links only">
    <p class="links__head">
      {{ props.pairs.length }} links on the map, each from the page it was linked from. Between
      them, how Wikidata relates the two, where it does<template v-if="!loading">
        ({{ found() }} of {{ props.pairs.length }})</template
      >; <span class="links__key">←</span> marks the second page's statement about the first.
    </p>
    <ol class="links__list">
      <li v-for="p in props.pairs" :key="`${p.from}→${p.to}`" class="links__line">
        <a :href="rabbitHoleHref(p.from, [p.from])">{{ p.from }}</a>
        <span class="links__dots" aria-hidden="true"> ••••• </span>
        <span v-if="relationText(p)" class="links__rel">{{ relationText(p) }}</span>
        <span class="links__dots" aria-hidden="true"> ••••• </span>
        <a :href="rabbitHoleHref(p.to, [p.from, p.to])">{{ p.to }}</a>
      </li>
    </ol>
  </section>
</template>

<style scoped>
/* Web 1.0: one plain list, as many columns as the width holds. */
.links {
  position: absolute;
  inset: 0;
  z-index: 4;
  box-sizing: border-box;
  overflow-y: auto;
  /* Clear of the floating search (top) and the key (bottom). */
  padding: 72px var(--spacing-150) 72px;
  background-color: var(--background-color-base);
  font-family: var(--font-family-serif);
  font-size: var(--font-size-small);
  line-height: var(--line-height-small);
  color: var(--color-base);
}

.links__head {
  max-width: 60em;
  margin: 0 0 var(--spacing-100);
  color: var(--color-subtle);
}

.links__key {
  color: var(--color-base);
}

.links__list {
  margin: 0;
  padding: 0;
  list-style: none;
  column-width: 30em;
  column-gap: var(--spacing-200);
  column-rule: var(--border-width-base) var(--border-style-base) var(--border-color-subtle);
}

/* One link per line; a long one wraps with its later lines indented. */
.links__line {
  padding-left: 1.5em;
  text-indent: -1.5em;
  margin-bottom: var(--spacing-25);
  break-inside: avoid;
}

.links a {
  color: var(--color-progressive);
  text-decoration: underline;
}

.links a:visited {
  color: var(--color-visited);
}

.links__dots {
  color: var(--color-subtle);
  white-space: pre;
}

.links__rel {
  font-style: italic;
}
</style>
