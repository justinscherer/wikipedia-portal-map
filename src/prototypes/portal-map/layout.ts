/**
 * Placement for the portal map (from the rabbit-hole Explore map). The centre
 * card sits in the middle; the Main Page's section cards ring it, each
 * section's links bloom around its card, and anything opened later blooms
 * around where it was opened. Positions are worked out separately for each zoom level, in
 * screen px, from the real size of what's drawn at that level — the card, the
 * compact card, or the dot and its label — so nothing overlaps at any level,
 * labels included. Rings are ellipses shaped like the frame (wide on desktop,
 * tall on a phone).
 */

export type Zoom = 0 | -1 | -2
export const ZOOMS: Zoom[] = [0, -1, -2]

/** Roughly how much each zoom level shrinks the map (for keeping a panned view). */
export const ZOOM_SCALES = [1, 0.55, 0.3] as const

export interface Point {
  x: number
  y: number
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** What a node takes up, relative to its point (where edges meet it). */
export interface Box {
  w: number
  h: number
  /** Offset of the box's top from the point; the box is centred horizontally. */
  top: number
}

/* Sizes — these match the CSS in PortalMap.vue. */
export const CARD_DOT = 14
export const CURRENT_RING = 5
export const THUMB_DOT = 12
/** Gap between a dot and its label. */
export const LABEL_GAP = 4
/** Label box: max width (padding included), line height, padding. */
export const LABEL_MAX_W = 110
const LABEL_LINE = 14
const LABEL_PAD_X = 8
const LABEL_PAD_Y = 4

/** Width of `text` at the label font. */
export type Measure = (text: string) => number

/** A label under a dot: one line, or two when it has to wrap (then clamped). */
export function labelBox(text: string, measure: Measure): { w: number; h: number } {
  const textW = measure(text) + 2
  const lines = textW > LABEL_MAX_W - LABEL_PAD_X ? 2 : 1
  return { w: Math.min(textW + LABEL_PAD_X, LABEL_MAX_W), h: lines * LABEL_LINE + LABEL_PAD_Y }
}

/** A card: full card, compact card, or dot with its title under it. `eyebrow`: a section label tops the full card. */
export function cardBox(
  z: Zoom,
  title: string,
  current: boolean,
  measure: Measure,
  eyebrow = false,
): Box {
  if (z === 0) {
    const h = 330 + (eyebrow ? 32 : 0)
    return { w: 277, h, top: -h / 2 }
  }
  if (z === -1) return { w: 130, h: 124, top: -62 }
  const ring = current ? CURRENT_RING : 0
  const dot = CARD_DOT + ring * 2
  const label = labelBox(title, measure)
  return { w: Math.max(dot, label.w), h: dot + LABEL_GAP + label.h, top: -dot / 2 }
}

/** A bloomed link: thumbnail with caption, dot with its title under it, or a bare dot. */
export function thumbBox(z: Zoom, title: string, measure: Measure): Box {
  if (z === 0) return { w: 100, h: 134, top: -67 }
  if (z === -2) return { w: THUMB_DOT, h: THUMB_DOT, top: -THUMB_DOT / 2 }
  const label = labelBox(title, measure)
  return {
    w: Math.max(THUMB_DOT, label.w),
    h: THUMB_DOT + LABEL_GAP + label.h,
    top: -THUMB_DOT / 2,
  }
}

const rectAt = (p: Point, b: Box): Rect => ({ x: p.x - b.w / 2, y: p.y + b.top, w: b.w, h: b.h })

const overlaps = (a: Rect, b: Rect, pad: number) =>
  !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  )

/** A node and the box it takes up at the zoom being laid out. */
export interface Item {
  id: string
  box: Box
  /** Extra space, in px, between it and the card it blooms from (e.g. for a label on the line). */
  room?: number
}

/** What happened in the graph, in order: replaying it gives every node a place. */
export type LayoutEvent =
  /** A card's links bloomed around it. */
  | { type: 'bloom'; card: string; items: Item[] }
  /** A bloomed thumbnail was opened into a card (`from`: the card it bloomed from). */
  | { type: 'expand'; id: string; from: string; box: Box }

export interface GraphLayout {
  points: Map<string, Point>
  /** What each node takes up, around its point. */
  rects: Map<string, Rect>
  /** Half the width and height it needs around (0, 0). */
  extent: Point
}

