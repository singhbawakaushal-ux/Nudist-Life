import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import Header from '../components/Header'
import { useAppState } from '../context/AppState'
import { findBook, flattenChapters, splitChapterTitle } from '../lib/books'
import { htmlToText, loadChapterHtml, wordCount } from '../lib/docx'
import { isRtlLanguage, LANGUAGES, languageLabel, translateChapter, translateText } from '../lib/translate'
import {
  addHighlight,
  addNote,
  getReadChapters,
  isBookmarked,
  markChapterRead,
  removeNote,
  saveProgress,
  toggleBookmark,
  toggleChapterRead,
  toggleFinished,
  readJson,
  storageKeys,
  writeJson,
} from '../lib/storage'
import { useWakeLock } from '../lib/wakeLock'

const COLORS = ['sand', 'gold', 'mint', 'sky', 'rose']

function languagePrefix(lang) {
  return String(lang || 'en').toLowerCase().split('-')[0]
}

function voiceForLanguage(voiceList, lang, preferredURI) {
  const prefix = languagePrefix(lang)
  const matches = (voice) => voice.lang.toLowerCase().replace('_', '-').startsWith(prefix)
  if (!lang || prefix === 'en') {
    return voiceList.find((voice) => voice.voiceURI === preferredURI) || null
  }
  const preferred = voiceList.find((voice) => voice.voiceURI === preferredURI && matches(voice))
  return preferred || voiceList.find(matches) || null
}

function clearMarks(root, selector) {
  root.querySelectorAll(selector).forEach((mark) => {
    const parent = mark.parentNode
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark)
    parent.removeChild(mark)
    parent.normalize()
  })
}

function wrapMatches(root, query, className) {
  if (!query) return 0
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes = []
  while (walker.nextNode()) nodes.push(walker.currentNode)
  const needle = query.toLowerCase()
  let count = 0
  for (const node of nodes) {
    const text = node.nodeValue
    const lower = text.toLowerCase()
    let index = lower.indexOf(needle)
    if (index < 0 || !text.trim()) continue
    const frag = document.createDocumentFragment()
    let cursor = 0
    while (index >= 0) {
      if (index > cursor) frag.appendChild(document.createTextNode(text.slice(cursor, index)))
      const mark = document.createElement('mark')
      mark.className = className
      mark.textContent = text.slice(index, index + query.length)
      frag.appendChild(mark)
      count += 1
      cursor = index + query.length
      index = lower.indexOf(needle, cursor)
    }
    if (cursor < text.length) frag.appendChild(document.createTextNode(text.slice(cursor)))
    node.parentNode.replaceChild(frag, node)
  }
  return count
}

