<script setup lang="ts">
/**
 * The map side of the portal: the rabbit-hole Explore graph (rabbitholes →
 * rabbit-hole-path/explore/ExploreGraph.vue), re-rooted on today's Main Page.
 *
 * With no `article`, "Wikipedia" sits in the middle as a card, the Main
 * Page's sections ring it as cards (each led by the article it features),
 * and every other article the Main Page links to blooms around the section
 * it's in. With an `article` (a search), that article is the middle card and
 * its lead's links bloom around it, as in Explore.
 *
 * Tapping any node zooms in to its full card and blooms its links in turn.
 * "Read more" opens the article. Drag or scroll to pan; pinch, ctrl + scroll
 * or the buttons step between three zoom levels (cards → compact → dots).
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { CdxIcon } from '@wikimedia/codex'
import { cdxIconQuotes, cdxIconSearch } from '@wikimedia/codex-icons'
import type { Icon } from '@wikimedia/codex-icons'

import {
  edgeKey,
  fetchArticleIntroLinks,
  fetchNodeConnections,
  fetchPageSummary,
  norm,
  scoreNode,
  type PageSummary,
} from './exploreApi'
import {
  ZOOMS,
  ZOOM_SCALES,
  cardBox,
  layoutGraph,
  thumbBox,
  type GraphLayout,
  type Item,
  type LayoutEvent,
  type Point,
  type Rect,
  type Zoom,
} from './layout'
import { SECTIONS, WELCOME, type MainPageSection } from './mainPage'
import { rabbitHoleHref } from './rabbitHoles'
import { fetchItemIds, fetchRelations, pairKey, type Relation } from './wikidata'

const props = defineProps<{
  /** Centre the map on this article instead of the Main Page. */
  article?: string
  /**
   * "Links only": keep just the links Wikidata relates to the article they
   * bloomed from (and what joins them to the centre), each relation written
   * along its line.
   */
  relationsOnly?: boolean
}>()

const emit = defineEmits<{
  /** True while links are still blooming. */
  loading: [loading: boolean]
}>()

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* ── Graph data ─────────────────────────────────────────────── */

const sectionById = new Map<string, MainPageSection>([WELCOME, ...SECTIONS].map((s) => [s.id, s]))
const SEARCH_SECTION: MainPageSection = {
  ...WELCOME,
  id: 'search',
  label: 'Search result',
}
sectionById.set(SEARCH_SECTION.id, SEARCH_SECTION)

interface GNode {
  id: string
  title: string
  /** A card (the centre, a section's lead article, or an opened thumbnail) or a bloomed thumbnail. */
  kind: 'card' | 'thumb'
  /** Main Page section it belongs to — sets its colour. */
  section: string
  /** Section cards: the Main Page section they lead (eyebrow label). */
  eyebrow?: { label: string; icon: Icon }
  /** The card it bloomed from. */
  parent: string | null
  /** `undefined` loading, `null` unavailable. */
  summary?: PageSummary | null
  /** Thumbnails: shown (summary and image loaded), so the bloom animation can start. */
  ready: boolean
  /** Thumbnails: bloom animation done — edges to it are drawn from then. */
  bloomed: boolean
  /** When its bloom (or, for a section card, its line) is due, ms after the map opened. */
  due: number
  /** Animation delay once it's shown: what's left of `due` by then. */
  delay: number
  /** An opened thumbnail: where it was, relative to where its card is (it travels there as a dot). */
  morph?: Point
  /** An opened thumbnail still on its way to its card's spot: drawn as a dot until it stops. */
  arriving?: boolean
  /** Cards: their own links' bloom. */
  bloom: 'none' | 'loading' | 'done'
}

const nodeId = (title: string) => `n:${norm(title)}`
const centreTitle = props.article ?? WELCOME.hub
const centreId = nodeId(centreTitle)
const isMainPage = !props.article
/** On the Main Page the centre card is the portal's logo, not an article. */
const isLogo = (n: { id: string }) => isMainPage && n.id === centreId
const base = import.meta.env.BASE_URL
const asset = (file: string) => `${base}portal/${file}`

const nodes = ref<GNode[]>([])
const nodeById = computed(() => new Map(nodes.value.map((n) => [n.id, n])))
/** What's happened, in order — the layout replays it. */
const history = ref<
  (
    { type: 'bloom'; card: string; items: string[] } | { type: 'expand'; id: string; from: string }
  )[]
>([])
const connections = ref(new Set<string>())
/** The ring of section cards around the centre (Main Page only). */
const ringIds: string[] = []

const loading = computed(() =>
  nodes.value.some((n) => n.bloom === 'loading' || (n.kind === 'thumb' && !n.ready)),
)
/**
 * The map's own loading bar is for opening it only. After that a bloom
 * shouldn't interrupt: the card that's blooming pulses instead.
 */
const settled = ref(false)
let sawLoading = false
watch(
  loading,
  (value) => {
    if (value) sawLoading = true
    else if (sawLoading) settled.value = true
    emit('loading', value && !settled.value)
  },
  { immediate: true },
)

const abort = new AbortController()
const BLOOM_MAX = 16
const openedAt = performance.now()

/* Bloom timing: links appear one by one, each node gliding out along its line as the line draws. */
/** Gap between one link appearing and the next. */
const BLOOM_STAGGER = 80
/** Section cards: gap between their lines from the centre. */
const HUB_STAGGER = 140
/** An opened thumbnail's trip to its card's spot, and the view's zoom or glide with it. */
const ARRIVE_MS = 700
/** When the Main Page's first link appears. */
const BLOOM_START = 1300

/** Small seeded random numbers, so the order is scattered but the same on every load. */
function seededRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * The order links appear in: a round over the groups in a fresh random
 * order each time, taking one random link from each — so each link that
 * appears heads off in a different direction from the one before.
 */
function scatter<T>(groups: T[][], random: () => number): T[] {
  const queues = groups.map((g) => shuffle(g, random))
  const out: T[] = []
  while (queues.some((q) => q.length)) {
    for (const q of shuffle(queues, random)) {
      const next = q.pop()
      if (next !== undefined) out.push(next)
    }
  }
  return out
}

function makeNode(
  title: string,
  kind: GNode['kind'],
  section: string,
  parent: string | null,
): GNode {
  return {
    id: nodeId(title),
    title,
    kind,
    section,
    parent,
    summary: undefined,
    ready: kind === 'card',
    bloomed: kind === 'card',
    due: 0,
    delay: 0,
    bloom: 'none',
  }
}

/** Fetch a node's summary; a thumbnail is shown once it (and its image, if any) is in. */
function loadSummary(node: GNode) {
  void fetchPageSummary(node.title, abort.signal).then((s) => {
    if (abort.signal.aborted) return
    const live = nodeById.value.get(node.id)
    if (!live) return
    live.summary = s
    if (live.kind === 'thumb' && !s?.thumbnail) markReady(live)
  })
}

/** Start a thumbnail's bloom — at its place in the order, however long its image took. */
function markReady(node: GNode) {
  if (node.ready) return
  node.delay = Math.max(0, openedAt + node.due - performance.now())
  node.ready = true
}

/** The Main Page: the centre, its sections in a ring, and each section's links around it. */
function seedMainPage() {
  const taken = new Set<string>()
  const add = (n: GNode) => {
    if (taken.has(n.id)) return null
    taken.add(n.id)
    nodes.value.push(n)
    return n
  }
  const centre = add(makeNode(WELCOME.hub, 'card', WELCOME.id, null))!
  SECTIONS.forEach((s, i) => {
    const hub = add(makeNode(s.hub, 'card', s.id, centre.id))
    if (!hub) return
    hub.eyebrow = { label: s.label, icon: s.icon }
    // Section cards reach out from the centre first, one after another.
    hub.due = 200 + i * HUB_STAGGER
    hub.delay = hub.due
    ringIds.push(hub.id)
  })
  // Every section's links (and the welcome banner's), placed around their card…
  const groups: GNode[][] = []
  for (const s of [...SECTIONS, WELCOME]) {
    const hub = nodeId(s.hub)
    const group = s.links
      .map((title) => add(makeNode(title, 'thumb', s.id, hub)))
      .filter((n): n is GNode => !!n)
    groups.push(group)
    history.value.push({ type: 'bloom', card: hub, items: group.map((n) => n.id) })
  }
  // …and appearing one by one, in every direction at once.
  scatter(groups, seededRandom(20261210)).forEach((n, rank) => {
    n.due = BLOOM_START + rank * BLOOM_STAGGER
  })
  for (const n of nodes.value) loadSummary(n)
  const titles = nodes.value.map((n) => n.title)
  void fetchNodeConnections(titles, abort.signal).then((conns) => {
    if (!abort.signal.aborted) connections.value = new Set([...connections.value, ...conns])
  })
}

