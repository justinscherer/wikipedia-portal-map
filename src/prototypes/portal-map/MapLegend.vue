<script setup lang="ts">
/**
 * The map's key, floating in its bottom-left corner. Collapsed it's a small
 * button showing the section colours; open, it lists today's Main Page
 * sections, and choosing one flies the map there.
 */
import { ref } from 'vue'
import { CdxButton, CdxIcon } from '@wikimedia/codex'
import { cdxIconCollapse, cdxIconExpand } from '@wikimedia/codex-icons'

import { MAIN_PAGE_DATE, SECTIONS } from './mainPage'

const emit = defineEmits<{
  /** Fly to a Main Page section. */
  section: [id: string]
}>()

const open = ref(false)

const count = (n: number) => `${n} ${n === 1 ? 'article' : 'articles'}`
</script>

<template>
  <div class="legend" :class="{ 'legend--open': open }">
    <div v-if="open" id="map-legend" class="legend__panel">
      <div class="legend__head">
        <span class="legend__title">On the map</span>
        <span class="legend__meta">Main Page · {{ MAIN_PAGE_DATE }}</span>
      </div>
      <ul class="legend__list">
        <li v-for="s in SECTIONS" :key="s.id">
          <button
            type="button"
            class="legend__item"
            :style="{ '--key-text': s.tone.text, '--key-bg': s.tone.bg, '--key-line': s.tone.line }"
            @click="emit('section', s.id)"
          >
            <span class="legend__icon"><CdxIcon :icon="s.icon" size="small" /></span>
            <span class="legend__text">
              <span class="legend__label">{{ s.label }}</span>
              <span class="legend__hub">{{ s.hub }} · {{ count(s.links.length + 1) }}</span>
            </span>
          </button>
        </li>
      </ul>
    </div>
    <CdxButton
      class="legend__toggle"
      :aria-expanded="open"
      aria-controls="map-legend"
      @click="open = !open"
    >
      <span class="legend__swatches" aria-hidden="true">
        <span
          v-for="s in SECTIONS"
          :key="s.id"
          class="legend__swatch"
          :style="{ backgroundColor: s.tone.line }"
        />
      </span>
      {{ open ? 'Hide key' : 'Key' }}
      <CdxIcon :icon="open ? cdxIconExpand : cdxIconCollapse" size="small" />
    </CdxButton>
  </div>
</template>

<style scoped>
.legend {
  position: absolute;
  bottom: var(--spacing-150);
  left: var(--spacing-100);
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--spacing-50);
  max-width: calc(100% - 96px);
  cursor: default;
}

.legend__toggle {
  box-shadow: var(--box-shadow-drop-medium);
}

.legend__swatches {
  display: inline-flex;
  gap: 2px;
}

.legend__swatch {
  width: 8px;
  height: 8px;
  border-radius: var(--border-radius-circle);
}

.legend__panel {
  box-sizing: border-box;
  width: 320px;
  max-width: 100%;
  padding: var(--spacing-75) var(--spacing-75) var(--spacing-50);
  border: var(--border-width-base) var(--border-style-base) var(--border-color-subtle);
  border-radius: var(--border-radius-base);
  background-color: var(--background-color-base);
  box-shadow: var(--box-shadow-drop-medium);
}

.legend__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0 var(--spacing-50);
  margin-bottom: var(--spacing-25);
}

.legend__title {
  font-size: var(--font-size-medium);
  font-weight: var(--font-weight-bold);
  line-height: var(--line-height-medium);
  color: var(--color-emphasized);
}

.legend__meta {
  font-size: var(--font-size-x-small);
  color: var(--color-subtle);
}

.legend__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.legend__item {
  display: flex;
  align-items: center;
  gap: var(--spacing-75);
  width: calc(100% + 2 * var(--spacing-50));
  margin: 0 calc(-1 * var(--spacing-50));
  padding: var(--spacing-50);
  border: 0;
  border-radius: var(--border-radius-base);
  background: none;
  font: inherit;
  color: var(--color-base);
  text-align: left;
  cursor: pointer;
}

.legend__item:hover {
  background-color: var(--background-color-interactive-subtle--hover);
}

.legend__item:focus-visible {
  outline: var(--border-width-thick) var(--border-style-base)
    var(--outline-color-progressive--focus);
}

.legend__icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  box-sizing: border-box;
  border: var(--border-width-thick) var(--border-style-base) var(--key-line);
  border-radius: var(--border-radius-circle);
  background-color: var(--key-bg);
}

.legend__icon :deep(.cdx-icon) {
  color: var(--key-text);
}

.legend__text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.legend__label {
  font-size: var(--font-size-small);
  font-weight: var(--font-weight-bold);
  line-height: var(--line-height-small);
  color: var(--key-text);
}

.legend__hub {
  overflow: hidden;
  font-size: var(--font-size-x-small);
  line-height: var(--line-height-x-small);
  color: var(--color-subtle);
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
