import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import LifestyleIntro from '../components/LifestyleIntro'
import { useAppState } from '../context/AppState'
import { shuffleList } from '../lib/shuffle'
import {
  getPhotoFavorites,
  readJson,
  storageKeys,
  togglePhotoFavorite,
  writeJson,
} from '../lib/storage'
import { useWakeLock } from '../lib/wakeLock'
import { isVideoItem } from '../lib/media'
import { uploadGalleryFiles } from '../lib/galleryUpload'

const SLIDE_BASE_MS = 3200
const SLIDE_SPEEDS = [0.5, 1, 1.5, 2, 3]

function folderLabel(id) {
  if (!id || id === 'other') return 'Other'
  if (id === 'favorites') return 'Favorites'
  if (id.startsWith('face-')) {
    return id.replace('-', ' ').replace(/\b\w/g, (char) => char.toUpperCase())
  }
  return id
}

function readSlideSpeed() {
  const saved = Number(readJson(storageKeys.slideshowSpeed, 1))
  return SLIDE_SPEEDS.includes(saved) ? saved : 1
}

function galleryCountLabel(items) {
  const videos = items.filter(isVideoItem).length
  const photos = items.length - videos
  if (!videos) return `${photos} photos`
  if (!photos) return `${videos} video${videos === 1 ? '' : 's'}`
  return `${photos} photos · ${videos} video${videos === 1 ? '' : 's'}`
}

function FolderButton({ active, label, count, cover, onClick }) {
  return (
    <button
      type="button"
      className={`photos-folder-btn${active ? ' photos-folder-btn--active' : ''}`}
      onClick={onClick}
    >
      <span className="photos-folder-main">
        {cover ? (
          <img className="photos-folder-thumb" src={cover} alt="" />
        ) : (
          <span className="photos-folder-thumb photos-folder-thumb--empty" aria-hidden="true" />
        )}
        <span className="photos-folder-name">{label}</span>
      </span>
      <span className="photos-folder-count">{count}</span>
    </button>
  )
}

function showVideoFrame(event) {
  const video = event.currentTarget
  if (video.currentTime > 0) return
  try {
    video.currentTime = 0.1
  } catch {
    // Some browsers block seeking before the video is ready.
  }
}