/** Bloom a card's links around it: its lead's links that have images, best first (Explore keeps 16). */
async function bloom(id: string) {
  const node = nodeById.value.get(id)
  if (!node || node.kind === 'thumb' || node.bloom !== 'none') return
  node.bloom = 'loading'
  const { signal } = abort
  try {
    const links = (await fetchArticleIntroLinks(node.title, signal)).slice(0, 30)
    const taken = () => new Set(nodes.value.map((n) => norm(n.title)))
    const before = taken()
    const results = await Promise.all(
      links.filter((l) => !before.has(norm(l.title))).map((l) => fetchPageSummary(l.title, signal)),
    )
    if (signal.aborted) return
    // Check again: another bloom may have added some of these meanwhile.
    const now = taken()
    const seen = new Set<string>()
    const picked = results
      .filter((s): s is PageSummary => {
        if (!s?.thumbnail || now.has(norm(s.title)) || seen.has(norm(s.title))) return false
        seen.add(norm(s.title))
        return true
      })
      .sort((a, b) => scoreNode(b) - scoreNode(a))
      .slice(0, BLOOM_MAX)
    const due = performance.now() - openedAt
    const fresh: GNode[] = picked.map((s) => ({
      ...makeNode(s.title, 'thumb', node.section, id),
      summary: s,
    }))
    // Placed best first, round the card; shown in a scattered order.
    shuffle(fresh, Math.random).forEach((n, rank) => {
      n.due = due + 150 + rank * (BLOOM_STAGGER + 40)
    })
    nodes.value.push(...fresh)
    history.value.push({ type: 'bloom', card: id, items: fresh.map((n) => n.id) })
    frameBloom(
      id,
      fresh.map((n) => n.id),
    )

    // Which of the new thumbnails link to each other and to what's already on the map.
    const titles = [...new Set([...fresh.map((n) => n.title), ...nodes.value.map((n) => n.title)])]
    const conns = await fetchNodeConnections(titles.slice(0, 150), signal)
    if (!signal.aborted) connections.value = new Set([...connections.value, ...conns])
  } finally {
    node.bloom = 'done'
  }
}

/** Open a bloomed thumbnail into a card, where it is. */
function expand(node: GNode) {
  if (node.kind !== 'thumb' || !node.parent) return
  const z = -zoom.value
  const before = layouts.value[z].points.get(node.id)
  node.kind = 'card'
  history.value.push({ type: 'expand', id: node.id, from: node.parent })
  const after = layouts.value[z].points.get(node.id)
  if (before && after) node.morph = { x: before.x - after.x, y: before.y - after.y }
  // A dot while it (and the view) moves; the card shows once it has stopped.
  node.arriving = true
  window.setTimeout(() => (node.arriving = false), reducedMotion ? 0 : ARRIVE_MS)
}

/*
 * Fetch a node's links ahead, when the pointer reaches it, so that opening
 * it blooms at once: its lead's links, their summaries and their images.
 */
const prefetched = new Set<string>()
function prefetch(node: GNode) {
  if (node.bloom !== 'none' || isLogo(node) || prefetched.has(node.id)) return
  prefetched.add(node.id)
  const { signal } = abort
  void fetchArticleIntroLinks(node.title, signal).then((links) =>
    Promise.all(
      links.slice(0, 30).map((l) =>
        fetchPageSummary(l.title, signal).then((s) => {
          if (s?.thumbnail && !signal.aborted) new Image().src = s.thumbnail
        }),
      ),
    ),
  )
}

/** An image that won't load: show the thumbnail without it. */
function onThumbError(node: GNode) {
  if (node.summary) node.summary = { ...node.summary, thumbnail: null }
  markReady(node)
}

/* ── Layout: one per zoom level, so labels never overlap at any of them ── */

const root = ref<HTMLElement | null>(null)
const vp = reactive({ w: 0, h: 0 })

let measureCtx: CanvasRenderingContext2D | null = null
const widths = new Map<string, number>()
/** Label text width, measured in the label font. */
function measure(text: string): number {
  let w = widths.get(text)
  if (w === undefined) {
    if (!measureCtx) {
      measureCtx = document.createElement('canvas').getContext('2d')
      // Same font as `.pm-root`.
      if (measureCtx) measureCtx.font = '11px sans-serif'
    }
    w = measureCtx?.measureText(text).width ?? text.length * 6
    widths.set(text, w)
  }
  return w
}

type History = typeof history.value

function layoutAt(z: Zoom, hist: History, extraTitles?: Map<string, string>): GraphLayout {
  const titleOf = (id: string) => nodeById.value.get(id)?.title ?? extraTitles?.get(id) ?? id
  const card = (id: string): Item => ({
    id,
    box: cardBox(z, titleOf(id), id === centreId, measure, !!nodeById.value.get(id)?.eyebrow),
  })
  const thumb = (id: string): Item => {
    // "Links only": a line long enough for its label to sit in the gap.
    const label = shownKeep.value ? relationText(id) : undefined
    return {
      id,
      box: thumbBox(z, titleOf(id), measure),
      room: label ? measureRelation(label) + 16 : undefined,
    }
  }
  // "Links only": lay out just what's kept, with room on each line for its label.
  const keep = shownKeep.value
  const has = (id: string) => !keep || keep.has(id)
  const evs: LayoutEvent[] = hist
    .filter((ev) => ev.type === 'bloom' || has(ev.id))
    .map((ev) =>
      ev.type === 'bloom'
        ? { type: 'bloom', card: ev.card, items: ev.items.filter(has).map(thumb) }
        : { type: 'expand', id: ev.id, from: ev.from, box: card(ev.id).box },
    )
  return layoutGraph(
    card(centreId),
    ringIds.filter(has).map(card),
    evs,
    vp.w && vp.h ? vp.w / vp.h : 1.5,
    { linkRoom: keep ? LINK_ROOM : 0 },
  )
}

const layouts = computed(() => ZOOMS.map((z) => layoutAt(z, history.value)))

/* ── View: zoom, focus, pan ─────────────────────────────────── */

/** 0, -1 or -2. */
const zoom = ref<Zoom>(0)
/** Zoom tween: positions are drawn between the `from` and `to` layouts. */
const tween = reactive<{ from: Zoom; to: Zoom; t: number }>({ from: 0, to: 0, t: 1 })
/** Screen point (in the current layout) at the centre of the view. */
const focus = reactive<Point>({ x: 0, y: 0 })
/** Animate the world's transform (a pan to a node). */
const gliding = ref(false)
/** CSS shape-morph transitions while a zoom tweens. */
const morphing = ref(false)
/** Zoom class — switched a frame after `morphing` so transitions fire. */
const zoomClass = ref('pm-zoom-0')
const zoomClassFor = (z: Zoom) => ['pm-zoom-0', 'pm-zoom-m1', 'pm-zoom-m2'][-z]

const worldStyle = computed(() => ({
  transform: `translate(${vp.w / 2 - focus.x}px, ${vp.h / 2 - focus.y}px)`,
}))

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Where a node is drawn right now. */
function pointOf(id: string): Point | undefined {
  const p = zoomPointOf(id)
  // While the graph re-lays itself out ("Links only"), glide from where it was;
  // a node that's leaving stays put as it fades.
  if (relayout.t >= 1 || !relayout.from) return p
  const from = relayout.from.get(id)
  if (!from) return p
  if (!p) return from
  const e = relayoutEase(relayout.t)
  return { x: lerp(from.x, p.x, e), y: lerp(from.y, p.y, e) }
}

/** Where a node is drawn at this point of a zoom. */
function zoomPointOf(id: string): Point | undefined {
  const b = layouts.value[-tween.to].points.get(id)
  if (!b || tween.t >= 1) return b
  const a = layouts.value[-tween.from].points.get(id)
  return a ? { x: lerp(a.x, b.x, tween.t), y: lerp(a.y, b.y, tween.t) } : b
}

/** A re-layout's glide ("Links only" on or off): drawn positions at its start, and progress. */
const relayout = reactive<{ from: Map<string, Point> | null; t: number }>({ from: null, t: 1 })
const RELAYOUT_MS = 800
const relayoutEase = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
let relayoutRaf = 0

function glideToNewLayout(from: Map<string, Point>) {
  cancelAnimationFrame(relayoutRaf)
  if (reducedMotion) return
  relayout.from = from
  relayout.t = 0
  const start = performance.now()
  const tick = (now: number) => {
    relayout.t = Math.min(1, (now - start) / RELAYOUT_MS)
    if (relayout.t < 1) relayoutRaf = requestAnimationFrame(tick)
    else relayout.from = null
  }
  relayoutRaf = requestAnimationFrame(tick)
}

