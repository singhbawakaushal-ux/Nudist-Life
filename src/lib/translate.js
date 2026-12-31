const GOOGLE_ENDPOINT = 'https://clients5.google.com/translate_a/t'
const MYMEMORY_ENDPOINT = 'https://api.mymemory.translated.net/get'
const CHUNK_LIMIT = 1600
const CACHE_LIMIT = 40
const memoryCache = new Map()

export const LANGUAGES = [
  { id: '', label: 'Original' },
  { id: 'hi', label: 'Hindi' },
  { id: 'bn', label: 'Bengali' },
  { id: 'ta', label: 'Tamil' },
  { id: 'te', label: 'Telugu' },
  { id: 'mr', label: 'Marathi' },
  { id: 'gu', label: 'Gujarati' },
  { id: 'ur', label: 'Urdu' },
  { id: 'kn', label: 'Kannada' },
  { id: 'ml', label: 'Malayalam' },
  { id: 'pa', label: 'Punjabi' },
  { id: 'es', label: 'Spanish' },
  { id: 'fr', label: 'French' },
  { id: 'de', label: 'German' },
  { id: 'pt', label: 'Portuguese' },
  { id: 'it', label: 'Italian' },
  { id: 'ja', label: 'Japanese' },
  { id: 'zh-CN', label: 'Chinese' },
  { id: 'ar', label: 'Arabic' },
  { id: 'ru', label: 'Russian' },
  { id: 'ko', label: 'Korean' },
  { id: 'nl', label: 'Dutch' },
  { id: 'tr', label: 'Turkish' },
  { id: 'id', label: 'Indonesian' },
]

const RTL_LANGS = new Set(['ar', 'ur', 'he', 'fa'])

export function languageLabel(id) {
  return LANGUAGES.find((item) => item.id === id)?.label || 'Original'
}

export function isRtlLanguage(id) {
  return RTL_LANGS.has(id)
}

function cacheKey(chapterId, lang, html) {
  return `${chapterId}::${lang}::${html.length}`
}

function readStoredCache() {
  try {
    return JSON.parse(localStorage.getItem('ns-translate-cache') || '{}')
  } catch {
    return {}
  }
}

function writeStoredCache(store) {
  try {
    const entries = Object.entries(store)
    const trimmed = entries.length > CACHE_LIMIT ? Object.fromEntries(entries.slice(-CACHE_LIMIT)) : store
    localStorage.setItem('ns-translate-cache', JSON.stringify(trimmed))
  } catch {
    // Quota or private mode: keep the in-memory cache only.
  }
}

function getCached(key) {
  if (memoryCache.has(key)) return memoryCache.get(key)
  const stored = readStoredCache()[key]
  if (stored) memoryCache.set(key, stored)
  return stored || null
}

function setCached(key, value) {
  memoryCache.set(key, value)
  const stored = readStoredCache()
  stored[key] = value
  writeStoredCache(stored)
}

function parseGooglePayload(data) {
  if (typeof data === 'string') return data
  if (Array.isArray(data) && typeof data[0] === 'string') return data[0]
  if (Array.isArray(data) && Array.isArray(data[0]) && typeof data[0][0] === 'string') {
    return data.map((part) => part[0]).join('')
  }
  throw new Error('Could not read translation')
}

async function translateWithGoogle(text, lang) {
  const url = `${GOOGLE_ENDPOINT}?${new URLSearchParams({
    client: 'dict-chrome-ex',
    sl: 'auto',
    tl: lang,
    q: text,
  })}`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Translation failed (${response.status})`)
  return parseGooglePayload(await response.json()).trim()
}

async function translateWithMyMemory(text, lang) {
  const chunks = []
  let remaining = text
  while (remaining) {
    if (remaining.length <= 450) {
      chunks.push(remaining)
      break
    }
    let cut = remaining.lastIndexOf(' ', 450)
    if (cut < 200) cut = 450
    chunks.push(remaining.slice(0, cut))
    remaining = remaining.slice(cut).trim()
  }
  const translated = []
  for (const chunk of chunks) {
    const url = `${MYMEMORY_ENDPOINT}?${new URLSearchParams({
      q: chunk,
      langpair: `en|${lang === 'zh-CN' ? 'zh-CN' : lang}`,
    })}`
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Translation failed (${response.status})`)
    const data = await response.json()
    const value = data?.responseData?.translatedText
    if (!value || /QUERY LENGTH LIMIT|MYMEMORY WARNING/i.test(value)) {
      throw new Error('Translation service is busy')
    }
    translated.push(value)
  }
  return translated.join(' ').trim()
}

export async function translateText(text, lang) {
  const source = String(text || '').trim()
  if (!source || !lang) return source
  try {
    return await translateWithGoogle(source, lang)
  } catch {
    return translateWithMyMemory(source, lang)
  }
}

function parseBlocks(html) {
  const doc = new DOMParser().parseFromString(`<div id="ns-root">${html}</div>`, 'text/html')
  const root = doc.getElementById('ns-root')
  const blocks = [...root.querySelectorAll('p, h1, h2, h3, h4, li, blockquote')].filter((node) => node.textContent.trim())
  return { root, blocks }
}

function chunkBlocks(texts) {
  const chunks = []
  let current = []
  let length = 0
  for (const text of texts) {
    const extra = text.length + (current.length ? 2 : 0)
    if (current.length && length + extra > CHUNK_LIMIT) {
      chunks.push(current)
      current = []
      length = 0
    }
    current.push(text)
    length += text.length + (current.length > 1 ? 2 : 0)
  }
  if (current.length) chunks.push(current)
  return chunks
}

async function translateChunk(texts, lang) {
  const joined = texts.join('\n\n')
  const translated = await translateText(joined, lang)
  const parts = translated.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean)
  if (parts.length === texts.length) return parts
  const fallback = []
  for (const text of texts) fallback.push(await translateText(text, lang))
  return fallback
}

export async function translateHtml(html, lang) {
  if (!lang) return html
  const { root, blocks } = parseBlocks(html)
  if (!blocks.length) {
    const text = root.textContent.trim()
    if (!text) return html
    return `<p>${escapeHtml(await translateText(text, lang))}</p>`
  }
  const texts = blocks.map((node) => node.textContent.trim())
  const translated = []
  for (const chunk of chunkBlocks(texts)) {
    translated.push(...(await translateChunk(chunk, lang)))
  }
  blocks.forEach((node, index) => {
    node.textContent = translated[index] || node.textContent
  })
  return root.innerHTML
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

export async function translateChapter({ chapterId, html, lang }) {
  if (!lang) return { html, title: '', bookTitle: '' }
  const key = cacheKey(chapterId, lang, html)
  const cached = getCached(key)
  if (cached?.html) return cached
  const translatedHtml = await translateHtml(html, lang)
  const value = { html: translatedHtml }
  setCached(key, value)
  return value
}