const GAP = 10

/** Angles tried round a card when a link's own spot is taken. */
const ANGLES = 48
/** How much further out each try round a card goes. */
const RING_STEP = 12

/** From a box's centre, how far its edge is in direction `t`. */
function edgeDistance(halfW: number, halfH: number, t: number): number {
  const c = Math.abs(Math.cos(t))
  const s = Math.abs(Math.sin(t))
  return Math.min(c > 1e-6 ? halfW / c : Infinity, s > 1e-6 ? halfH / s : Infinity)
}

/**
 * Lay the graph out at one zoom level. The centre card sits at (0, 0) and the
 * ring cards (the Main Page's sections) ring it; then each event is replayed
 * in the order it happened.
 *
 * A bloom packs its links as close round its card as they fit: each just
 * off the card's edge in its own direction, or, if that's taken, at the
 * nearest free angle, then a little further out — so a bloom stays dense
 * and in view instead of spilling out past what's already there. A Main
 * Page section's links lean away from the centre; an opened card's go all
 * the way round it. (The Main Page centre's own links ring everything.)
 * An opened thumbnail becomes a card at the nearest free spot past it.
 * Nothing placed ever moves when something later is added, and nothing
 * overlaps (labels included).
 */
export function layoutGraph(
  centre: Item,
  ring: Item[],
  events: LayoutEvent[],
  aspect: number,
  /** `linkRoom`: extra space, in px, between a card and the links it blooms (for labels on the lines). */
  { linkRoom = 0 }: { linkRoom?: number } = {},
): GraphLayout {
  const a = Math.min(1.7, Math.max(0.6, aspect))
  const ax = Math.sqrt(a)
  const ay = 1 / ax
  const points = new Map<string, Point>()
  const rects = new Map<string, Rect>()
  /** `rects` as a list for the overlap checks, rebuilt only after a change. */
  let rectList: Rect[] | null = null
  const put = (id: string, p: Point, box: Box) => {
    points.set(id, p)
    rects.set(id, rectAt(p, box))
    rectList = null
  }
  const free = (r: Rect) => {
    rectList ??= [...rects.values()]
    for (const o of rectList) if (overlaps(r, o, GAP)) return false
    return true
  }
  /** Distance of a rect's furthest corner from `c`, measured on the ellipse. */
  const reach = (c: Point, r: Rect) =>
    Math.max(
      ...[
        [r.x, r.y],
        [r.x + r.w, r.y],
        [r.x, r.y + r.h],
        [r.x + r.w, r.y + r.h],
      ].map(([x, y]) => Math.hypot((x - c.x) / ax, (y - c.y) / ay)),
    )
  const half = (b: Box) => Math.max(b.w, b.h) / 2

  /**
   * Items evenly spread over an arc around `c`, starting just clear of
   * `inner`; one that would touch anything slides a little along the arc,
   * then further out, until it's clear.
   */
  const placeRing = (c: Point, items: Item[], from: number, span: number, inner: number) => {
    const n = items.length
    if (!n) return
    const around = items.reduce((sum, it) => sum + Math.max(it.box.w, it.box.h) + GAP, 0) / span
    const base = Math.max(inner + Math.max(...items.map((it) => half(it.box))) + GAP, around)
    const step = span / n
    const full = span >= 2 * Math.PI - 0.01
    items.forEach((it, i) => {
      const angle = from + (full ? i : i + 0.5) * step
      for (let out = 0; out < 400; out++) {
        const r = base + out * 8
        for (const nudge of [0, 1, -1, 2, -2, 3, -3]) {
          const t = angle + (nudge * step) / 8
          const p = { x: c.x + r * ax * Math.cos(t), y: c.y + r * ay * Math.sin(t) }
          if (free(rectAt(p, it.box))) return put(it.id, p, it.box)
        }
      }
      put(
        it.id,
        { x: c.x + base * ax * Math.cos(angle), y: c.y + base * ay * Math.sin(angle) },
        it.box,
      )
    })
  }

  /**
   * Links packed round a card. `prefer(i)` is the direction link `i` would
   * like; it takes the free spot nearest the card's edge, trying angles
   * further from its own (up to `lean` at first, wider each step out) before
   * going further out.
   */
  const hug = (cardId: string, items: Item[], prefer: (i: number) => number, lean: number) => {
    const cr = rects.get(cardId)
    if (!cr) return
    const cx = cr.x + cr.w / 2
    const cy = cr.y + cr.h / 2
    const angleStep = (2 * Math.PI) / ANGLES
    items.forEach((it, i) => {
      const pref = prefer(i)
      const bw = it.box.w / 2
      const bh = it.box.h / 2
      // The point sits `top` above the box's top edge; the box centre is below that.
      const centreBelowPoint = it.box.top + bh
      const spotAt = (t: number, out: number): Point => {
        const r =
          edgeDistance(cr.w / 2, cr.h / 2, t) +
          edgeDistance(bw, bh, t) +
          GAP +
          (it.room ?? linkRoom) +
          out
        return { x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) - centreBelowPoint }
      }
      for (let k = 0; k < 80; k++) {
        const maxDev = Math.min(Math.PI, lean + (k * Math.PI) / 8)
        for (let j = 0; j <= ANGLES; j++) {
          const dev = Math.ceil(j / 2) * angleStep
          if (dev > maxDev) break
          const p = spotAt(pref + (j % 2 ? dev : -dev), k * RING_STEP)
          if (free(rectAt(p, it.box))) return put(it.id, p, it.box)
        }
      }
      put(it.id, spotAt(pref, 80 * RING_STEP), it.box)
    })
  }

  const origin = { x: 0, y: 0 }
  put(centre.id, origin, centre.box)
  const ringIds = new Set(ring.map((it) => it.id))
  // The first section starts on the left.
  placeRing(origin, ring, Math.PI, 2 * Math.PI, reach(origin, rects.get(centre.id)!))

  for (const ev of events) {
    if (ev.type === 'bloom') {
      const c = points.get(ev.card)
      if (!c) continue
      const n = ev.items.length
      if (ev.card === centre.id && ring.length) {
        // The Main Page centre's own links: outside everything, from the top.
        const inner = Math.max(...[...rects.values()].map((r) => reach(origin, r)))
        placeRing(c, ev.items, -Math.PI / 2, 2 * Math.PI, inner)
      } else if (ringIds.has(ev.card)) {
        // A Main Page section's links lean away from the centre.
        const away = Math.atan2(c.y, c.x)
        const span = (4 * Math.PI) / 3
        hug(ev.card, ev.items, (i) => away - span / 2 + ((i + 0.5) * span) / n, Math.PI / 4)
      } else {
        // An opened card's (or a search's) links: all the way round it,
        // starting with the side facing away from the centre.
        const start = ev.card === centre.id ? -Math.PI / 2 : Math.atan2(c.y, c.x)
        hug(ev.card, ev.items, (i) => start + (i * 2 * Math.PI) / n, Math.PI / 6)
      }
    } else {
      const at = points.get(ev.id)
      if (!at) continue
      rects.delete(ev.id)
      rectList = null
      const parent = points.get(ev.from) ?? origin
      const dist = Math.hypot(at.x - parent.x, at.y - parent.y) || 1
      const dir = { x: (at.x - parent.x) / dist, y: (at.y - parent.y) / dist }
      const start = { x: at.x + dir.x * half(ev.box) * 0.5, y: at.y + dir.y * half(ev.box) * 0.5 }
      let spot: Point | null = free(rectAt(start, ev.box)) ? start : null
      for (let ringN = 1; !spot && ringN <= 60; ringN++) {
        for (let k = 0; k < 24; k++) {
          const t = Math.atan2(dir.y, dir.x) + ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI) / 12
          const p = { x: start.x + Math.cos(t) * ringN * 16, y: start.y + Math.sin(t) * ringN * 16 }
          if (free(rectAt(p, ev.box))) {
            spot = p
            break
          }
        }
      }
      put(ev.id, spot ?? start, ev.box)
    }
  }

  let x = 0
  let y = 0
  for (const r of rects.values()) {
    x = Math.max(x, Math.abs(r.x), Math.abs(r.x + r.w))
    y = Math.max(y, Math.abs(r.y), Math.abs(r.y + r.h))
  }
  return { points, rects, extent: { x, y } }
}