let zoomRaf = 0
/** A zoom is tweening; `afterZoom` runs when it's done. */
let zooming = false
let afterZoom: (() => void) | null = null
/** Step to a zoom level; `target` is where to look in the new layout (default: keep the view). */
function setZoom(level: number, target?: Point) {
  const next = Math.max(-2, Math.min(0, level)) as Zoom
  if (next === zoom.value) {
    if (target) panTo(target)
    return
  }
  const from = zoom.value
  zoom.value = next
  cancelAnimationFrame(zoomRaf)
  gliding.value = false
  const ratio = ZOOM_SCALES[-next] / ZOOM_SCALES[-from]
  const focusFrom = { ...focus }
  const focusTo = target ?? { x: focus.x * ratio, y: focus.y * ratio }
  const duration = reducedMotion ? 0 : 620
  morphing.value = !reducedMotion
  zooming = true
  const apply = (t: number) => {
    tween.t = t
    focus.x = lerp(focusFrom.x, focusTo.x, t)
    focus.y = lerp(focusFrom.y, focusTo.y, t)
  }
  tween.from = from
  tween.to = next
  apply(0)
  requestAnimationFrame(() => {
    zoomClass.value = zoomClassFor(next)
    const finish = () => {
      apply(1)
      tween.from = next
      morphing.value = false
      zooming = false
      const then = afterZoom
      afterZoom = null
      then?.()
    }
    if (!duration) return finish()
    const start = performance.now()
    const ease = (t: number) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t)
    const tick = (now: number) => {
      const raw = Math.min((now - start) / duration, 1)
      apply(ease(raw))
      if (raw < 1) zoomRaf = requestAnimationFrame(tick)
      else finish()
    }
    zoomRaf = requestAnimationFrame(tick)
  })
}

function panTo(p: Point) {
  gliding.value = !reducedMotion
  focus.x = p.x
  focus.y = p.y
}

/** Zoom in to a node's full card, centred, and bloom its links. */
function open(node: GNode) {
  if (swallowClick()) return
  viewMoved = false
  noteFocus(node)
  expand(node)
  const target = layouts.value[0].points.get(node.id)
  if (target) setZoom(0, target)
  void bloom(node.id)
}

/**
 * The articles the reader has focused on (opened) here, in the order they
 * first did: the rabbit hole "Read more" takes with it. A search's map
 * starts with the article searched for.
 */
const focused = ref<string[]>(isMainPage ? [] : [centreTitle])

function noteFocus(node: GNode) {
  if (isLogo(node) || focused.value.includes(node.title)) return
  focused.value = [...focused.value, node.title]
}

/**
 * The rabbit holes page for `title`, its trail: what was focused, ending at
 * `title` — up to it, if it was focused itself, else with it added last.
 */
function articleHref(title: string): string {
  const at = focused.value.indexOf(title)
  const trail = at >= 0 ? focused.value.slice(0, at + 1) : [...focused.value, title]
  return rabbitHoleHref(title, trail)
}

/** The reader has panned or zoomed since opening a node: leave the view alone. */
let viewMoved = false

/**
 * Once a card's links have their places, glide so the card and its links
 * fill the frame — centred on the group, but never losing the card itself.
 */
function frameBloom(cardId: string, ids: string[]) {
  const run = () => {
    if (viewMoved || !vp.w) return
    const rects = layouts.value[-zoom.value].rects
    const card = rects.get(cardId)
    if (!card) return
    let x0 = card.x
    let y0 = card.y
    let x1 = card.x + card.w
    let y1 = card.y + card.h
    for (const id of ids) {
      const r = rects.get(id)
      if (!r) continue
      x0 = Math.min(x0, r.x)
      y0 = Math.min(y0, r.y)
      x1 = Math.max(x1, r.x + r.w)
      y1 = Math.max(y1, r.y + r.h)
    }
    // Keep clear of the floating search (top) and key / zoom (bottom).
    const PAD = 24
    const TOP = 64
    const BOTTOM = 56
    const clamp = (v: number, lo: number, hi: number) =>
      lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v))
    const cx = (x0 + x1) / 2
    const cy = (y0 + y1) / 2 + (TOP - BOTTOM) / 2
    panTo({
      x: clamp(cx, card.x + card.w + PAD - vp.w / 2, card.x - PAD + vp.w / 2),
      y: clamp(cy, card.y + card.h + BOTTOM - vp.h / 2, card.y - TOP + vp.h / 2),
    })
  }
  if (zooming) afterZoom = run
  else run()
}

/** The logo card shows the whole map; any other card opens and blooms. */
function onCardClick(node: GNode) {
  if (!isLogo(node)) return open(node)
  if (swallowClick()) return
  recentre()
}

/** "Read more": open the article. */
function onRead(node: GNode) {
  if (swallowClick()) return
  window.location.assign(articleHref(node.title))
}

/** The zoom level at which the whole map fits, and the view centred on the middle card. */
function fitLevel(): Zoom {
  const PAD = 24
  // Before a search's bloom arrives, plan for a full one so the view doesn't jump.
  const placeholders = new Map(
    Array.from({ length: BLOOM_MAX }, (_, i) => [`placeholder:${i}`, 'Placeholder article']),
  )
  const hist: History = history.value.length
    ? history.value
    : [{ type: 'bloom', card: centreId, items: [...placeholders.keys()] }]
  return (
    ZOOMS.find((z) => {
      const e = layoutAt(z, hist, placeholders).extent
      return e.x * 2 + PAD * 2 <= vp.w && e.y * 2 + PAD * 2 <= vp.h
    }) ?? -2
  )
}

/** The Main Page opens no further out than compact (dots on a phone); a search opens to fit. */
function openingLevel(): Zoom {
  if (!isMainPage) return fitLevel()
  return Math.max(fitLevel(), vp.w < 600 ? -2 : -1) as Zoom
}

function fitView() {
  if (!vp.w) return
  // The Main Page opens like a map at street-name level: the sections and
  // their articles' names, with more to pan to.
  const level = openingLevel()
  zoom.value = level
  tween.from = level
  tween.to = level
  tween.t = 1
  zoomClass.value = zoomClassFor(level)
  focus.x = 0
  focus.y = 0
}

/** Back to where the map opened. */
function recentre() {
  const level = openingLevel()
  if (level === zoom.value) panTo({ x: 0, y: 0 })
  else setZoom(level, { x: 0, y: 0 })
}

/** Fly to an article on the map and open it; false when it isn't on the map. */
function goTo(title: string): boolean {
  const node = nodeById.value.get(nodeId(title))
  if (!node) return false
  dragged = false
  open(node)
  return true
}

/** Fly to a Main Page section's card. */
function goToSection(id: string): boolean {
  const s = sectionById.get(id)
  return s ? goTo(s.hub) : false
}

defineExpose({ goTo, goToSection, recentre })

/* ── "Links only": Wikidata relations between each link and where it bloomed from ── */

/** Each link's Wikidata relations to the article it bloomed from, by node id. Missing: not known yet. */
const relationsByNode = shallowRef(new Map<string, Relation[]>())

/** Look up the relations not known yet (Wikidata items, then one query for the lot). */
async function loadRelations() {
  const byId = nodeById.value
  const pending = nodes.value.filter(
    (n) => n.parent && byId.has(n.parent) && !relationsByNode.value.has(n.id),
  )
  if (!pending.length) return
  const { signal } = abort
  const parentTitle = (n: GNode) => byId.get(n.parent!)!.title
  const ids = await fetchItemIds(
    pending.flatMap((n) => [parentTitle(n), n.title]),
    signal,
  )
  if (signal.aborted) return
  const itemPair = new Map<string, [string, string] | null>()
  for (const n of pending) {
    const a = ids.get(norm(parentTitle(n)))
    const b = ids.get(norm(n.title))
    itemPair.set(n.id, a && b && a !== b ? [a, b] : null)
  }
  const pairs = [...itemPair.values()].filter((p): p is [string, string] => !!p)
  const rels = await fetchRelations(pairs, signal)
  if (signal.aborted) return
  const next = new Map(relationsByNode.value)
  for (const n of pending) {
    const p = itemPair.get(n.id)
    if (p === null)
      next.set(n.id, []) // no Wikidata item: nothing to relate
    else if (p && rels.has(pairKey(p[0], p[1]))) next.set(n.id, rels.get(pairKey(p[0], p[1]))!)
    // else: the query failed — leave it unknown, so it isn't hidden.
  }
  relationsByNode.value = next
}