export default function Reader() {
  const { bookId, chapterId } = useParams()
  const navigate = useNavigate()
  const { library, progress, setProgress, bookmarks, setBookmarks, notes, setNotes, highlights, setHighlights, finishedIds, setFinishedIds } = useAppState()
  const book = findBook(library.books, bookId)
  const chapters = useMemo(() => (book ? flattenChapters(book) : []), [book])
  const saved = progress[bookId]
  const activeId = chapterId || saved?.chapterId || chapters[0]?.id
  const chapterIndex = chapters.findIndex((chapter) => chapter.id === activeId)
  const chapter = chapters[chapterIndex]
  const prev = chapters[chapterIndex - 1]
  const next = chapters[chapterIndex + 1]
  const articleRef = useRef(null)

  const [status, setStatus] = useState('loading')
  const [html, setHtml] = useState('')
  const [readyChapterId, setReadyChapterId] = useState(null)
  const [error, setError] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [chapterQuery, setChapterQuery] = useState('')
  const [findQuery, setFindQuery] = useState('')
  const [findCount, setFindCount] = useState(0)
  const [selection, setSelection] = useState('')
  const [noteText, setNoteText] = useState('')
  const [color, setColor] = useState('gold')
  const [retry, setRetry] = useState(0)
  const [speaking, setSpeaking] = useState(false)
  const [paused, setPaused] = useState(false)
  const [rate, setRate] = useState(1)
  const [focusMode, setFocusMode] = useState(false)
  const [voices, setVoices] = useState([])
  const [voiceURI, setVoiceURI] = useState(() => readJson(storageKeys.speechVoice, ''))
  const [continueNext, setContinueNext] = useState(() => readJson(storageKeys.speechContinue, true) !== false)
  const [keepAwake, setKeepAwake] = useState(() => readJson(storageKeys.keepAwake, true) !== false)
  const [readMap, setReadMap] = useState(() => getReadChapters())
  const [rulerOn, setRulerOn] = useState(() => Boolean(readJson(storageKeys.readingRuler, false)))
  const [rulerY, setRulerY] = useState(() => Math.round(window.innerHeight * 0.42))
  const [jumpDraft, setJumpDraft] = useState(null)
  const [translateLang, setTranslateLang] = useState(() => readJson(storageKeys.translateLang, '') || '')
  const [translated, setTranslated] = useState(null)
  const [translateStatus, setTranslateStatus] = useState('idle')
  const [translateError, setTranslateError] = useState('')
  const [translatedTitle, setTranslatedTitle] = useState('')
  const [translatedBookTitle, setTranslatedBookTitle] = useState('')
  const speechRef = useRef({ parts: [], index: 0, rate: 1, voiceURI: '', voices: [], lang: 'en', continueNext: true, active: false })
  const autoReadRef = useRef(false)
  const swipeRef = useRef(null)
  const rulerDragRef = useRef(false)

  useWakeLock(keepAwake)

  useEffect(() => {
    if (!book || chapterId || !chapters.length) return
    navigate(`/read/${book.id}/${activeId}`, { replace: true })
  }, [book, chapterId, chapters.length, activeId, navigate])

  useEffect(() => {
    if (!chapter) return undefined
    let cancelled = false
    setStatus('loading')
    setError('')
    loadChapterHtml(chapter.file)
      .then((value) => {
        if (cancelled) return
        setHtml(value)
        setReadyChapterId(chapter.id)
        setStatus('ready')
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.message || 'Could not load chapter')
        setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [chapter, retry])

  useEffect(() => {
    if (!book || !chapter || status !== 'ready') return
    setProgress(saveProgress(book.id, chapter.id, window.scrollY))
    const onScroll = () => {
      setProgress(saveProgress(book.id, chapter.id, window.scrollY))
      const remaining = document.documentElement.scrollHeight - window.scrollY - window.innerHeight
      if (remaining < 80) setReadMap(markChapterRead(book.id, chapter.id))
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [book, chapter, status, setProgress])

  useEffect(() => {
    if (status !== 'ready' || !chapter) return
    const resume = progress[bookId]
    if (resume?.chapterId === chapter.id && resume.scrollY) window.scrollTo({ top: resume.scrollY })
    else window.scrollTo({ top: 0 })
    // Restore once when a chapter finishes loading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, chapter?.id])

  useEffect(() => {
    writeJson(storageKeys.translateLang, translateLang)
  }, [translateLang])

  useEffect(() => {
    if (status !== 'ready' || !chapter || !html || !translateLang) {
      setTranslated(null)
      setTranslatedTitle('')
      setTranslatedBookTitle('')
      setTranslateStatus('idle')
      setTranslateError('')
      return undefined
    }
    let cancelled = false
    setTranslateStatus('working')
    setTranslateError('')
    const titlePartsNow = splitChapterTitle(chapter.title)
    Promise.all([
      translateChapter({ chapterId: chapter.id, html, lang: translateLang }),
      titlePartsNow.tail ? translateText(titlePartsNow.tail, translateLang) : Promise.resolve(''),
      book?.title ? translateText(book.title, translateLang) : Promise.resolve(''),
    ])
      .then(([chapterResult, title, bookTitle]) => {
        if (cancelled) return
        setTranslated({ chapterId: chapter.id, lang: translateLang, html: chapterResult.html })
        setTranslatedTitle(title)
        setTranslatedBookTitle(bookTitle)
        setTranslateStatus('ready')
      })
      .catch((err) => {
        if (cancelled) return
        setTranslated(null)
        setTranslatedTitle('')
        setTranslatedBookTitle('')
        setTranslateStatus('error')
        setTranslateError(err.message || 'Could not translate this chapter')
      })
    return () => {
      cancelled = true
    }
  }, [status, html, translateLang, chapter, book?.title])

  const displayHtml =
    translateLang && translated?.chapterId === chapter?.id && translated?.lang === translateLang ? translated.html : html

  useEffect(() => {
    const root = articleRef.current
    if (!root || status !== 'ready') return
    clearMarks(root, 'mark.reader-chapter-search, mark.ns-user-highlight')
    const chapterHighlights = highlights.filter((item) => item.bookId === bookId && item.chapterId === chapter?.id)
    for (const item of chapterHighlights) {
      wrapMatches(root, item.text, `ns-user-highlight ns-highlight-${item.color || 'gold'}`)
    }
    setFindCount(wrapMatches(root, findQuery.trim(), 'reader-chapter-search'))
  }, [status, displayHtml, findQuery, highlights, bookId, chapter?.id])

  useEffect(() => {
    document.body.classList.toggle('focus-mode', focusMode)
    return () => document.body.classList.remove('focus-mode')
  }, [focusMode])

  useEffect(() => {
    document.body.classList.toggle('chapters-drawer-open', drawerOpen)
    return () => document.body.classList.remove('chapters-drawer-open')
  }, [drawerOpen])

  useEffect(() => {
    window.speechSynthesis?.cancel()
    setSpeaking(false)
    setPaused(false)
    speechRef.current = {
      parts: [],
      index: 0,
      rate: speechRef.current.rate,
      voiceURI: speechRef.current.voiceURI,
      voices: speechRef.current.voices,
      lang: speechRef.current.lang,
      continueNext: speechRef.current.continueNext,
      active: false,
    }
    return () => window.speechSynthesis?.cancel()
  }, [chapter?.id])

  useEffect(() => {
    const synth = window.speechSynthesis
    if (!synth) return undefined
    const loadVoices = () => setVoices(synth.getVoices())
    loadVoices()
    synth.addEventListener('voiceschanged', loadVoices)
    return () => synth.removeEventListener('voiceschanged', loadVoices)
  }, [])

  useEffect(() => {
    speechRef.current.voiceURI = voiceURI
    speechRef.current.voices = voices
    speechRef.current.continueNext = continueNext
  }, [voiceURI, voices, continueNext])

  useEffect(() => {
    if (status !== 'ready' || readyChapterId !== chapter?.id || !autoReadRef.current) return
    if (translateLang && translateStatus === 'working') return
    autoReadRef.current = false
    startReading()
    // Start the next chapter after read-aloud continues, once a translation is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, readyChapterId, chapter?.id, html, translateLang, translateStatus, translated])

  useEffect(() => {
    const onSelect = () => {
      const text = window.getSelection()?.toString().trim() || ''
      setSelection(text.length > 1 && text.length < 280 ? text : '')
    }
    document.addEventListener('selectionchange', onSelect)
    return () => document.removeEventListener('selectionchange', onSelect)
  }, [])

  useEffect(() => {
    if (!speaking) return undefined
    const timer = window.setInterval(() => {
      if (window.speechSynthesis?.speaking) window.speechSynthesis.resume()
    }, 8000)
    return () => window.clearInterval(timer)
  }, [speaking])

  useEffect(() => {
    writeJson(storageKeys.readingRuler, rulerOn)
  }, [rulerOn])

  useEffect(() => {
    if (!rulerOn) return undefined
    const moveRuler = (clientY) => {
      const next = Math.min(window.innerHeight - 36, Math.max(72, clientY))
      setRulerY(next)
    }
    const onPointerMove = (event) => {
      if (event.pointerType === 'mouse' || rulerDragRef.current) moveRuler(event.clientY)
    }
    const onPointerUp = () => {
      rulerDragRef.current = false
    }
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [rulerOn])

  useEffect(() => {
    if (!book || !chapter) return undefined
    const onKey = (event) => {
      if (drawerOpen) return
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return
      if (event.key === 'ArrowRight' && next) {
        setReadMap(markChapterRead(book.id, chapter.id))
        navigate(`/read/${book.id}/${next.id}`)
      }
      if (event.key === 'ArrowLeft' && prev) {
        navigate(`/read/${book.id}/${prev.id}`)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawerOpen, next, prev, book, chapter, navigate])

  if (library.status === 'loading') {
    return <p className="muted" style={{ padding: '2rem' }}>Loading library…</p>
  }
  if (!book) return <Navigate to="/" replace />
  if (!chapter) return <Navigate to={`/read/${book.id}`} replace />

  const bookmarked = isBookmarked(book.id, chapter.id, bookmarks)
  const chapterNotes = notes.filter((note) => note.bookId === book.id && note.chapterId === chapter.id)
  const words = status === 'ready' ? wordCount(displayHtml) : 0
  const minutes = Math.max(1, Math.round(words / 220))
  const titleParts = splitChapterTitle(chapter.title)
  const showingTranslation = Boolean(translateLang && translated?.chapterId === chapter.id && translated?.lang === translateLang)
  const visibleTitleTail = showingTranslation && translatedTitle ? translatedTitle : titleParts.tail
  const visibleBookTitle = showingTranslation && translatedBookTitle ? translatedBookTitle : book.title
  const readerDir = showingTranslation && isRtlLanguage(translateLang) ? 'rtl' : 'ltr'
  const readerLang = showingTranslation ? translateLang : 'en'
  const visibleChapters = chapters.filter((item) => item.title.toLowerCase().includes(chapterQuery.trim().toLowerCase()))
  const finished = finishedIds.includes(book.id)
  const readIds = readMap[book.id] || []
  const chapterRead = readIds.includes(chapter.id)
  const jumpValue = jumpDraft?.chapterId === chapter.id ? jumpDraft.value : String(chapterIndex + 1)

  function rememberRead(chapterId = chapter.id) {
    setReadMap(markChapterRead(book.id, chapterId))
  }

  function jumpToChapter(raw = jumpValue) {
    const number = Number.parseInt(String(raw).trim(), 10)
    if (!Number.isInteger(number) || number < 1 || number > chapters.length) {
      setJumpDraft({ chapterId: chapter.id, value: String(chapterIndex + 1) })
      return
    }
    const target = chapters[number - 1]
    setJumpDraft({ chapterId: chapter.id, value: String(number) })
    if (!target || target.id === chapter.id) return
    if (number > chapterIndex + 1) rememberRead()
    setDrawerOpen(false)
    navigate(`/read/${book.id}/${target.id}`)
  }

  function speakFrom(index) {
    const synth = window.speechSynthesis
    if (!synth) return
    const parts = speechRef.current.parts
    if (index >= parts.length) {
      setSpeaking(false)
      setPaused(false)
      rememberRead()
      if (speechRef.current.continueNext && next) {
        autoReadRef.current = true
        navigate(`/read/${book.id}/${next.id}`)
      }
      return
    }
    speechRef.current.index = index
    const utterance = new SpeechSynthesisUtterance(parts[index])
    utterance.rate = speechRef.current.rate
    utterance.lang = speechRef.current.lang || 'en'
    const voice = voiceForLanguage(speechRef.current.voices, utterance.lang, speechRef.current.voiceURI)
    if (voice) utterance.voice = voice
    utterance.onend = () => {
      if (!speechRef.current.active) return
      speakFrom(index + 1)
    }
    synth.speak(utterance)
  }

  function startReading() {
    const synth = window.speechSynthesis
    if (!synth || status !== 'ready') return
    if (paused) {
      speechRef.current.active = true
      synth.cancel()
      setPaused(false)
      setSpeaking(true)
      speakFrom(speechRef.current.index)
      return
    }
    synth.cancel()
    const text = htmlToText(displayHtml)
    speechRef.current = {
      parts: text.match(/[^.!?।]+[.!?।]+|[^.!?।]+$/g)?.map((part) => part.trim()).filter(Boolean) || [text],
      index: 0,
      rate,
      voiceURI,
      voices,
      lang: readerLang,
      continueNext,
      active: true,
    }
    setSpeaking(true)
    setPaused(false)
    speakFrom(0)
  }

  function pauseReading() {
    speechRef.current.active = false
    window.speechSynthesis?.cancel()
    setPaused(true)
    setSpeaking(false)
  }

  function stopReading() {
    speechRef.current.active = false
    window.speechSynthesis?.cancel()
    setSpeaking(false)
    setPaused(false)
  }

  function changeRate(nextRate) {
    setRate(nextRate)
    speechRef.current.rate = nextRate
    if (speaking) {
      window.speechSynthesis?.cancel()
      speakFrom(speechRef.current.index)
    }
  }

  function changeVoice(nextVoice) {
    setVoiceURI(nextVoice)
    writeJson(storageKeys.speechVoice, nextVoice)
    speechRef.current.voiceURI = nextVoice
    if (speaking) {
      window.speechSynthesis?.cancel()
      speakFrom(speechRef.current.index)
    }
  }

  function changeContinue(nextValue) {
    setContinueNext(nextValue)
    writeJson(storageKeys.speechContinue, nextValue)
    speechRef.current.continueNext = nextValue
  }

  function changeKeepAwake(nextValue) {
    setKeepAwake(nextValue)
    writeJson(storageKeys.keepAwake, nextValue)
  }

  return (
    <>
      <Header
        reader
        bookmarkActive={bookmarked}
        onToggleBookmark={() => setBookmarks(toggleBookmark(book.id, chapter.id))}
        onOpenChapters={() => setDrawerOpen(true)}
      />

      <div className="read-layout">
        <main
          className="read-main"
          onTouchStart={(event) => {
            const touch = event.changedTouches[0]
            swipeRef.current = touch ? { x: touch.clientX, y: touch.clientY } : null
          }}
          onTouchEnd={(event) => {
            const start = swipeRef.current
            swipeRef.current = null
            const touch = event.changedTouches[0]
            if (!start || !touch || drawerOpen) return
            if (window.getSelection()?.toString()) return
            const dx = touch.clientX - start.x
            const dy = touch.clientY - start.y
            if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.2) return
            if (dx < 0 && next) {
              rememberRead()
              navigate(`/read/${book.id}/${next.id}`)
            }
            if (dx > 0 && prev) navigate(`/read/${book.id}/${prev.id}`)
          }}
        >
          <div className="read-top-tools">
            <div className="read-tools-row read-tools-heading">
              <Link className="back-link" to="/">
                ← Stories
              </Link>
              <p className="read-book-title">{visibleBookTitle}</p>
            </div>
            <div className="read-toolbar">
              <div className="read-toolbar-primary">
                <input
                  className="read-chapter-find-input"
                  placeholder="Find in chapter"
                  value={findQuery}
                  onChange={(event) => setFindQuery(event.target.value)}
                  aria-label="Search this chapter"
                />
                {findQuery && <span className="read-find-meta muted small">{findCount} matches</span>}
                <button
                  type="button"
                  className="read-mini-btn"
                  onClick={speaking ? pauseReading : startReading}
                  disabled={status !== 'ready' || (Boolean(translateLang) && translateStatus === 'working')}
                >
                  {speaking ? 'Pause' : paused ? 'Resume' : 'Read aloud'}
                </button>
                {showingTranslation && (
                  <span className="read-speak-lang muted small">
                    {voices.some((voice) => voice.lang.toLowerCase().replace('_', '-').startsWith(languagePrefix(translateLang)))
                      ? `Aloud in ${languageLabel(translateLang)}`
                      : `${languageLabel(translateLang)} words`}
                  </span>
                )}
                {(speaking || paused) && (
                  <button type="button" className="read-mini-btn" onClick={stopReading}>
                    Stop
                  </button>
                )}
                <button type="button" className={`read-mini-btn${focusMode ? ' read-mini-btn--active' : ''}`} onClick={() => setFocusMode((value) => !value)}>
                  {focusMode ? 'Show controls' : 'Focus'}
                </button>
                <button
                  type="button"
                  className={`read-mini-btn${chapterRead ? ' read-mini-btn--active' : ''}`}
                  onClick={() => setReadMap(toggleChapterRead(book.id, chapter.id))}
                >
                  {chapterRead ? 'Read' : 'Mark read'}
                </button>
                <button
                  type="button"
                  className={`read-mini-btn${rulerOn ? ' read-mini-btn--active' : ''}`}
                  onClick={() => setRulerOn((value) => !value)}
                >
                  Ruler
                </button>
                <label className="read-speed read-translate">
                  Language
                  <select
                    value={translateLang}
                    onChange={(event) => setTranslateLang(event.target.value)}
                    aria-label="Translate chapter"
                    disabled={status !== 'ready'}
                  >
                    {LANGUAGES.map((language) => (
                      <option key={language.id || 'original'} value={language.id}>
                        {language.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <details className="read-listen-settings">
                <summary>Listen settings</summary>
                <div className="read-toolbar-listen">
                  <label className="read-speed">
                    Speed
                    <select value={rate} onChange={(event) => changeRate(Number(event.target.value))} aria-label="Reading speed">
                      <option value={0.8}>0.8x</option>
                      <option value={1}>1x</option>
                      <option value={1.2}>1.2x</option>
                      <option value={1.5}>1.5x</option>
                    </select>
                  </label>
                  <label className="read-speed">
                    Voice
                    <select value={voiceURI} onChange={(event) => changeVoice(event.target.value)} aria-label="Reading voice">
                      <option value="">Default</option>
                      {voices.map((voice) => (
                        <option key={voice.voiceURI} value={voice.voiceURI}>
                          {voice.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="read-speed">
                    <input
                      type="checkbox"
                      checked={continueNext}
                      onChange={(event) => changeContinue(event.target.checked)}
                    />
                    Next chapter
                  </label>
                  <label className="read-speed">
                    <input
                      type="checkbox"
                      checked={keepAwake}
                      onChange={(event) => changeKeepAwake(event.target.checked)}
                    />
                    Keep awake
                  </label>
                </div>
              </details>
            </div>
          </div>

          <header className="read-chapter-header">
            <p className="read-section-eyebrow muted small">
              Chapter {chapterIndex + 1} of {chapters.length}
            </p>
            <h1 className="read-title-lines">
              <span className="read-title-line-1">{titleParts.lead}</span>
              {visibleTitleTail && <span className="read-title-line-2">{visibleTitleTail}</span>}
            </h1>
            <p className="read-estimate muted small">~ {minutes} min chapter</p>
            {translateLang && translateStatus === 'working' && (
              <p className="read-translate-status muted small">Translating into {languageLabel(translateLang)}…</p>
            )}
            {translateLang && translateStatus === 'error' && (
              <p className="read-translate-status error">{translateError}. Showing the original.</p>
            )}
            {showingTranslation && (
              <p className="read-translate-status muted small">Translated into {languageLabel(translateLang)}</p>
            )}
            <div className="chapter-progress" aria-hidden="true">
              <span style={{ width: `${((chapterIndex + 1) / chapters.length) * 100}%` }} />
            </div>
          </header>

          {status === 'loading' && (
            <div className="prose-skeleton" aria-label="Loading chapter">
              <div className="skeleton-line" />
              <div className="skeleton-line w-95" />
              <div className="skeleton-line w-85" />
              <div className="skeleton-line w-90" />
              <div className="skeleton-line w-65" />
            </div>
          )}

          {status === 'error' && (
            <div className="chapter-error">
              <p className="error">{error}</p>
              <button type="button" className="read-retry" onClick={() => setRetry((value) => value + 1)}>
                Retry
              </button>
            </div>
          )}

          {status === 'ready' && (
            <article
              key={`${chapter.id}-${showingTranslation ? translateLang : 'original'}`}
              ref={articleRef}
              className="prose prose-docx read-chapter-transition"
              lang={readerLang}
              dir={readerDir}
              onClick={() => {
                if (focusMode && !window.getSelection()?.toString()) setFocusMode(false)
              }}
              dangerouslySetInnerHTML={{ __html: displayHtml }}
            />
          )}

          {selection && (
            <div className="read-selection-bar">
              <div className="highlight-colors" role="group" aria-label="Highlight color">
                {COLORS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`highlight-color highlight-color--${item}${color === item ? ' highlight-color--active' : ''}`}
                    aria-label={`Highlight ${item}`}
                    onClick={() => setColor(item)}
                  />
                ))}
              </div>
              <button
                type="button"
                className="read-mini-btn"
                onClick={() => {
                  setHighlights(addHighlight({ bookId: book.id, chapterId: chapter.id, text: selection, color }))
                  setSelection('')
                  window.getSelection()?.removeAllRanges()
                }}
              >
                Highlight
              </button>
              <input
                className="read-note-input"
                placeholder="Add a note"
                value={noteText}
                onChange={(event) => setNoteText(event.target.value)}
              />
              <button
                type="button"
                className="read-mini-btn"
                onClick={() => {
                  if (!noteText.trim() && !selection) return
                  setNotes(
                    addNote({
                      bookId: book.id,
                      chapterId: chapter.id,
                      quote: selection,
                      text: noteText.trim() || selection,
                    }),
                  )
                  setNoteText('')
                  setSelection('')
                }}
              >
                Save note
              </button>
            </div>
          )}

          {chapterNotes.length > 0 && (
            <section className="read-notes-panel">
              <h2 className="section-title">Notes</h2>
              <ul className="read-notes-list">
                {chapterNotes.map((note) => (
                  <li key={note.id} className="read-note-item">
                    {note.quote && <p className="muted small">{note.quote}</p>}
                    <p>{note.text}</p>
                    <div className="ns-note-actions">
                      <button type="button" className="read-mini-btn" onClick={() => setNotes(removeNote(note.id))}>
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="read-end-card">
            <span className="muted small">{next ? 'End of chapter' : 'End of book'}</span>
            {next ? (
              <Link
                className="read-end-link read-end-link--next"
                to={`/read/${book.id}/${next.id}`}
                onClick={() => rememberRead()}
              >
                Next chapter ›
              </Link>
            ) : (
              <button
                type="button"
                className="read-end-link read-end-link--next"
                onClick={() => setFinishedIds(toggleFinished(book.id))}
              >
                {finished ? 'Move back to library' : 'Mark finished'}
              </button>
            )}
          </div>
        </main>
      </div>

      <div className="read-pager-toolbar read-pager-toolbar--inline">
        <button
          type="button"
          className="read-pager-btn"
          disabled={!prev}
          onClick={() => prev && navigate(`/read/${book.id}/${prev.id}`)}
        >
          ‹ Previous chapter
        </button>
        <form
          className="read-jump"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            jumpToChapter()
          }}
        >
          <label className="read-jump-label muted small" htmlFor="jump-chapter">
            Go to
          </label>
          <input
            id="jump-chapter"
            className="read-jump-input"
            type="number"
            inputMode="numeric"
            min={1}
            max={chapters.length}
            value={jumpValue}
            onChange={(event) => setJumpDraft({ chapterId: chapter.id, value: event.target.value })}
            aria-label={`Jump to chapter, 1 to ${chapters.length}`}
          />
          <span className="read-pager-count muted small">/ {chapters.length}</span>
          <button type="submit" className="read-mini-btn">
            Go
          </button>
        </form>
        <button
          type="button"
          className="read-pager-btn"
          disabled={!next}
          onClick={() => {
            if (!next) return
            rememberRead()
            navigate(`/read/${book.id}/${next.id}`)
          }}
        >
          Next chapter ›
        </button>
      </div>

      {rulerOn && (
        <div
          className="reading-ruler"
          style={{ top: `${rulerY}px` }}
          onPointerDown={(event) => {
            rulerDragRef.current = true
            setRulerY(Math.min(window.innerHeight - 36, Math.max(72, event.clientY)))
          }}
        >
          <span className="reading-ruler-band" />
        </div>
      )}

      {focusMode && (
        <button type="button" className="focus-exit" onClick={() => setFocusMode(false)}>
          Show controls
        </button>
      )}

      {drawerOpen && (
        <div className="chapters-drawer-backdrop">
          <button type="button" className="modal-backdrop-click" aria-label="Close chapters" onClick={() => setDrawerOpen(false)} />
          <div className="chapters-drawer" role="dialog" aria-label="Chapters drawer">
            <div className="chapters-drawer-head">
              <strong>{book.title}</strong>
              <button type="button" className="chapters-drawer-close" aria-label="Close" onClick={() => setDrawerOpen(false)}>
                ×
              </button>
            </div>
            <form
              className="read-jump read-jump--drawer"
              noValidate
              onSubmit={(event) => {
                event.preventDefault()
                jumpToChapter()
              }}
            >
              <label className="read-jump-label muted small" htmlFor="jump-chapter-drawer">
                Jump to chapter
              </label>
              <input
                id="jump-chapter-drawer"
                className="read-jump-input"
                type="number"
                inputMode="numeric"
                min={1}
                max={chapters.length}
                value={jumpValue}
                onChange={(event) => setJumpDraft({ chapterId: chapter.id, value: event.target.value })}
                aria-label={`Jump to chapter, 1 to ${chapters.length}`}
              />
              <span className="read-pager-count muted small">/ {chapters.length}</span>
              <button type="submit" className="read-mini-btn">
                Go
              </button>
            </form>
            <input
              className="chapters-search-input"
              placeholder="Search chapters"
              value={chapterQuery}
              onChange={(event) => setChapterQuery(event.target.value)}
            />
            <p className="muted small chapter-read-count">
              {readIds.length} of {chapters.length} read
            </p>
            <ul className="chapter-list">
              {visibleChapters.map((item) => {
                const itemRead = readIds.includes(item.id)
                return (
                  <li key={item.id} className="chapter-row">
                    <button
                      type="button"
                      className={`chapter-read-btn${itemRead ? ' chapter-read-btn--active' : ''}`}
                      aria-label={itemRead ? `Mark ${item.title} unread` : `Mark ${item.title} read`}
                      onClick={() => setReadMap(toggleChapterRead(book.id, item.id))}
                    >
                      {itemRead ? '✓' : '○'}
                    </button>
                    <Link
                      className={`chapter-link${item.id === chapter.id ? ' active' : ''}${itemRead ? ' chapter-link--read' : ''}`}
                      to={`/read/${book.id}/${item.id}`}
                      onClick={() => setDrawerOpen(false)}
                    >
                      {item.title}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      )}
    </>
  )
}