export default function Photos() {
  const { library, photoItems, search, reloadPhotos } = useAppState()
  const [viewer, setViewer] = useState(null)
  const [viewerItems, setViewerItems] = useState([])
  const [playing, setPlaying] = useState(false)
  const [folder, setFolder] = useState('all')
  const [speed, setSpeed] = useState(readSlideSpeed)
  const [shuffleOn, setShuffleOn] = useState(() => Boolean(readJson(storageKeys.slideshowShuffle, false)))
  const [favorites, setFavorites] = useState(() => getPhotoFavorites())
  const [fullscreen, setFullscreen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [phoneLayout, setPhoneLayout] = useState(() => window.matchMedia('(max-width: 720px)').matches)
  const [keepAwake, setKeepAwake] = useState(() => readJson(storageKeys.keepAwake, true) !== false)
  const [privateOn, setPrivateOn] = useState(() => Boolean(readJson(storageKeys.galleryPrivate, false)))
  const [peekSrc, setPeekSrc] = useState('')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadFolder, setUploadFolder] = useState('other')
  const [newFolder, setNewFolder] = useState('')
  const [addedBy, setAddedBy] = useState('')
  const [uploadFiles, setUploadFiles] = useState([])
  const [uploadStatus, setUploadStatus] = useState('')
  const [uploading, setUploading] = useState(false)
  const touchX = useRef(null)
  const videoRef = useRef(null)
  const slideMs = Math.round(SLIDE_BASE_MS / speed)
  const status = library.status === 'ready' ? 'ready' : library.status
  const favoriteSet = useMemo(() => new Set(favorites), [favorites])

  useWakeLock(keepAwake && (playing || viewer != null))

  function changeSpeed(next) {
    setSpeed(next)
    writeJson(storageKeys.slideshowSpeed, next)
  }

  function changeShuffle(next) {
    setShuffleOn(next)
    writeJson(storageKeys.slideshowShuffle, next)
  }

  function changeKeepAwake(next) {
    setKeepAwake(next)
    writeJson(storageKeys.keepAwake, next)
  }

  function changePrivate(next) {
    setPrivateOn(next)
    writeJson(storageKeys.galleryPrivate, next)
    setPeekSrc('')
    if (next) closeViewer()
  }

  function beginPeek(event, src) {
    if (!privateOn) return
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch {
      // Some browsers reject capture until the pointer is active.
    }
    setPeekSrc(src)
  }

  function endPeek() {
    setPeekSrc('')
  }

  function toggleFavorite(src) {
    setFavorites(togglePhotoFavorite(src))
  }

  function closeViewer() {
    setPlaying(false)
    setViewer(null)
    setViewerItems([])
    setFullscreen(false)
  }

  function chooseFolder(next) {
    setFolder(next)
    setMenuOpen(false)
    closeViewer()
  }

  function openViewer(index, items = visible) {
    setViewerItems(items)
    setViewer(index)
    setPlaying(false)
  }

  function startSlideshow() {
    const items = shuffleOn ? shuffleList(visible) : visible
    setViewerItems(items)
    setViewer(0)
    setPlaying(true)
  }

  function stepViewer(delta) {
    setViewer((index) => {
      const next = (index + delta + viewerItems.length) % viewerItems.length
      return next
    })
  }

  const folders = useMemo(() => {
    const counts = new Map()
    const covers = new Map()
    const sorted = [...photoItems].sort((a, b) => (a.order || 0) - (b.order || 0))
    for (const item of sorted) {
      const id = item.folder || 'other'
      counts.set(id, (counts.get(id) || 0) + 1)
      if (!covers.has(id) && !isVideoItem(item)) covers.set(id, item.src)
    }
    return [...counts.entries()]
      .sort((a, b) => {
        if (a[0] === 'other') return 1
        if (b[0] === 'other') return -1
        return a[0].localeCompare(b[0], undefined, { numeric: true })
      })
      .map(([id, count]) => ({
        id,
        label: folderLabel(id),
        count,
        cover: covers.get(id) || '',
      }))
  }, [photoItems])

  const allCover = useMemo(() => {
    const sorted = [...photoItems].sort((a, b) => (a.order || 0) - (b.order || 0))
    return sorted.find((item) => !isVideoItem(item))?.src || ''
  }, [photoItems])

  const favoritesCover = useMemo(() => {
    const sorted = [...photoItems].sort((a, b) => (a.order || 0) - (b.order || 0))
    return sorted.find((item) => favoriteSet.has(item.src) && !isVideoItem(item))?.src || ''
  }, [photoItems, favoriteSet])

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase()
    let list = photoItems
    if (folder === 'favorites') list = photoItems.filter((item) => favoriteSet.has(item.src))
    else if (folder !== 'all') list = photoItems.filter((item) => (item.folder || 'other') === folder)
    if (query) {
      list = list.filter(
        (item) =>
          item.name.toLowerCase().includes(query) ||
          (item.folder || '').toLowerCase().includes(query) ||
          (item.addedBy || '').toLowerCase().includes(query),
      )
    }
    return [...list].sort((a, b) => (a.order || 0) - (b.order || 0))
  }, [photoItems, search, folder, favoriteSet])

  const currentItems = viewerItems.length ? viewerItems : visible
  const current = viewer != null ? currentItems[viewer] : null
  const folderPanel = (
    <>
      {menuOpen && (
        <button type="button" className="photos-menu-backdrop" aria-label="Close folders menu" onClick={() => setMenuOpen(false)} />
      )}
      <aside className={`photos-folders${menuOpen ? ' photos-folders--open' : ''}`} aria-label="Photo folders">
        <div className="photos-folders-head">
          <p className="photos-folders-title">Folders</p>
          <button type="button" className="photos-menu-close" aria-label="Close folders menu" onClick={() => setMenuOpen(false)}>
            ×
          </button>
        </div>
        <FolderButton
          active={folder === 'all'}
          label="All"
          count={photoItems.length}
          cover={allCover}
          onClick={() => chooseFolder('all')}
        />
        <FolderButton
          active={folder === 'favorites'}
          label="Favorites"
          count={favorites.length}
          cover={favoritesCover}
          onClick={() => chooseFolder('favorites')}
        />
        {folders.map((item) => (
          <FolderButton
            key={item.id}
            active={folder === item.id}
            label={item.label}
            count={item.count}
            cover={item.cover}
            onClick={() => chooseFolder(item.id)}
          />
        ))}
      </aside>
    </>
  )

  useEffect(() => {
    document.body.classList.toggle('photo-fullscreen', fullscreen)
    return () => document.body.classList.remove('photo-fullscreen')
  }, [fullscreen])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 720px)')
    const sync = () => setPhoneLayout(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    document.body.classList.toggle('photos-menu-open', menuOpen)
    return () => document.body.classList.remove('photos-menu-open')
  }, [menuOpen])

  useEffect(() => {
    document.body.classList.toggle('gallery-private', privateOn)
    return () => document.body.classList.remove('gallery-private')
  }, [privateOn])

  useEffect(() => {
    if (!menuOpen) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  useEffect(() => {
    if (viewer == null) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') {
        if (fullscreen) setFullscreen(false)
        else closeViewer()
      }
      if (event.key === 'ArrowRight') stepViewer(1)
      if (event.key === 'ArrowLeft') stepViewer(-1)
      if (event.key === 'f' || event.key === 'F') setFullscreen((value) => !value)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [viewer, currentItems.length, fullscreen])

  useEffect(() => {
    if (!playing || viewer == null || currentItems.length === 0) return undefined
    if (isVideoItem(current)) {
      const video = videoRef.current
      if (video) {
        video.muted = true
        video.play().catch(() => {})
      }
      return undefined
    }
    const timer = window.setInterval(() => {
      setViewer((index) => {
        const next = (index + 1) % currentItems.length
        return next
      })
    }, slideMs)
    return () => window.clearInterval(timer)
  }, [playing, viewer, currentItems.length, slideMs, current])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (playing) {
      video.muted = true
      video.play().catch(() => {})
    } else {
      video.pause()
    }
  }, [playing, current?.src])

  return (
    <main className="page library-page photos-page">
      {!search && folder === 'all' && <LifestyleIntro variant="gallery" />}

      <header className="library-header photos-header">
        <div className="photos-heading library-heading">
          <div className="photos-heading-copy">
            <h1>Gallery</h1>
            <p className="muted">{galleryCountLabel(visible)} · naturist life at home and outdoors</p>
          </div>
          <div className="photos-heading-actions">
          <button
            type="button"
            className="photos-privacy-btn"
            aria-expanded={uploadOpen}
            onClick={() => {
              setUploadOpen((open) => !open)
              setUploadStatus('')
            }}
          >
            Add photos
          </button>
          <button
            type="button"
            className={`photos-privacy-btn${privateOn ? ' photos-privacy-btn--on' : ''}`}
            aria-pressed={privateOn}
            onClick={() => changePrivate(!privateOn)}
          >
            {privateOn ? 'Show photos' : 'Hide photos'}
          </button>
          <button
            type="button"
            className="photos-menu-btn"
            aria-label="Open folders menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 7h14M5 12h14M5 17h14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
            Folders
          </button>
          </div>
        </div>
      </header>

      {uploadOpen && (
        <form
          className="photos-upload"
          onSubmit={async (event) => {
            event.preventDefault()
            const folderName = uploadFolder === '__new' ? newFolder.trim() : uploadFolder
            if (!uploadFiles.length) {
              setUploadStatus('Choose at least one photo or video.')
              return
            }
            setUploading(true)
            setUploadStatus('Adding…')
            try {
              const data = await uploadGalleryFiles({
                files: uploadFiles,
                folder: folderName,
                addedBy: addedBy.trim(),
              })
              await reloadPhotos()
              setUploadFiles([])
              setUploadStatus(data.added === 1 ? 'Added 1 file to the gallery.' : `Added ${data.added} files to the gallery.`)
              if (folderName) setFolder(folderName)
            } catch (error) {
              setUploadStatus(error.message || 'The upload did not finish.')
            } finally {
              setUploading(false)
            }
          }}
        >
          <h2>Add photos or videos</h2>
          <p className="muted">Anyone on this site can add files. They are saved with the gallery, and everyone sees them.</p>
          <label>
            Your name
            <input
              value={addedBy}
              onChange={(event) => setAddedBy(event.target.value)}
              maxLength={40}
              placeholder="Optional"
              autoComplete="name"
            />
          </label>
          <label>
            Folder
            <select value={uploadFolder} onChange={(event) => setUploadFolder(event.target.value)}>
              {folders.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
              <option value="__new">New folder</option>
            </select>
          </label>
          {uploadFolder === '__new' && (
            <label>
              New folder name
              <input
                value={newFolder}
                onChange={(event) => setNewFolder(event.target.value)}
                maxLength={40}
                placeholder="For example, Beach day"
                required
              />
            </label>
          )}
          <label>
            Photos and videos
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,.mov,.m4v"
              multiple
              onChange={(event) => setUploadFiles([...event.target.files])}
            />
          </label>
          {uploadFiles.length > 0 && (
            <p className="muted small">{uploadFiles.length} selected</p>
          )}
          <div className="photos-upload-actions">
            <button type="submit" className="photos-privacy-btn photos-privacy-btn--on" disabled={uploading}>
              {uploading ? 'Adding…' : 'Add to gallery'}
            </button>
            <button type="button" className="photos-privacy-btn" onClick={() => setUploadOpen(false)}>
              Close
            </button>
          </div>
          {uploadStatus && <p className="photos-upload-status" aria-live="polite">{uploadStatus}</p>}
        </form>
      )}

      <div className="photos-layout">
        {folders.length > 0 && !phoneLayout && folderPanel}
        {folders.length > 0 && phoneLayout && createPortal(folderPanel, document.body)}

        <div className="photos-main">
          {privateOn && (
            <div className="photos-privacy-cover">
              <span>Photos are hidden. Hold a photo to peek.</span>
              <button type="button" onClick={() => changePrivate(false)}>
                Show photos
              </button>
            </div>
          )}
          {visible.length > 0 && (
            <div className="photo-toolbar">
              <button type="button" className="library-filter-chip" onClick={startSlideshow}>
                Play slideshow
              </button>
              <button
                type="button"
                className={`library-filter-chip${shuffleOn ? ' library-filter-chip--active' : ''}`}
                onClick={() => changeShuffle(!shuffleOn)}
              >
                Shuffle
              </button>
              <label className="read-speed">
                Speed
                <select
                  value={speed}
                  onChange={(event) => changeSpeed(Number(event.target.value))}
                  aria-label="Slideshow speed"
                >
                  {SLIDE_SPEEDS.map((value) => (
                    <option key={value} value={value}>
                      {value}x
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className={`library-filter-chip${keepAwake ? ' library-filter-chip--active' : ''}`}
                onClick={() => changeKeepAwake(!keepAwake)}
              >
                Keep awake
              </button>
            </div>
          )}

          {status === 'loading' && <p className="muted">Loading photos…</p>}
          {status === 'error' && <p className="error">Could not load photos.</p>}
          {status === 'ready' && visible.length === 0 && (
            <div className="library-empty-card">
              <h2 className="library-section-title">{folder === 'favorites' ? 'No favorite photos yet' : 'No photos found'}</h2>
            </div>
          )}

          {visible.length > 0 && (
            <section className="library-section">
              <ul className="photo-grid" aria-label="Photo gallery">
                {visible.map((item, index) => {
                  const starred = favoriteSet.has(item.src)
                  return (
                    <li key={item.src} className={`photo-card${privateOn && peekSrc === item.src ? ' is-peek' : ''}`}>
                      <button
                        type="button"
                        className="photo-link-btn"
                        aria-label={privateOn ? `Hold to peek at ${item.name}` : `Open ${item.name}`}
                        onPointerDown={(event) => beginPeek(event, item.src)}
                        onPointerUp={endPeek}
                        onPointerCancel={endPeek}
                        onContextMenu={(event) => {
                          if (privateOn) event.preventDefault()
                        }}
                        onClick={() => {
                          if (privateOn) return
                          openViewer(index)
                        }}
                      >
                        {isVideoItem(item) ? (
                          <>
                            <video
                              className="photo-img photo-video"
                              src={item.src}
                              muted
                              playsInline
                              preload="metadata"
                              onLoadedMetadata={showVideoFrame}
                            />
                            <span className="photo-video-badge" aria-hidden="true">▶</span>
                          </>
                        ) : (
                          <img className="photo-img" src={item.src} alt="" loading={index < 12 ? 'eager' : 'lazy'} />
                        )}
                      </button>
                      <button
                        type="button"
                        className={`photo-fav-btn${starred ? ' photo-fav-btn--active' : ''}`}
                        aria-label={starred ? `Remove ${item.name} from favorites` : `Add ${item.name} to favorites`}
                        onClick={() => toggleFavorite(item.src)}
                      >
                        {starred ? '★' : '☆'}
                      </button>
                      <div className="photo-meta">
                        <span className="photo-meta-name">{item.name}</span>
                        {item.folder ? <span className="photo-meta-folder muted small">{folderLabel(item.folder)}</span> : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>
      </div>

      {current && (
        <div
          className={`modal-backdrop photo-viewer${fullscreen ? ' photo-viewer--full' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
        >
          <button type="button" className="modal-backdrop-click" aria-label="Close photo" onClick={closeViewer} />
          <div className="photo-viewer-card">
            <div className="photo-viewer-top">
              <strong className="photo-viewer-title">{current.name}</strong>
              <div className="photo-viewer-actions">
                <button
                  type="button"
                  className={`read-mini-btn${favoriteSet.has(current.src) ? ' read-mini-btn--active' : ''}`}
                  onClick={() => toggleFavorite(current.src)}
                >
                  {favoriteSet.has(current.src) ? '★ Favorite' : '☆ Favorite'}
                </button>
                <label className="read-speed">
                  Speed
                  <select
                    value={speed}
                    onChange={(event) => changeSpeed(Number(event.target.value))}
                    aria-label="Slideshow speed"
                  >
                    {SLIDE_SPEEDS.map((value) => (
                      <option key={value} value={value}>
                        {value}x
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className="read-mini-btn" onClick={() => setPlaying((value) => !value)}>
                  {playing ? 'Pause' : 'Play'}
                </button>
                <button
                  type="button"
                  className={`read-mini-btn${fullscreen ? ' read-mini-btn--active' : ''}`}
                  onClick={() => setFullscreen((value) => !value)}
                >
                  {fullscreen ? 'Exit full screen' : 'Full screen'}
                </button>
                <button type="button" className="read-mini-btn" onClick={closeViewer}>
                  Close
                </button>
              </div>
            </div>
            <div
              className="photo-viewer-body"
              onTouchStart={(event) => {
                touchX.current = event.changedTouches[0]?.clientX ?? null
              }}
              onTouchEnd={(event) => {
                if (touchX.current == null) return
                const delta = (event.changedTouches[0]?.clientX ?? touchX.current) - touchX.current
                touchX.current = null
                if (Math.abs(delta) < 50) return
                setPlaying(false)
                stepViewer(delta < 0 ? 1 : -1)
              }}
            >
              <button
                type="button"
                className="read-mini-btn"
                onClick={() => {
                  setPlaying(false)
                  stepViewer(-1)
                }}
              >
                Prev
              </button>
              <div
                className={`photo-viewer-img-wrap${isVideoItem(current) ? ' photo-viewer-img-wrap--video' : ''}`}
                onClick={() => {
                  if (fullscreen && !isVideoItem(current)) stepViewer(1)
                }}
              >
                {isVideoItem(current) ? (
                  <video
                    key={current.src}
                    ref={videoRef}
                    className="photo-viewer-img photo-viewer-video"
                    src={current.src}
                    controls
                    playsInline
                    onEnded={() => {
                      if (playing) stepViewer(1)
                    }}
                  />
                ) : (
                  <img key={current.src} className="photo-viewer-img" src={current.src} alt="" />
                )}
              </div>
              <button
                type="button"
                className="read-mini-btn"
                onClick={() => {
                  setPlaying(false)
                  stepViewer(1)
                }}
              >
                Next
              </button>
            </div>
            <p className="photo-viewer-hint muted small">
              {viewer + 1} / {currentItems.length}
              {fullscreen && !isVideoItem(current) ? ' · Tap photo for next' : ''}
            </p>
          </div>
        </div>
      )}
    </main>
  )
}