// Look them up quietly once the map has opened (so "Links only" is ready
// when pressed), and keep up as more links bloom.
watch(
  () => (settled.value || props.relationsOnly ? nodes.value.length : -1),
  (count) => {
    if (count >= 0) void loadRelations()
  },
  { immediate: true },
)

/**
 * With "Links only" on, the nodes kept: links Wikidata relates to where
 * they bloomed from (or not known yet), the reader's trail, the centre,
 * and everything joining those to the centre. `null` when it's off.
 */
const keptTarget = computed<Set<string> | null>(() => {
  if (!props.relationsOnly) return null
  const byId = nodeById.value
  const keep = new Set<string>([centreId, ...focused.value.map(nodeId)])
  for (const n of nodes.value) {
    const rels = relationsByNode.value.get(n.id)
    if (n.parent && (rels === undefined || rels.length)) keep.add(n.id)
  }
  for (const id of [...keep]) {
    for (let p = byId.get(id)?.parent; p; p = byId.get(p)?.parent) keep.add(p)
  }
  return keep
})

/** Room on a line with no label, in px, while "Links only" is on. */
const LINK_ROOM = 24

let relationCtx: CanvasRenderingContext2D | null = null
const relationWidths = new Map<string, number>()
/** A relation label's width, in its font (see `.pm-rel`). */
function measureRelation(text: string): number {
  let w = relationWidths.get(text)
  if (w === undefined) {
    relationCtx ??= document.createElement('canvas').getContext('2d')
    if (relationCtx) relationCtx.font = 'italic 12px serif'
    w = (relationCtx?.measureText(text).width ?? text.length * 6) + 6
    relationWidths.set(text, w)
  }
  return w
}

/**
 * The kept set the map is showing now (`keptTarget`, applied): switching it
 * re-lays the graph out, so the change glides — and, turning "Links only"
 * on or off, the view refits.
 */
const shownKeep = shallowRef<Set<string> | null>(null)
/** Nodes coming back as "Links only" turns off: shown faded for a frame, so they fade in. */
const fadingIn = shallowRef(new Set<string>())
/** Nodes that just came back: their lines fade in with them. */
const returning = shallowRef(new Set<string>())
/**
 * Nodes that have bloomed and been hidden: when they come back they're
 * new elements, so they skip the bloom (glide out, label fade, card fade)
 * and just fade in where they are.
 */
const settledIds = shallowRef(new Set<string>())

watch(
  () => (keptTarget.value ? [...keptTarget.value].sort().join('\n') : null),
  () => {
    const next = keptTarget.value
    const prev = shownKeep.value
    const from = new Map(placed.value.map((d) => [d.node.id, { x: d.x, y: d.y }]))
    if (prev) {
      // Hidden until now, shown from now: start them faded, so they fade in.
      const back = nodes.value
        .map((n) => n.id)
        .filter((id) => !prev.has(id) && (!next || next.has(id)))
      settledIds.value = new Set([...settledIds.value, ...back])
      fadingIn.value = new Set(back)
      returning.value = new Set(back)
      requestAnimationFrame(() => requestAnimationFrame(() => (fadingIn.value = new Set())))
      window.setTimeout(() => (returning.value = new Set()), 700)
    }
    shownKeep.value = next
    glideToNewLayout(from)
    if (!prev !== !next) {
      // Turned on: fit what's kept. Turned off: back to the opening view.
      // (Never out to bare dots: the links kept need their names.)
      if (next) {
        const level = Math.max(fitLevel(), -1) as Zoom
        const rects = [...layoutAt(level, history.value).rects.values()]
        const x0 = Math.min(...rects.map((r) => r.x))
        const x1 = Math.max(...rects.map((r) => r.x + r.w))
        const y0 = Math.min(...rects.map((r) => r.y))
        const y1 = Math.max(...rects.map((r) => r.y + r.h))
        setZoom(level, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 })
      } else recentre()
    }
  },
)

/** Hidden by "Links only". */
const gone = (id: string) => !!shownKeep.value && !shownKeep.value.has(id)

/** A link's relations as words for its line: `undefined` when there are none (or it's off). */
function relationText(id: string): string | undefined {
  if (!props.relationsOnly) return undefined
  const rels = relationsByNode.value.get(id)
  if (!rels?.length) return undefined
  return rels.map((r) => (r.reversed ? `← ${r.label}` : r.label)).join(', ')
}

/* Pointer pan (6px threshold, click after a drag is swallowed) and pinch to step zoom. */
const pointers = new Map<number, Point>()
let drag: { start: Point; focus: Point; active: boolean } | null = null
let pinchBase = 0
let dragged = false
const dragging = ref(false)

function swallowClick() {
  if (!dragged) return false
  dragged = false
  return true
}

const pinchDistance = () => {
  const [a, b] = [...pointers.values()]
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0) return
  if ((e.target as HTMLElement).closest('.pm-controls')) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  dragged = false
  if (pointers.size === 1) {
    drag = { start: { x: e.clientX, y: e.clientY }, focus: { ...focus }, active: false }
  } else if (pointers.size === 2) {
    drag = null
    pinchBase = pinchDistance()
  }
}

function onPointerMove(e: PointerEvent) {
  if (!pointers.has(e.pointerId)) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2 && pinchBase) {
    const ratio = pinchDistance() / pinchBase
    if (ratio > 1.3 || ratio < 0.77) {
      setZoom(zoom.value + (ratio > 1 ? 1 : -1))
      pinchBase = pinchDistance()
      dragged = true
    }
    return
  }
  if (!drag) return
  const dx = e.clientX - drag.start.x
  const dy = e.clientY - drag.start.y
  if (!drag.active && Math.hypot(dx, dy) < 6) return
  if (!drag.active) {
    drag.active = true
    viewMoved = true
    dragging.value = true
    gliding.value = false
    root.value?.setPointerCapture(e.pointerId)
  }
  focus.x = drag.focus.x - dx
  focus.y = drag.focus.y - dy
}

function onPointerUp(e: PointerEvent) {
  pointers.delete(e.pointerId)
  if (drag?.active) dragged = true
  if (pointers.size < 2) pinchBase = 0
  if (pointers.size === 0) {
    drag = null
    dragging.value = false
  }
}

/* Trackpad: two-finger scroll pans, pinch (ctrl + wheel) steps the zoom. */
let wheelZoom = 0
function onWheel(e: WheelEvent) {
  e.preventDefault()
  gliding.value = false
  viewMoved = true
  if (e.ctrlKey) {
    wheelZoom += e.deltaY
    if (Math.abs(wheelZoom) > 40) {
      setZoom(zoom.value + (wheelZoom < 0 ? 1 : -1))
      wheelZoom = 0
    }
    return
  }
  focus.x += e.deltaX
  focus.y += e.deltaY
}

let resizeObserver: ResizeObserver | null = null
let fitted = false
if (isMainPage) {
  seedMainPage()
} else {
  const centre = makeNode(centreTitle, 'card', SEARCH_SECTION.id, null)
  centre.eyebrow = { label: SEARCH_SECTION.label, icon: cdxIconSearch }
  nodes.value.push(centre)
  loadSummary(centre)
}

onMounted(() => {
  resizeObserver = new ResizeObserver(([entry]) => {
    vp.w = entry.contentRect.width
    vp.h = entry.contentRect.height
    if (!fitted && vp.w) {
      fitted = true
      fitView()
    }
  })
  if (root.value) resizeObserver.observe(root.value)
  if (!isMainPage) void bloom(centreId)
})

onBeforeUnmount(() => cancelAnimationFrame(relayoutRaf))
onBeforeUnmount(() => {
  abort.abort()
  resizeObserver?.disconnect()
  cancelAnimationFrame(zoomRaf)
  emit('loading', false)
})

/* ── Drawing ────────────────────────────────────────────────── */

interface Drawn {
  node: GNode
  x: number
  y: number
}
const placed = computed(() =>
  nodes.value
    .map((node) => ({ node, at: pointOf(node.id) }))
    .filter((d): d is { node: GNode; at: Point } => !!d.at)
    .map(({ node, at }) => ({ node, x: at.x, y: at.y })),
)
const placedById = computed(() => new Map(placed.value.map((d) => [d.node.id, d])))
const cards = computed<Drawn[]>(() => placed.value.filter((d) => d.node.kind !== 'thumb'))
const thumbs = computed<Drawn[]>(() => placed.value.filter((d) => d.node.kind === 'thumb'))

