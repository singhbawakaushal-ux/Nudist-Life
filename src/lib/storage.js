const KEYS = {
  progress: 'ns-progress',
  bookmarks: 'ns-bookmarks',
  notes: 'ns-notes',
  highlights: 'ns-highlights',
  covers: 'ns-covers',
  fontScale: 'ns-font-scale',
  theme: 'ns-theme',
  sort: 'ns-sort',
  finished: 'ns-finished',
  slideshowSpeed: 'ns-slideshow-speed',
  photoFavorites: 'ns-photo-favorites',
  slideshowShuffle: 'ns-slideshow-shuffle',
  readChapters: 'ns-read-chapters',
  keepAwake: 'ns-keep-awake',
  speechVoice: 'ns-speech-voice',
  speechContinue: 'ns-speech-continue',
  discreetCovers: 'ns-discreet-covers',
  lastPhoto: 'ns-last-photo',
  readingRuler: 'ns-reading-ruler',
  translateLang: 'ns-translate-lang',
  galleryPrivate: 'ns-gallery-private',
  homeSteps: 'ns-home-steps',
}

export function getHomeSteps() {
  const value = readJson(KEYS.homeSteps, [])
  if (!Array.isArray(value)) return []
  return value.filter((index) => Number.isInteger(index) && index >= 0 && index < 5)
}

export function toggleHomeStep(index) {
  const done = new Set(getHomeSteps())
  if (done.has(index)) done.delete(index)
  else done.add(index)
  const next = [...done].sort((a, b) => a - b)
  writeJson(KEYS.homeSteps, next)
  return next
}

export function getFinishedIds() {
  return readJson(KEYS.finished, [])
}

export function toggleFinished(bookId) {
  const list = getFinishedIds()
  const next = list.includes(bookId) ? list.filter((id) => id !== bookId) : [bookId, ...list]
  writeJson(KEYS.finished, next)
  return next
}

export function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw == null ? fallback : JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value))
}

export const storageKeys = KEYS

export function getProgressMap() {
  return readJson(KEYS.progress, {})
}

export function saveProgress(bookId, chapterId, scrollY = 0) {
  const map = getProgressMap()
  map[bookId] = { chapterId, scrollY, updatedAt: Date.now() }
  writeJson(KEYS.progress, map)
  return map
}

export function clearProgress(bookId) {
  const map = getProgressMap()
  delete map[bookId]
  writeJson(KEYS.progress, map)
  return map
}

export function getBookmarks() {
  return readJson(KEYS.bookmarks, [])
}

export function toggleBookmark(bookId, chapterId) {
  const list = getBookmarks()
  const index = list.findIndex((item) => item.bookId === bookId && item.chapterId === chapterId)
  if (index >= 0) list.splice(index, 1)
  else list.unshift({ bookId, chapterId, createdAt: Date.now() })
  writeJson(KEYS.bookmarks, list)
  return list
}

export function isBookmarked(bookId, chapterId, list = getBookmarks()) {
  return list.some((item) => item.bookId === bookId && item.chapterId === chapterId)
}

export function getNotes() {
  return readJson(KEYS.notes, [])
}

export function addNote(note) {
  const list = getNotes()
  list.unshift({ id: crypto.randomUUID(), createdAt: Date.now(), ...note })
  writeJson(KEYS.notes, list)
  return list
}

export function removeNote(id) {
  const list = getNotes().filter((note) => note.id !== id)
  writeJson(KEYS.notes, list)
  return list
}

export function getHighlights() {
  return readJson(KEYS.highlights, [])
}

export function addHighlight(highlight) {
  const list = getHighlights()
  list.push({ id: crypto.randomUUID(), createdAt: Date.now(), ...highlight })
  writeJson(KEYS.highlights, list)
  return list
}

