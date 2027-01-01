import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import LifestyleIntro from '../components/LifestyleIntro'
import { useAppState } from '../context/AppState'
import { chapterCount, flattenChapters, readingTimeLabel } from '../lib/books'
import { clearProgress, getReadChapters, readJson, resetBookProgress, storageKeys, toggleFinished, writeJson } from '../lib/storage'

const START_HERE = [
  {
    id: 'at-home-my-skin',
    why: 'A quiet first story about being comfortable in your own rooms.',
  },
  {
    id: 'bare-at-home',
    why: 'Ordinary days at home, lived without clothes.',
  },
  {
    id: 'the-3-day-kingdom',
    why: 'A short story about trying this life for three days.',
  },
]

function bookProgress(book, progress, readMap, finishedIds) {
  const chapters = flattenChapters(book)
  const total = chapters.length
  if (finishedIds.includes(book.id)) return { read: total, total, pct: 100 }
  const readIds = new Set(readMap[book.id] || [])
  const marked = chapters.filter((chapter) => readIds.has(chapter.id)).length
  const currentIndex = chapters.findIndex((chapter) => chapter.id === progress[book.id]?.chapterId)
  const reached = currentIndex >= 0 ? currentIndex + 1 : 0
  const read = Math.max(marked, reached)
  return { read, total, pct: total ? Math.round((read / total) * 100) : 0 }
}

function Cover({ discreet, src, title, eager = false }) {
  if (discreet) {
    return (
      <div className="book-card-cover-plain">
        <span>{title}</span>
      </div>
    )
  }
  return (
    <img
      className="book-card-cover"
      src={src}
      alt=""
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      draggable="false"
    />
  )
}

function CardTools({
  discreetCovers,
  finished,
  canReset,
  onShuffle,
  onToggleFinished,
  onReset,
}) {
  return (
    <div className="book-card-tools">
      {!discreetCovers && (
        <button type="button" className="book-card-tool" onClick={onShuffle}>
          Shuffle cover
        </button>
      )}
      <button
        type="button"
        className={`book-card-tool${finished ? ' book-card-tool--active' : ''}`}
        aria-pressed={finished}
        onClick={onToggleFinished}
      >
        {finished ? 'Move back to library' : 'Mark finished'}
      </button>
      {canReset && (
        <button type="button" className="book-card-tool book-card-tool--reset" onClick={onReset}>
          Reset progress
        </button>
      )}
    </div>
  )
}

function sortBooks(books, sort, progress) {
  const next = [...books]
  switch (sort) {
    case 'za':
      return next.sort((a, b) => b.title.localeCompare(a.title))
    case 'mostChapters':
      return next.sort((a, b) => chapterCount(b) - chapterCount(a))
    case 'latestAdded':
      return next.sort((a, b) => (b.latestAddedAt || 0) - (a.latestAddedAt || 0))
    case 'oldestAdded':
      return next.sort((a, b) => (a.latestAddedAt || 0) - (b.latestAddedAt || 0))
    case 'recent':
      return next.sort((a, b) => (progress[b.id]?.updatedAt || 0) - (progress[a.id]?.updatedAt || 0))
    default:
      return next.sort((a, b) => a.title.localeCompare(b.title))
  }
}

function matchesQuery(book, query) {
  if (!query) return true
  const q = query.toLowerCase()
  if (book.title.toLowerCase().includes(q)) return true
  return flattenChapters(book).some(
    (chapter) =>
      chapter.title.toLowerCase().includes(q) ||
      chapter.sectionTitle?.toLowerCase().includes(q),
  )
}