/**
 * One colour scheme for the whole map, the Explore bloom's: blue nodes,
 * lines and labels on grey. (`--node-*` lets one node differ, if ever.)
 */
const BLUE = 'var(--color-progressive)'
const toneVars = (_n: GNode) => ({
  '--node-color': BLUE,
  '--node-text': BLUE,
  '--node-bg': 'var(--background-color-interactive-subtle)',
})

/** Where a thumbnail glides out from: its card, relative to it. */
function bloomFrom(d: Drawn) {
  const p = d.node.parent ? placedById.value.get(d.node.parent) : undefined
  return {
    '--from-x': `${p ? p.x - d.x : 0}px`,
    '--from-y': `${p ? p.y - d.y : 0}px`,
    '--node-delay': `${d.node.delay}ms`,
    animationDelay: `${d.node.delay}ms`,
  }
}

/** A section card fades in as its line from the centre arrives (its labels once it has). */
function cardStyle(n: GNode) {
  const delay = n.eyebrow && n.parent ? `${n.delay + 450}ms` : '0ms'
  return {
    '--node-delay': delay,
    animationDelay: delay,
    // An opened thumbnail travels to its card's spot from where it was.
    ...(n.morph ? { '--from-x': `${n.morph.x}px`, '--from-y': `${n.morph.y}px` } : {}),
  }
}

/** First sentence with the article's title in bold, as Explore shows it. */
function sentenceParts(node: GNode): { text: string; bold: boolean }[] {
  const text = node.summary?.sentence
  if (!text) return []
  const name = node.summary?.title ?? node.title
  const at = text.toLowerCase().indexOf(name.toLowerCase())
  if (at < 0) return [{ text, bold: false }]
  return [
    { text: text.slice(0, at), bold: false },
    { text: text.slice(at, at + name.length), bold: true },
    { text: text.slice(at + name.length), bold: false },
  ]
}

interface Line {
  key: string
  x1: number
  y1: number
  x2: number
  y2: number
  kind: 'hub' | 'explored' | 'link' | 'faint'
  color: string
  /** Draw it out from its first end, starting after this many ms. */
  grow?: number
  /** Its two nodes. */
  a: string
  b: string
  /** "Links only": the Wikidata relation, written along it. */
  label?: string
}

/** Explore's `redrawAllLines` rules. */
const lines = computed<Line[]>(() => {
  const out: Line[] = []
  const add = (
    key: string,
    a: Drawn,
    b: Drawn,
    kind: Line['kind'],
    color: string,
    grow?: number,
    label?: string,
  ) => {
    // "Links only": no line to a node that's gone.
    if (gone(a.node.id) || gone(b.node.id)) return
    out.push({
      key,
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      kind,
      color,
      grow,
      a: a.node.id,
      b: b.node.id,
      label,
    })
  }
  const connected = (a: GNode, b: GNode) => connections.value.has(edgeKey(a.title, b.title))
  const at = placedById.value
  const cs = cards.value
  const ts = thumbs.value.filter((d) => d.node.bloomed)

  // A card → the thumbnails it bloomed, in its section's colour — drawn out
  // with its thumbnail, from the moment it's shown.
  for (const t of thumbs.value) {
    if (!t.node.ready) continue
    const p = t.node.parent ? at.get(t.node.parent) : undefined
    // Drawn out with its node's bloom; a line that comes back later just appears.
    const grow = t.node.bloomed ? undefined : t.node.delay
    if (p) add(`b-${t.node.id}`, p, t, 'link', BLUE, grow, relationText(t.node.id))
  }
  // Thumbnail ↔ thumbnail that link to each other on Wikipedia.
  for (let i = 0; i < ts.length; i++)
    for (let j = i + 1; j < ts.length; j++)
      if (connected(ts[i].node, ts[j].node))
        add(`t-${ts[i].node.id}-${ts[j].node.id}`, ts[i], ts[j], 'faint', BLUE)
  // A card ↔ another card's thumbnail it links to.
  for (const t of ts)
    for (const c of cs)
      if (c.node.id !== t.node.parent && connected(t.node, c.node))
        add(`x-${c.node.id}-${t.node.id}`, c, t, 'faint', BLUE)
  // The centre → each section's card; an opened card from the card it bloomed from.
  for (const c of cs) {
    if (!c.node.parent) continue
    const p = at.get(c.node.parent)
    if (!p) continue
    if (c.node.eyebrow)
      add(
        `h-${c.node.id}`,
        p,
        c,
        'hub',
        BLUE,
        settled.value ? undefined : c.node.delay,
        relationText(c.node.id),
      )
    // Already drawn as the thumbnail's line: it just turns dashed, no redraw.
    else add(`e-${c.node.id}`, p, c, 'explored', BLUE, undefined, relationText(c.node.id))
  }
  // Card ↔ card that link to each other.
  for (let i = 0; i < cs.length; i++)
    for (let j = i + 1; j < cs.length; j++)
      if (
        connected(cs[i].node, cs[j].node) &&
        cs[i].node.parent !== cs[j].node.id &&
        cs[j].node.parent !== cs[i].node.id
      )
        add(`c-${cs[i].node.id}-${cs[j].node.id}`, cs[i], cs[j], 'faint', BLUE)
  return out
})

/** Where a line leaves the box round its first end, as a fraction of the way along it. */
function exitAt(px: number, py: number, qx: number, qy: number, r: Rect): number {
  const dx = qx - px
  const dy = qy - py
  let t = 1
  if (dx > 0) t = Math.min(t, (r.x + r.w - px) / dx)
  else if (dx < 0) t = Math.min(t, (r.x - px) / dx)
  if (dy > 0) t = Math.min(t, (r.y + r.h - py) / dy)
  else if (dy < 0) t = Math.min(t, (r.y - py) / dy)
  return Math.max(0, t)
}

/**
 * "Links only": each relation, written along its line — centred in the gap
 * between the two nodes (not under either), and turned to read upright.
 */
const lineLabels = computed(() => {
  const layout = layouts.value[-tween.to]
  const boxAt = (id: string, x: number, y: number): Rect | undefined => {
    const r = layout.rects.get(id)
    const p = layout.points.get(id)
    return r && p ? { x: r.x - p.x + x, y: r.y - p.y + y, w: r.w, h: r.h } : undefined
  }
  const out: { key: string; x: number; y: number; angle: number; text: string }[] = []
  for (const l of lines.value) {
    if (!l.label) continue
    const ra = boxAt(l.a, l.x1, l.y1)
    const rb = boxAt(l.b, l.x2, l.y2)
    const ta = ra ? exitAt(l.x1, l.y1, l.x2, l.y2, ra) : 0
    const tb = rb ? 1 - exitAt(l.x2, l.y2, l.x1, l.y1, rb) : 1
    const t = ta < tb ? (ta + tb) / 2 : 0.5
    let angle = (Math.atan2(l.y2 - l.y1, l.x2 - l.x1) * 180) / Math.PI
    if (angle > 90) angle -= 180
    if (angle < -90) angle += 180
    out.push({
      key: l.key,
      x: l.x1 + (l.x2 - l.x1) * t,
      y: l.y1 + (l.y2 - l.y1) * t,
      angle,
      text: l.label,
    })
  }
  return out
})

const zoomLabel = computed(() => ['Cards', 'Compact', 'Dots'][-zoom.value])
</script>

