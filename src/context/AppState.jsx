import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { assignCovers, nextCover } from '../lib/covers'
import { isVideoItem } from '../lib/media'
import {
  getBookmarks,
  getFinishedIds,
  getHighlights,
  getNotes,
  getProgressMap,
  readJson,
  remapPhotoSrc,
  storageKeys,
  writeJson,
} from '../lib/storage'

const AppStateContext = createContext(null)

export function AppStateProvider({ children }) {
  const [library, setLibrary] = useState({ status: 'loading', books: [], title: 'Naked Stories', error: '' })
  const [photos, setPhotos] = useState([])
  const [photoItems, setPhotoItems] = useState([])
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState(() => readJson(storageKeys.sort, 'az'))
  const [filter, setFilter] = useState('all')
  const [fontScale, setFontScale] = useState(() => readJson(storageKeys.fontScale, 1))
  const [theme, setTheme] = useState(() => {
    const saved = readJson(storageKeys.theme, 'light')
    return saved === 'reading' || saved === 'dark' ? saved : 'light'
  })
  const [progress, setProgress] = useState(() => getProgressMap())
  const [bookmarks, setBookmarks] = useState(() => getBookmarks())
  const [notes, setNotes] = useState(() => getNotes())
  const [highlights, setHighlights] = useState(() => getHighlights())
  const [coverOverrides, setCoverOverrides] = useState(() => {
    const saved = readJson(storageKeys.covers, {})
    const next = Object.fromEntries(Object.entries(saved).map(([bookId, src]) => [bookId, remapPhotoSrc(src)]))
    if (JSON.stringify(next) !== JSON.stringify(saved)) writeJson(storageKeys.covers, next)
    return next
  })
  const [finishedIds, setFinishedIds] = useState(() => getFinishedIds())
  const [online, setOnline] = useState(() => navigator.onLine)

  function applyPhotos(photoData, extraItems = []) {
    const items = [...(photoData.items || []), ...extraItems]
    setPhotoItems(items)
    setPhotos(items.filter((item) => !isVideoItem(item)).map((item) => item.src).filter(Boolean))
  }

  async function loadAddedPhotos() {
    try {
      const res = await fetch('/api/gallery/items', { cache: 'no-store' })
      if (!res.ok) return []
      const data = await res.json()
      return data.items || []
    } catch {
      return []
    }
  }

  async function reloadPhotos() {
    const res = await fetch('/photos.json', { cache: 'no-store' })
    if (!res.ok) throw new Error('Could not refresh the gallery.')
    applyPhotos(await res.json(), await loadAddedPhotos())
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetch('/library.json', { cache: 'no-store' }).then((res) => {
        if (!res.ok) throw new Error(`Could not load library (${res.status})`)
        return res.json()
      }),
      fetch('/photos.json', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : { items: [] }))
        .catch(() => ({ items: [] })),
      loadAddedPhotos(),
    ])
      .then(([lib, photoData, extraItems]) => {
        if (cancelled) return
        setLibrary({
          status: 'ready',
          books: lib.books || [],
          title: lib.title || 'Naked Stories',
          error: '',
        })
        applyPhotos(photoData, extraItems)
      })
      .catch((error) => {
        if (!cancelled) {
          setLibrary({ status: 'error', books: [], title: 'Naked Stories', error: error.message })
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme === 'dark' ? 'dark' : 'light'
    document.documentElement.style.setProperty('--app-font-scale', String(fontScale))
    document.documentElement.style.setProperty('--reader-font-scale', String(fontScale))
    const themeColor = theme === 'dark' ? '#0f172a' : theme === 'reading' ? '#f8f6f1' : '#f4f6fb'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor)
    writeJson(storageKeys.theme, theme)
    writeJson(storageKeys.fontScale, fontScale)
  }, [theme, fontScale])

  useEffect(() => {
    writeJson(storageKeys.sort, sort)
  }, [sort])

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  const covers = useMemo(() => {
    const assigned = assignCovers(
      library.books.map((book) => book.id),
      photos,
    )
    const available = new Set(photos)
    const next = { ...assigned }
    for (const [bookId, src] of Object.entries(coverOverrides)) {
      if (available.has(src)) next[bookId] = src
    }
    return next
  }, [library.books, photos, coverOverrides])

  const value = {
    library,
    photos,
    photoItems,
    search,
    setSearch,
    sort,
    setSort,
    filter,
    setFilter,
    fontScale,
    setFontScale,
    theme,
    setTheme,
    progress,
    setProgress,
    bookmarks,
    setBookmarks,
    notes,
    setNotes,
    highlights,
    setHighlights,
    covers,
    finishedIds,
    setFinishedIds,
    shuffleCover(bookId) {
      setCoverOverrides((prev) => {
        const next = { ...prev, [bookId]: nextCover(photos, covers[bookId]) }
        writeJson(storageKeys.covers, next)
        return next
      })
    },
    online,
    reloadPhotos,
  }

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}

export function useAppState() {
  const value = useContext(AppStateContext)
  if (!value) throw new Error('useAppState must be used within AppStateProvider')
  return value
}