export default function Library() {
  const {
    library,
    search,
    setSearch,
    sort,
    setSort,
    filter,
    setFilter,
    progress,
    setProgress,
    bookmarks,
    covers,
    shuffleCover,
    finishedIds,
    setFinishedIds,
  } = useAppState()
  const [discreetCovers, setDiscreetCovers] = useState(() => Boolean(readJson(storageKeys.discreetCovers, false)))
  const [readMap, setReadMap] = useState(() => getReadChapters())
  const [shuffleFlash, setShuffleFlash] = useState(null)

  function flashShuffle(bookId) {
    shuffleCover(bookId)
    setShuffleFlash(bookId)
    window.setTimeout(() => {
      setShuffleFlash((current) => (current === bookId ? null : current))
    }, 500)
  }

  function changeDiscreetCovers(next) {
    setDiscreetCovers(next)
    writeJson(storageKeys.discreetCovers, next)
  }

  function resetProgress(bookId) {
    if (!window.confirm('Reset progress for this book?')) return
    const next = resetBookProgress(bookId)
    setProgress(next.progress)
    setReadMap(next.readMap)
    setFinishedIds(next.finishedIds)
  }

  function hasResettableProgress(bookId) {
    return Boolean(progress[bookId] || (readMap[bookId] || []).length || finishedIds.includes(bookId))
  }

  const books = library.books

  const continueBooks = useMemo(
    () =>
      books
        .filter((book) => progress[book.id]?.chapterId && !finishedIds.includes(book.id))
        .sort((a, b) => (progress[b.id]?.updatedAt || 0) - (progress[a.id]?.updatedAt || 0))
        .slice(0, 6),
    [books, progress, finishedIds],
  )

  const startBooks = useMemo(
    () =>
      START_HERE.map((item) => ({
        ...item,
        book: books.find((book) => book.id === item.id),
      })).filter((item) => item.book),
    [books],
  )

  const finishedBooks = useMemo(
    () => books.filter((book) => finishedIds.includes(book.id)),
    [books, finishedIds],
  )

  const filtered = useMemo(() => {
    const query = search.trim()
    let list = books.filter((book) => matchesQuery(book, query))
    if (filter === 'all' && !query) list = list.filter((book) => !finishedIds.includes(book.id))
    if (filter === 'progress') list = list.filter((book) => progress[book.id] && !finishedIds.includes(book.id))
    if (filter === 'unread') list = list.filter((book) => !progress[book.id] && !finishedIds.includes(book.id))
    if (filter === 'finished') list = list.filter((book) => finishedIds.includes(book.id))
    if (filter === 'bookmarked') {
      const ids = new Set(bookmarks.map((item) => item.bookId))
      list = list.filter((book) => ids.has(book.id))
    }
    return sortBooks(list, sort, progress)
  }, [books, search, filter, sort, progress, bookmarks, finishedIds])

  if (library.status === 'loading') {
    return (
      <main className="page library-page">
        <p className="muted">Loading library…</p>
      </main>
    )
  }

  if (library.status === 'error') {
    return (
      <main className="page library-page">
        <p className="error">{library.error}</p>
      </main>
    )
  }

  return (
    <main className="page library-page">
      {!search && filter === 'all' && <LifestyleIntro />}

      <header className="library-header">
        <div className="library-heading">
          <h1>Stories</h1>
          <p className="muted">{books.length} naturist books · pick one and start reading</p>
        </div>
        <div className="library-toolbar">
          <select className="library-sort-select" aria-label="Sort stories" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="az">Sort: A-Z</option>
            <option value="za">Sort: Z-A</option>
            <option value="recent">Sort: Recently read</option>
            <option value="latestAdded">Sort: Latest added</option>
            <option value="oldestAdded">Sort: Oldest added</option>
            <option value="mostChapters">Sort: Most chapters</option>
          </select>
          <button
            type="button"
            className={`library-filter-chip${discreetCovers ? ' library-filter-chip--active' : ''}`}
            onClick={() => changeDiscreetCovers(!discreetCovers)}
          >
            Discreet covers
          </button>
          <div className="library-filter-chips" role="group" aria-label="Filter books">
            {[
              ['all', 'All'],
              ['progress', 'In progress'],
              ['unread', 'Unread'],
              ['bookmarked', 'Bookmarked'],
              ['finished', 'Finished'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`library-filter-chip${filter === id ? ' library-filter-chip--active' : ''}`}
                onClick={() => setFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {(search || filter !== 'all') && (
          <div className="library-header-meta" aria-live="polite">
            <span className="library-results-count muted small">Results: {filtered.length}</span>
            <button
              type="button"
              className="library-clear-btn"
              onClick={() => {
                setSearch('')
                setFilter('all')
              }}
            >
              Clear
            </button>
          </div>
        )}
      </header>

      {continueBooks.length > 0 && !search && filter === 'all' && (
        <section className="library-section ns-continue-row">
          <h2 className="library-section-title">Continue your story</h2>
          <ul className={`continue-list${continueBooks.length === 1 ? ' continue-list--featured' : ' library-quick-list library-quick-list--horizontal'}`}>
            {continueBooks.map((book) => {
              const chapters = flattenChapters(book)
              const current = chapters.find((chapter) => chapter.id === progress[book.id].chapterId)
              const stats = bookProgress(book, progress, readMap, finishedIds)
              const time = readingTimeLabel(book)
              const featured = continueBooks.length === 1
              return (
                <li key={book.id}>
                  <div className={`continue-card${featured ? ' continue-card--featured' : ''}`}>
                    <Link
                      className={featured ? 'continue-feature' : 'quick-card'}
                      to={`/read/${book.id}/${progress[book.id].chapterId}`}
                    >
                      {discreetCovers ? (
                        <div className="quick-card-cover book-card-cover-plain">
                          <span>{book.title}</span>
                        </div>
                      ) : (
                        <img className="quick-card-cover" src={covers[book.id]} alt="" />
                      )}
                      <span className={featured ? 'continue-feature-copy' : undefined}>
                        <span className="quick-card-title">{book.title}</span>
                        <span className="quick-card-sub muted">
                          {current?.title || 'Continue'}
                          {time ? ` · ${time}` : ''}
                        </span>
                        {featured && (
                          <>
                            <span className="book-card-chapter-pill">
                              {stats.read} / {stats.total} chapters
                            </span>
                            <span className="book-card-progress" aria-hidden="true">
                              <span style={{ width: `${stats.pct}%` }} />
                            </span>
                            <span className="continue-feature-cta">Continue reading</span>
                          </>
                        )}
                      </span>
                    </Link>
                    <button
                      type="button"
                      className="continue-remove-btn"
                      aria-label={`Remove ${book.title} from continue reading`}
                      onClick={() => setProgress(clearProgress(book.id))}
                    >
                      ×
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {startBooks.length > 0 && !search && filter === 'all' && (
        <section className="library-section start-here" aria-labelledby="start-here-title">
          <h2 id="start-here-title" className="library-section-title">Start here</h2>
          <p className="start-here-lead muted">Three short stories for someone new to clothes-free living.</p>
          <ul className="start-here-list">
            {startBooks.map(({ book, why }) => {
              const time = readingTimeLabel(book)
              return (
                <li key={book.id}>
                  <Link className="start-here-card" to={`/read/${book.id}`}>
                    {discreetCovers ? (
                      <span className="start-here-cover book-card-cover-plain">
                        <span>{book.title}</span>
                      </span>
                    ) : (
                      <img className="start-here-cover" src={covers[book.id]} alt="" />
                    )}
                    <span className="start-here-copy">
                      <span className="quick-card-title">{book.title}</span>
                      <span className="start-here-why">{why}</span>
                      {time ? <span className="book-card-time muted small">{time}</span> : null}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="library-section">
        {filtered.length > 0 && (
          <h2 className="library-section-title">{search || filter !== 'all' ? 'Matching stories' : 'All stories'}</h2>
        )}
        {filtered.length === 0 ? (
          <div className="library-empty-card">
            <p className="library-empty muted">No stories match this search.</p>
          </div>
        ) : (
          <ul className="book-grid book-grid-in-series">
            {filtered.map((book, index) => {
              const saved = progress[book.id]
              const continueTo = saved?.chapterId ? `/read/${book.id}/${saved.chapterId}` : null
              const stats = bookProgress(book, progress, readMap, finishedIds)
              const time = readingTimeLabel(book)
              return (
                <li key={book.id}>
                  <article className={`book-card${shuffleFlash === book.id ? ' is-shuffling' : ''}`} aria-label={book.title}>
                    <Link className="book-card-cover-wrap" to={continueTo || `/read/${book.id}`} aria-label={`Open ${book.title}`}>
                      <Cover discreet={discreetCovers} src={covers[book.id]} title={book.title} eager={index < 6} />
                    </Link>
                    <div className="book-card-body">
                      <div className="book-card-text-block">
                        <span className="book-card-title">{book.title}</span>
                        <span className="book-card-chapter-pill">
                          {stats.read} / {stats.total} chapters
                        </span>
                        {time ? <span className="book-card-time muted small">{time}</span> : null}
                        <div className="book-card-progress" aria-hidden="true">
                          <span style={{ width: `${stats.pct}%` }} />
                        </div>
                        <CardTools
                          discreetCovers={discreetCovers}
                          finished={finishedIds.includes(book.id)}
                          canReset={hasResettableProgress(book.id)}
                          onShuffle={() => flashShuffle(book.id)}
                          onToggleFinished={() => setFinishedIds(toggleFinished(book.id))}
                          onReset={() => resetProgress(book.id)}
                        />
                      </div>
                      <div className="book-card-actions">
                        <Link className="book-card-open-link" to={`/read/${book.id}`}>
                          Open
                        </Link>
                        {continueTo && (
                          <Link className="book-card-continue-link" to={continueTo}>
                            Continue
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {filter === 'all' && !search && finishedBooks.length > 0 && (
        <section className="library-section ns-continue-row">
          <h2 className="library-section-title">Finished</h2>
          <ul className="library-quick-list library-quick-list--horizontal">
            {finishedBooks.map((book) => {
              const time = readingTimeLabel(book)
              return (
              <li key={book.id}>
                <article className={`quick-card${shuffleFlash === book.id ? ' is-shuffling' : ''}`}>
                  <Link to={`/read/${book.id}`}>
                    {discreetCovers ? (
                      <div className="quick-card-cover book-card-cover-plain">
                        <span>{book.title}</span>
                      </div>
                    ) : (
                      <img className="quick-card-cover" src={covers[book.id]} alt="" />
                    )}
                    <span className="quick-card-title">{book.title}</span>
                    {time ? <span className="quick-card-sub muted">{time}</span> : null}
                  </Link>
                  <CardTools
                    discreetCovers={discreetCovers}
                    finished
                    canReset
                    onShuffle={() => flashShuffle(book.id)}
                    onToggleFinished={() => setFinishedIds(toggleFinished(book.id))}
                    onReset={() => resetProgress(book.id)}
                  />
                </article>
              </li>
              )
            })}
          </ul>
        </section>
      )}
    </main>
  )
}