<template>
  <div
    ref="root"
    class="pm-root"
    :class="{ 'pm-dragging': dragging }"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @wheel="onWheel"
  >
    <div
      class="pm-world"
      :class="[zoomClass, { 'pm-gliding': gliding, 'pm-zoom-morphing': morphing }]"
      :style="worldStyle"
      @transitionend.self="gliding = false"
    >
      <svg class="pm-edges" aria-hidden="true">
        <line
          v-for="l in lines"
          :key="l.key"
          :x1="l.x1"
          :y1="l.y1"
          :x2="l.x2"
          :y2="l.y2"
          :class="[
            'pm-edge',
            `pm-edge--${l.kind}`,
            {
              'pm-edge--grow': l.grow !== undefined,
              'pm-edge--fadein': returning.has(l.a) || returning.has(l.b),
            },
          ]"
          :style="{ stroke: l.color, animationDelay: `${l.grow ?? 0}ms` }"
          :pathLength="l.grow !== undefined ? 1 : undefined"
        />
      </svg>

      <div
        v-for="t in thumbs"
        :key="t.node.id"
        class="pm-thumb-anchor"
        :style="{ left: `${t.x}px`, top: `${t.y}px`, ...toneVars(t.node) }"
      >
        <button
          type="button"
          class="pm-node"
          :class="{
            'pm-node--ready': t.node.ready,
            'pm-node--gone': gone(t.node.id),
            'pm-node--hidden': fadingIn.has(t.node.id),
            'pm-node--still': settledIds.has(t.node.id),
            'pm-node--flying': t.node.ready && !t.node.bloomed,
            'pm-node--noimg': t.node.summary !== undefined && !t.node.summary?.thumbnail,
          }"
          :style="bloomFrom(t)"
          :aria-label="`Open ${t.node.title}`"
          :tabindex="gone(t.node.id) ? -1 : undefined"
          :aria-hidden="gone(t.node.id) || undefined"
          @click="open(t.node)"
          @pointerenter="prefetch(t.node)"
          @focus="prefetch(t.node)"
          @animationend.self="t.node.bloomed = true"
        >
          <span class="pm-node-dot" />
          <img
            v-if="t.node.summary?.thumbnail"
            :src="t.node.summary.thumbnail"
            alt=""
            draggable="false"
            @load="markReady(t.node)"
            @error="onThumbError(t.node)"
          />
          <span v-else class="pm-node-noimg" aria-hidden="true">
            {{ t.node.title }}
          </span>
          <span class="pm-caption">{{ t.node.title }}</span>
        </button>
      </div>

      <div
        v-for="card in cards"
        :key="card.node.id"
        class="pm-card-anchor"
        :style="{ left: `${card.x}px`, top: `${card.y}px`, ...toneVars(card.node) }"
      >
        <div
          class="pm-card"
          :class="{
            'pm-card--centre': card.node.id === centreId,
            'pm-card--gone': gone(card.node.id),
            'pm-card--hidden': fadingIn.has(card.node.id),
            'pm-card--still': settledIds.has(card.node.id),
            'pm-card--hub': !!card.node.eyebrow && card.node.id !== centreId,
            'pm-card--explored': !card.node.eyebrow && card.node.id !== centreId,
            'pm-card--logo': isLogo(card.node),
            'pm-card--arriving': !!card.node.arriving,
            'pm-card--landed': !!card.node.morph && !card.node.arriving,
            'pm-card--blooming': settled && card.node.bloom === 'loading',
          }"
          role="button"
          :tabindex="gone(card.node.id) ? -1 : 0"
          :aria-hidden="gone(card.node.id) || undefined"
          :aria-label="isLogo(card.node) ? 'Wikipedia — show the whole map' : card.node.title"
          :style="cardStyle(card.node)"
          @click="onCardClick(card.node)"
          @pointerenter="prefetch(card.node)"
          @focus="prefetch(card.node)"
          @keydown.enter.self="onCardClick(card.node)"
        >
          <!-- The portal's vertical logo: puzzle globe, wordmark, slogan. -->
          <div v-if="isLogo(card.node)" class="pm-card-logo">
            <img
              class="pm-card-globe"
              :src="asset('Wikipedia-logo-v2@2x.png')"
              width="150"
              height="137"
              alt=""
              draggable="false"
            />
            <span class="pm-card-logo-words">
              <span
                class="pm-card-wordmark"
                :style="{ backgroundImage: `url(${asset('portal-sprite.svg')})` }"
              >
                Wikipedia
              </span>
              <span class="pm-card-slogan">The Free Encyclopedia</span>
            </span>
          </div>
          <template v-else>
            <div v-if="card.node.eyebrow" class="pm-card-eyebrow">
              <CdxIcon :icon="card.node.eyebrow.icon" size="small" />
              <span>{{ card.node.eyebrow.label }}</span>
            </div>
            <div class="pm-card-body">
              <div v-if="card.node.summary?.thumbnail" class="pm-card-img-wrap">
                <img
                  class="pm-card-img"
                  :src="card.node.summary.thumbnail"
                  alt=""
                  draggable="false"
                />
              </div>
              <div class="pm-card-quote">
                <CdxIcon class="pm-quote-icon" :icon="cdxIconQuotes" size="small" />
                <div class="pm-card-text">
                  <template v-if="card.node.summary === undefined">Loading…</template>
                  <template v-else-if="card.node.summary === null">
                    <b>{{ card.node.title }}</b> — preview unavailable.
                  </template>
                  <template v-else>
                    <template v-for="(part, i) in sentenceParts(card.node)" :key="i">
                      <b v-if="part.bold">{{ part.text }}</b>
                      <template v-else>{{ part.text }}</template>
                    </template>
                  </template>
                </div>
              </div>
            </div>
            <div class="pm-readmore-row">
              <a
                class="pm-readmore"
                :href="articleHref(card.node.title)"
                @click.prevent.stop="onRead(card.node)"
              >
                Read more
              </a>
            </div>
          </template>
          <div class="pm-card-thumb-label">{{ card.node.title }}</div>
          <div class="pm-card-dot-label">{{ card.node.title }}</div>
        </div>
      </div>

      <!-- "Links only": each Wikidata relation along its line, over the nodes. -->
      <div
        v-for="l in lineLabels"
        :key="`label-${l.key}`"
        class="pm-rel-anchor"
        :style="{ left: `${l.x}px`, top: `${l.y}px` }"
      >
        <span class="pm-rel" :style="{ rotate: `${l.angle}deg` }">{{ l.text }}</span>
      </div>
    </div>

    <!-- Zoom: two plain links side by side in a flat box, as on an old map page. -->
    <div class="pm-controls" role="group" :aria-label="`Zoom: ${zoomLabel}`">
      <button type="button" class="pm-zoom-link" :disabled="zoom >= 0" @click="setZoom(zoom + 1)">
        Zoom in
      </button>
      <span class="pm-zoom-sep" aria-hidden="true">·</span>
      <button type="button" class="pm-zoom-link" :disabled="zoom <= -2" @click="setZoom(zoom - 1)">
        Zoom out
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Ported from the rabbit-hole Explore map's pp-* styles; colours are Codex tokens. */
.pm-root {
  /* One link's bloom: its node gliding out and its line drawing, together. */
  --bloom-duration: 1600ms;
  --bloom-ease: cubic-bezier(0.22, 1, 0.36, 1);
  /* An opened thumbnail's trip as a dot (ARRIVE_MS in the script, less a little). */
  --arrive-duration: 600ms;
  /* A section card's fade-in, and then any label's once its node has stopped. */
  --card-fade-duration: 700ms;
  --label-fade-duration: 600ms;
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background-color: var(--background-color-neutral-subtle);
  /* Label widths are measured in this font (see `measure`). */
  font-family: sans-serif;
  cursor: grab;
  user-select: none;
  touch-action: none;
}

.pm-root.pm-dragging {
  cursor: grabbing;
}

.pm-world {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  will-change: transform;
}

.pm-world.pm-gliding {
  transition: transform 0.65s cubic-bezier(0.25, 0.46, 0.45, 0.94);
}

.pm-edges {
  position: absolute;
  top: 0;
  left: 0;
  width: 1px;
  height: 1px;
  overflow: visible;
  pointer-events: none;
}

.pm-edge {
  stroke-width: 1;
  opacity: 0.55;
}

.pm-edge--hub {
  stroke-width: 2;
  opacity: 0.85;
}

.pm-edge--explored {
  stroke-width: 2;
  stroke-dasharray: 4 4;
  opacity: 0.85;
}

.pm-edge--faint {
  opacity: 0.12;
  animation: pm-line-fade 1.6s ease both;
}

/*
 * A link's line draws out from its card in step with its node gliding out
 * along it: same duration and easing (see `.pm-node--ready`), so the line's
 * end is always at the node. `pathLength="1"` makes the dash one line long.
 */
.pm-edge--grow {
  stroke-dasharray: 1 2;
  animation: pm-line-grow var(--bloom-duration) var(--bloom-ease) both;
}

@keyframes pm-line-grow {
  0% {
    stroke-dashoffset: 1;
    stroke-opacity: 0;
  }
  30% {
    stroke-opacity: 1;
  }
  100% {
    stroke-dashoffset: 0;
    stroke-opacity: 1;
  }
}

@keyframes pm-line-fade {
  from {
    stroke-opacity: 0;
  }
  to {
    stroke-opacity: 1;
  }
}

/* ── Cards: the centre, the Main Page sections, opened thumbnails ── */
.pm-card-anchor {
  position: absolute;
  width: 0;
  height: 0;
  overflow: visible;
}

.pm-card {
  position: absolute;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  width: 277px;
  padding: 12px;
  overflow: hidden;
  transform: translate(-50%, -50%);
  /* Flat and square: a plain border, no shadow. */
  border: var(--border-width-base) var(--border-style-base) var(--border-color-base);
  border-radius: 0;
  background-color: var(--background-color-base);
  cursor: pointer;
  animation: pm-fadein var(--card-fade-duration) var(--bloom-ease) both;
}

