/**
 * Opening an article in the rabbit holes prototype, its trail on and
 * pre-filled (`?trail=`). Override the address with VITE_RABBITHOLES_URL
 * (e.g. a local rabbitholes dev server).
 */
export const RABBITHOLES_URL =
  (import.meta.env.VITE_RABBITHOLES_URL as string | undefined) ??
  'https://justinscherer.github.io/rabbitholes/rabbit-hole-path'

/** The rabbit holes page for `title`, with `trail` (ending at `title`) in its side panel. */
export function rabbitHoleHref(title: string, trail: string[]): string {
  const params = new URLSearchParams({
    article: title.replace(/ /g, '_'),
    trail: trail.map((t) => t.replace(/ /g, '_')).join('|'),
  })
  return `${RABBITHOLES_URL}?${params}`
}
