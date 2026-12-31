const FALLBACK = '/books/naked-family-cover.png'

function hashString(value) {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function shuffle(list, seed) {
  const next = [...list]
  let state = seed >>> 0 || 1
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}

export function assignCovers(bookIds, photoSrcs) {
  const ids = [...bookIds].sort()
  if (!ids.length) return {}
  if (!photoSrcs.length) {
    return Object.fromEntries(ids.map((id) => [id, FALLBACK]))
  }
  const unique = []
  const seen = new Set()
  for (const src of photoSrcs) {
    const value = src?.trim()
    if (!value || seen.has(value)) continue
    seen.add(value)
    unique.push(value)
  }
  const seed = hashString(ids.join('\0'))
  const shuffled = shuffle(unique, seed)
  const map = {}
  for (let i = 0; i < ids.length; i += 1) {
    map[ids[i]] = shuffled[i % shuffled.length] || FALLBACK
  }
  return map
}

export function nextCover(photoSrcs, current) {
  const choices = photoSrcs.filter((src) => src && src !== current)
  if (!choices.length) return current || photoSrcs[0] || FALLBACK
  return choices[Math.floor(Math.random() * choices.length)]
}