const NAKED_GARDENER_FILES = new Set([
  '20.jpeg', '21.jpeg', '22.jpeg', '23.jpeg', '27.jpeg', '29.jpeg', '30.jpeg', '31.jpeg',
  '32.jpeg', '33.jpeg', '34.jpeg', '35.jpeg', '37.jpeg', '38.jpeg', '39.jpeg', '40.jpeg',
  '42.jpeg', '43.jpeg', '44.jpeg', '45.jpeg', '46.jpeg', '48.jpeg', '49.jpeg', '50.jpeg',
  '51.jpeg', '52.jpeg', '54.jpeg', '55.jpeg', '59.jpeg', '60.jpeg', '61.jpeg', '62.jpeg',
  '63.jpeg', '65.jpeg', '66.jpeg', '67.jpeg', '68.jpeg', '70.jpeg', '71.jpeg', '72.jpeg',
  '73.jpeg', '74.jpeg', '75.jpeg', '76.jpeg', '111.jpeg', '112.jpeg', '115.jpeg', '118.jpeg',
  '119.jpeg', '120.jpeg', '122.jpeg', '195.jpeg',
])

const NUDIST_POOJA_FILES = new Set([
  '2.jpeg', '14.jpeg', '80.jpeg', '82.jpeg', '85.jpeg', '89.jpeg', '93.jpeg', '99.jpeg',
  '100.jpeg', '107.jpeg', '113.jpeg', '114.jpeg', '136.jpeg', '144.jpeg', '173.jpeg',
])

export function remapPhotoFolder(folder) {
  if (folder === 'face-1') return 'Sunlover Steve'
  if (folder === 'face-3') return 'Luke'
  if (folder === 'face-6') return 'Naked Baz'
  return folder
}

export function remapPhotoSrc(src) {
  if (typeof src !== 'string') return src
  let next = src.replaceAll('/photos/face-1/', '/photos/Sunlover%20Steve/')
  next = next.replaceAll('/photos/face-3/', '/photos/Luke/')
  next = next.replaceAll('/photos/face-6/', '/photos/Naked%20Baz/')
  const match = next.match(/\/photos\/other\/([^/?#]+)$/)
  if (match && NAKED_GARDENER_FILES.has(match[1])) {
    next = `/photos/Naked%20gardener/${match[1]}`
  } else if (match && NUDIST_POOJA_FILES.has(match[1])) {
    next = `/photos/Nudist%20Pooja/${match[1]}`
  }
  return next
}

export function getPhotoFavorites() {
  const list = readJson(KEYS.photoFavorites, [])
  const next = list.map(remapPhotoSrc)
  if (next.some((src, index) => src !== list[index])) writeJson(KEYS.photoFavorites, next)
  return next
}

export function togglePhotoFavorite(src) {
  const list = getPhotoFavorites()
  const next = list.includes(src) ? list.filter((item) => item !== src) : [src, ...list]
  writeJson(KEYS.photoFavorites, next)
  return next
}

export function getReadChapters() {
  return readJson(KEYS.readChapters, {})
}

export function isChapterRead(bookId, chapterId, map = getReadChapters()) {
  return (map[bookId] || []).includes(chapterId)
}

export function toggleChapterRead(bookId, chapterId) {
  const map = getReadChapters()
  const list = map[bookId] || []
  map[bookId] = list.includes(chapterId) ? list.filter((id) => id !== chapterId) : [...list, chapterId]
  writeJson(KEYS.readChapters, map)
  return map
}

export function markChapterRead(bookId, chapterId) {
  const map = getReadChapters()
  const list = map[bookId] || []
  if (list.includes(chapterId)) return map
  map[bookId] = [...list, chapterId]
  writeJson(KEYS.readChapters, map)
  return map
}

export function clearReadChapters(bookId) {
  const map = getReadChapters()
  delete map[bookId]
  writeJson(KEYS.readChapters, map)
  return map
}

export function resetBookProgress(bookId) {
  const progress = clearProgress(bookId)
  const readMap = clearReadChapters(bookId)
  const finished = getFinishedIds()
  const finishedIds = finished.includes(bookId) ? finished.filter((id) => id !== bookId) : finished
  if (finishedIds !== finished) writeJson(KEYS.finished, finishedIds)
  return { progress, readMap, finishedIds }
}

