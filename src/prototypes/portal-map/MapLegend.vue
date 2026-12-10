<script setup lang="ts">
/**
 * The map's key, floating in its bottom-left corner: a plain Key link
 * (and beside it "Links only", which keeps just the links Wikidata relates)
 * that opens a flat box listing today's Main Page sections as links;
 * choosing one flies the map there.
 */
import { ref } from 'vue'

import { MAIN_PAGE_DATE, SECTIONS } from './mainPage'

const props = defineProps<{
  /** "Links only" is on: the map shows just the links Wikidata relates. */
  linksOnly?: boolean
}>()

const emit = defineEmits<{
  /** Fly to a Main Page section. */
  section: [id: string]
  /** Turn "Links only" on or off. */
  links: []
}>()

const open = ref(false)

const count = (n: number) => `${n} ${n === 1 ? 'article' : 'articles'}`
</script>

<template>
  <div class="legend">
    <div v-if="open" id="map-legend" class="legend__panel">
      <p class="legend__head">On the map: Main Page, {{ MAIN_PAGE_DATE }}</p>
      <ul class="legend__list">
        <li v-for="s in SECTIONS" :key="s.id">
          <button type="button" class="legend__link" @click="emit('section', s.id)">
            {{ s.label }}
          </button>
          — {{ s.hub }}, {{ count(s.links.length + 1) }}
        </li>
      </ul>
    </div>
    <div class="legend__buttons">
      <button
        type="button"
        class="legend__toggle"
        :aria-expanded="open"
        aria-controls="map-legend"
        @click="open = !open"
      >
        {{ open ? 'Hide key' : 'Key' }}
      </button>
      <button
        type="button"
        class="legend__toggle"
        :aria-pressed="!!props.linksOnly"
        @click="emit('links')"
      >
        {{ props.linksOnly ? 'Show all' : 'Links only' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Web 1.0: flat boxes, square corners, serif text, underlined links. */
.legend {
  position: absolute;
  bottom: var(--spacing-150);
  left: var(--spacing-100);
  z-index: 6;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--spacing-50);
  max-width: calc(100% - 96px);
  font-family: var(--font-family-serif);
  font-size: var(--font-size-small);
  line-height: var(--line-height-small);
  color: var(--color-base);
  cursor: default;
}

.legend__buttons {
  display: flex;
  gap: var(--spacing-50);
}

.legend__panel,
.legend__toggle {
  border: var(--border-width-base) var(--border-style-base) var(--border-color-base);
  border-radius: 0;
  background-color: var(--background-color-base);
}

.legend__panel {
  box-sizing: border-box;
  width: 340px;
  max-width: 100%;
  padding: var(--spacing-75);
}

.legend__head {
  margin: 0 0 var(--spacing-50);
  color: var(--color-subtle);
}

.legend__list {
  margin: 0;
  padding: 0 0 0 var(--spacing-125);
}

.legend__list li {
  margin: 0 0 var(--spacing-25);
}

/* Links that act here: buttons that look like links. */
.legend__link,
.legend__toggle {
  padding: 0;
  font: inherit;
  color: var(--color-progressive);
  text-decoration: underline;
  cursor: pointer;
}

.legend__link {
  border: 0;
  background: none;
}

.legend__toggle {
  padding: var(--spacing-25) var(--spacing-50);
}

.legend__link:focus-visible,
.legend__toggle:focus-visible {
  outline: var(--border-width-thick) var(--border-style-base)
    var(--outline-color-progressive--focus);
}
</style>