/* "Links only": nodes with no Wikidata relation fade and shrink away in place. */
/*
 * "Show all": nodes coming back fade in where they are — no bloom. They
 * start faded for a frame (`--hidden`), then the filter transition fades
 * them in; `--still` skips the bloom animations they'd otherwise replay.
 */
.pm-node--hidden,
.pm-card--hidden {
  filter: opacity(0);
}

.pm-node--still.pm-node--ready {
  animation: none;
  opacity: 1;
}

/* (Inside .pm-world, to outrank the bloom's own label rules further down.) */
.pm-world .pm-node--still .pm-caption,
.pm-world .pm-node--still .pm-node-noimg,
.pm-world .pm-card--still,
.pm-world .pm-card--still .pm-card-thumb-label,
.pm-world .pm-card--still .pm-card-dot-label {
  animation: none;
}

.pm-edge--fadein {
  animation: pm-line-fade 450ms ease both;
}

.pm-node--gone,
.pm-card--gone {
  filter: opacity(0);
  scale: 0.6;
  pointer-events: none;
}

.pm-card {
  transition:
    filter 450ms ease,
    scale 450ms ease;
}

/* A relation, written along its line in the gap between its nodes. */
.pm-rel-anchor {
  position: absolute;
  width: 0;
  height: 0;
  pointer-events: none;
}

.pm-rel {
  position: absolute;
  top: 0;
  left: 0;
  translate: -50% -50%;
  padding: 0 3px;
  background-color: var(--background-color-base);
  font-family: var(--font-family-serif);
  font-size: 12px;
  font-style: italic;
  line-height: 15px;
  color: var(--color-base);
  white-space: nowrap;
  animation: pm-rel-in 450ms ease both;
}

@keyframes pm-rel-in {
  from {
    opacity: 0;
  }
}

.pm-card:focus-visible {
  outline: 2px solid var(--color-progressive);
  outline-offset: 2px;
}

/* The logo card: the portal's vertical lockup, centred. */
.pm-card-logo {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-50);
  width: 100%;
  padding: var(--spacing-50) 0 var(--spacing-25);
}

.pm-card-globe {
  display: block;
  width: 150px;
  height: auto;
}

.pm-card-logo-words {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-25);
  max-height: 80px;
  overflow: hidden;
}

/* The portal's sprite, at its wordmark (as www.wikipedia.org draws it). */
.pm-card-wordmark {
  display: block;
  width: 176px;
  height: 32px;
  overflow: hidden;
  background-position: 0 -304px;
  background-repeat: no-repeat;
  color: transparent;
  text-indent: -10000px;
}

[data-theme='dark'] .pm-card-wordmark {
  filter: invert(1);
}

.pm-card-slogan {
  font-family: var(--font-family-serif);
  font-size: var(--font-size-large);
  line-height: var(--line-height-small);
  color: var(--color-base);
}

.pm-card--centre {
  border: var(--border-width-thick) var(--border-style-base) var(--node-color);
}

/*
 * An opened thumbnail travels to its card's spot as a dot (no flying card),
 * and its card fades in only once it — and the view — has stopped.
 */
.pm-world .pm-card.pm-card--arriving {
  width: 14px;
  height: 14px;
  padding: 0;
  overflow: visible;
  border: 0;
  border-radius: var(--border-radius-circle);
  background-color: var(--node-color);
  box-shadow: none;
  animation: pm-dot-travel var(--arrive-duration) var(--bloom-ease) both;
}

.pm-world .pm-card.pm-card--arriving > * {
  opacity: 0;
  pointer-events: none;
}

.pm-card--arriving::after {
  display: none;
}

@keyframes pm-dot-travel {
  from {
    transform: translate(-50%, -50%) translate(var(--from-x, 0), var(--from-y, 0));
  }
  to {
    transform: translate(-50%, -50%);
  }
}

.pm-card--landed {
  animation: pm-card-appear 400ms ease both;
}

@keyframes pm-card-appear {
  from {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -50%);
  }
}

/* Its links are on their way: a soft pulse on the card, not a loading bar. */
.pm-card--blooming::after {
  content: '';
  position: absolute;
  inset: 0;
  border: var(--border-width-thick) var(--border-style-base) var(--node-color);
  border-radius: inherit;
  pointer-events: none;
  animation: pm-pulse 1.2s ease-in-out infinite;
}

@keyframes pm-pulse {
  0%,
  100% {
    opacity: 0.15;
  }
  50% {
    opacity: 0.8;
  }
}

@keyframes pm-fadein {
  from {
    opacity: 0;
    transform: translate(-50%, -48%);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -50%);
  }
}

.pm-card-eyebrow {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  max-height: 24px;
  margin-bottom: 8px;
  overflow: hidden;
  font-family: var(--font-family-sans);
  font-size: 12px;
  font-weight: 700;
  line-height: 16px;
  color: var(--color-subtle);
  white-space: nowrap;
}

.pm-card-eyebrow :deep(.cdx-icon) {
  color: var(--color-subtle);
}

.pm-card-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.pm-card-img-wrap {
  flex-shrink: 0;
  width: 100%;
  height: 138px;
  overflow: hidden;
  border-radius: 0;
  background-color: var(--background-color-interactive);
}

.pm-card-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pm-card-quote {
  box-sizing: border-box;
  width: 100%;
  max-height: 220px;
  padding: 0 8px 4px;
  overflow: hidden;
}

.pm-quote-icon {
  display: block;
  margin-bottom: 3px;
  color: var(--color-subtle);
}

.pm-card-text {
  font-family: var(--font-family-serif);
  display: -webkit-box;
  overflow: hidden;
  font-size: 14px;
  line-height: 22px;
  color: var(--color-base);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
}

.pm-readmore-row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  max-height: 42px;
  padding-top: 6px;
  overflow: hidden;
}

.pm-readmore {
  font-size: 14px;
  line-height: 20px;
  color: var(--color-progressive);
  text-decoration: none;
  white-space: nowrap;
}

.pm-readmore:hover {
  text-decoration: underline;
}

/* ── Thumbnails: the bloom ── */
.pm-thumb-anchor {
  position: absolute;
  width: 0;
  height: 0;
  overflow: visible;
}

/* Centred on its point; `translate` leaves `transform` free for the bloom. */
.pm-node {
  position: absolute;
  top: 0;
  left: 0;
  box-sizing: border-box;
  display: block;
  width: 100px;
  padding: 0;
  translate: -50% -50%;
  overflow: hidden;
  border: 1px solid var(--border-color-subtle);
  border-radius: 0;
  background-color: var(--background-color-base);
  font: inherit;
  text-align: left;
  cursor: pointer;
  opacity: 0;
  will-change: transform, opacity;
}

/*
 * Glides out from its card (--from-x/y) as it fades in; see `.pm-edge--grow`.
 * While it moves it's a dot (`.pm-node--flying`); its image tile fades in
 * once it has stopped.
 */
.pm-node {
  transition:
    border-color 400ms ease,
    background-color 400ms ease,
    filter 450ms ease,
    scale 450ms ease;
}

.pm-node img,
.pm-node-noimg {
  transition: opacity 400ms ease;
}

.pm-node--ready {
  animation: pm-bloom var(--bloom-duration) var(--bloom-ease) both;
}

.pm-node:focus-visible {
  outline: 2px solid var(--color-progressive);
}

.pm-node img {
  display: block;
  width: 100%;
  height: 100px;
  max-height: 100px;
  overflow: hidden;
  object-fit: cover;
  pointer-events: none;
}

/* No image: the title set large on a tint of the section's colour. */
.pm-node-noimg {
  box-sizing: border-box;
  display: -webkit-box;
  width: 100%;
  height: 100px;
  max-height: 100px;
  padding: 10px 8px;
  overflow: hidden;
  background-color: var(--node-bg);
  font-family: var(--font-family-serif);
  font-size: 15px;
  line-height: 20px;
  color: var(--color-base);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  pointer-events: none;
}

.pm-node--noimg .pm-caption {
  visibility: hidden;
}

.pm-caption {
  display: -webkit-box;
  padding: 3px 4px;
  overflow: hidden;
  font-size: 11px;
  line-height: 14px;
  color: var(--color-base);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

@keyframes pm-bloom {
  0% {
    opacity: 0;
    transform: translate(var(--from-x, 0), var(--from-y, 0)) scale(0.3);
  }
  45% {
    opacity: 1;
  }
  100% {
    opacity: 1;
    transform: none;
  }
}

/*
 * Labels fade in only once their node has stopped: a link's caption after
 * its bloom, a section card's titles after the card has faded in. Fading
 * `filter: opacity()` leaves each zoom level's own `opacity` rules alone.
 */
.pm-node--ready .pm-caption {
  animation: pm-label-in var(--label-fade-duration) ease
    calc(var(--node-delay) + var(--bloom-duration)) both;
}

.pm-node--ready .pm-node-noimg {
  animation: pm-text-in var(--label-fade-duration) ease
    calc(var(--node-delay) + var(--bloom-duration)) both;
}

.pm-card--hub .pm-card-thumb-label,
.pm-card--hub .pm-card-dot-label {
  animation: pm-label-in var(--label-fade-duration) ease
    calc(var(--node-delay) + var(--card-fade-duration)) both;
}

@keyframes pm-label-in {
  from {
    filter: opacity(0);
  }
  to {
    filter: opacity(1);
  }
}

/* A tile without an image: its title is its label; the tile itself blooms. */
@keyframes pm-text-in {
  from {
    color: transparent;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pm-node--ready .pm-caption,
  .pm-node--ready .pm-node-noimg,
  .pm-card--hub .pm-card-thumb-label,
  .pm-card--hub .pm-card-dot-label,
  .pm-node--ready,
  .pm-edge--grow,
  .pm-edge--faint {
    animation-duration: 1ms;
    animation-delay: 0ms !important;
  }
  .pm-card,
  .pm-card--blooming::after {
    animation: none;
  }
  .pm-node,
  .pm-node img,
  .pm-node-noimg {
    transition: none;
  }
}

/* ── Map controls (bottom right, as on a map) ── */
.pm-controls {
  position: absolute;
  right: var(--spacing-100);
  bottom: var(--spacing-150);
  z-index: 3;
  display: flex;
  align-items: baseline;
  gap: var(--spacing-25);
  padding: var(--spacing-25) var(--spacing-50);
  border: var(--border-width-base) var(--border-style-base) var(--border-color-base);
  border-radius: 0;
  background-color: var(--background-color-base);
  font-family: var(--font-family-serif);
  font-size: var(--font-size-small);
  line-height: var(--line-height-small);
  cursor: default;
}

.pm-zoom-link {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: var(--color-progressive);
  text-decoration: underline;
  cursor: pointer;
}

.pm-zoom-sep {
  color: var(--color-base);
}

.pm-zoom-link:disabled {
  color: var(--color-disabled);
  text-decoration: none;
  cursor: default;
}

.pm-zoom-link:focus-visible {
  outline: var(--border-width-thick) var(--border-style-base)
    var(--outline-color-progressive--focus);
}

/* ── Zoom level looks ── */
.pm-node-dot {
  display: block;
  flex-shrink: 0;
  width: 0;
  height: 0;
  border-radius: 50%;
  background-color: var(--node-color);
  opacity: 0;
}

.pm-card-thumb-label {
  width: 100%;
  max-height: 0;
  padding: 4px 6px 0;
  overflow: hidden;
  box-sizing: border-box;
  font-size: 11px;
  line-height: 14px;
  color: var(--color-base);
  white-space: nowrap;
  text-overflow: ellipsis;
  opacity: 0;
}

/*
 * Dot labels sit centred under their dot, at most two lines — layout.ts
 * reserves exactly this box (LABEL_MAX_W, 14px lines, 2px × 4px padding).
 */
.pm-card-dot-label {
  position: absolute;
  top: calc(100% + 4px);
  left: 50%;
  display: -webkit-box;
  box-sizing: border-box;
  width: max-content;
  max-width: 110px;
  padding: 2px 4px;
  overflow: hidden;
  border-radius: 0;
  background-color: var(--background-color-base);
  font-size: 11px;
  font-weight: 700;
  line-height: 14px;
  color: var(--node-text);
  text-align: center;
  transform: translateX(-50%);
  opacity: 0;
  pointer-events: none;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.pm-card--centre > .pm-card-dot-label {
  top: calc(100% + 9px);
}

/* Zoom −1: card → compact card (eyebrow kept as a coloured bar); thumbnail → labelled dot. */
.pm-zoom-m1 .pm-card {
  width: 130px;
  padding: 4px;
}
.pm-zoom-m1 .pm-card-logo-words,
.pm-zoom-m1 .pm-card-eyebrow,
.pm-zoom-m1 .pm-card-quote,
.pm-zoom-m1 .pm-readmore-row {
  max-height: 0;
  margin: 0;
  padding: 0;
  opacity: 0;
  pointer-events: none;
}
.pm-zoom-m1 .pm-card-logo {
  padding: var(--spacing-25) 0 0;
}
.pm-zoom-m1 .pm-card-globe {
  width: 88px;
}
.pm-zoom-m1 .pm-card-img-wrap {
  height: 88px;
}
.pm-zoom-m1 .pm-card-thumb-label {
  max-height: 30px;
  opacity: 1;
}
.pm-zoom-m1 .pm-node,
.pm-zoom-m2 .pm-node,
.pm-world .pm-node--flying {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: max-content;
  height: auto;
  overflow: visible;
  border-color: transparent;
  background: transparent;
  /* The dot is the point. */
  translate: -50% -6px;
}
.pm-zoom-m1 .pm-node img,
.pm-zoom-m2 .pm-node img,
.pm-world .pm-node--flying img,
.pm-zoom-m1 .pm-node-noimg,
.pm-zoom-m2 .pm-node-noimg,
.pm-world .pm-node--flying .pm-node-noimg {
  width: 0;
  height: 0;
  max-height: 0;
  padding: 0;
  overflow: hidden;
  opacity: 0;
}
.pm-zoom-m1 .pm-node-dot,
.pm-zoom-m2 .pm-node-dot,
.pm-world .pm-node--flying .pm-node-dot {
  width: 12px;
  height: 12px;
  opacity: 1;
}
.pm-zoom-m1 .pm-caption {
  box-sizing: border-box;
  max-width: 110px;
  padding: 2px 4px;
  border-radius: 0;
  background-color: var(--background-color-base);
  color: var(--node-text);
  text-align: center;
  visibility: visible;
}

/* Zoom −2: card → dot with a label; thumbnail → bare dot. */
.pm-zoom-m2 .pm-card {
  width: 14px;
  height: 14px;
  padding: 0;
  overflow: visible;
  border: 0;
  border-radius: 50%;
  background-color: var(--node-color);
  box-shadow: none;
}
.pm-zoom-m2 .pm-card--centre {
  box-shadow:
    0 0 0 3px var(--background-color-base),
    0 0 0 5px var(--node-color);
}
/* Opened from a thumbnail: a hollow dot. */
.pm-zoom-m2 .pm-card--explored {
  background-color: var(--background-color-base);
  box-shadow: inset 0 0 0 3px var(--node-color);
}
.pm-zoom-m2 .pm-card > * {
  opacity: 0;
  pointer-events: none;
}
.pm-zoom-m2 .pm-card > .pm-card-dot-label {
  opacity: 1;
}
.pm-zoom-m2 .pm-caption {
  display: none;
}

/* Shape-morph transitions while a zoom tweens. */
.pm-zoom-morphing .pm-card {
  transition:
    width 0.5s cubic-bezier(0.4, 0, 0.2, 1),
    border-radius 0.45s ease,
    background-color 0.4s ease,
    box-shadow 0.4s ease,
    padding 0.4s ease;
}
.pm-zoom-morphing .pm-card-globe {
  transition: width 0.5s cubic-bezier(0.4, 0, 0.2, 1);
}
.pm-zoom-morphing .pm-card-img-wrap {
  transition: height 0.5s cubic-bezier(0.4, 0, 0.2, 1);
}
.pm-zoom-morphing .pm-card-eyebrow,
.pm-zoom-morphing .pm-card-quote,
.pm-zoom-morphing .pm-readmore-row {
  transition:
    max-height 0.4s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.3s ease;
}
.pm-zoom-morphing .pm-card-thumb-label {
  transition:
    opacity 0.35s ease,
    max-height 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}
.pm-zoom-morphing .pm-card-dot-label {
  transition: opacity 0.35s ease 0.35s;
}
.pm-zoom-morphing .pm-node-dot {
  transition:
    width 0.45s cubic-bezier(0.34, 1.1, 0.64, 1),
    height 0.45s cubic-bezier(0.34, 1.1, 0.64, 1),
    opacity 0.3s ease;
}
.pm-zoom-morphing .pm-caption,
.pm-zoom-morphing .pm-node img {
  transition: opacity 0.3s ease;
}
.pm-zoom-morphing .pm-node {
  transition: translate 0.4s ease;
}
</style>
