import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAppState } from '../context/AppState'

const THEMES = [
  { id: 'light', label: 'Light', next: 'reading' },
  { id: 'reading', label: 'Read', next: 'dark' },
  { id: 'dark', label: 'Dark', next: 'light' },
]

function ThemeIcon({ theme }) {
  if (theme === 'dark') {
    return (
      <svg className="theme-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M20.5 14.2A7.8 7.8 0 0 1 9.8 3.5a7.9 7.9 0 1 0 10.7 10.7Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  if (theme === 'reading') {
    return (
      <svg className="theme-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M5 5.5h6.2A2.8 2.8 0 0 1 14 8.3V19H7.2A2.2 2.2 0 0 1 5 16.8V5.5Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path
          d="M19 5.5h-6.2A2.8 2.8 0 0 0 10 8.3V19h6.8A2.2 2.2 0 0 0 19 16.8V5.5Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        />
      </svg>
    )
  }
  return (
    <svg className="theme-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 18a6 6 0 1 0 0-12a6 6 0 0 0 0 12Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.3 4.3l1.6 1.6M18.1 18.1l1.6 1.6M19.7 4.3l-1.6 1.6M5.9 18.1l-1.6 1.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

export default function Header({ reader = false, bookmarkActive = false, onToggleBookmark, onOpenChapters }) {
  const { search, setSearch, fontScale, setFontScale, theme, setTheme, rememberSearch, online } = useAppState()
  const navigate = useNavigate()
  const location = useLocation()
  const percent = Math.round(fontScale * 100)
  const currentTheme = THEMES.find((item) => item.id === theme) || THEMES[0]
  const photosPage = location.pathname.startsWith('/photos')

  return (
    <header className={`app-header${reader ? ' app-header--reader' : ''}`}>
      <div className="app-header-brand">
        <Link className="brand" to="/" aria-label="Naked Stories home">
          <img className="brand-mark" src="/brand-logo.png" alt="" width={40} height={40} />
          <span className="brand-name">Naked Stories</span>
        </Link>
        {!reader && (
          <nav className="app-nav" aria-label="Primary">
            <NavLink className="app-nav-link" to="/" end>
              Stories
            </NavLink>
            <NavLink className="app-nav-link" to="/photos">
              Gallery
            </NavLink>
          </nav>
        )}
      </div>

      {!reader && (
        <div className="app-header-center">
          <input
            className="nav-search-input"
            aria-label={photosPage ? 'Search gallery' : 'Search stories'}
            placeholder={photosPage ? 'Search the naturist gallery...' : 'Search stories, parts, chapters...'}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              if (!photosPage && location.pathname !== '/') navigate('/')
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') rememberSearch(search)
            }}
          />
        </div>
      )}

      <div className="app-header-actions">
        <span className={`offline-indicator small${online ? '' : ' is-offline'}`} title={online ? 'Online' : 'Offline'}>
          {online ? '' : 'Offline'}
        </span>
        <div className="text-size-toggle" role="group" aria-label="Text size">
          <button
            type="button"
            className="text-size-btn text-size-btn--step text-size-btn--minus"
            aria-label="Smaller text"
            onClick={() => setFontScale(Math.max(0.85, Number((fontScale - 0.05).toFixed(2))))}
          >
            −
          </button>
          <button
            type="button"
            className="text-size-readout"
            aria-label={`Text size ${percent} percent. Click to reset to 100 percent.`}
            onClick={() => setFontScale(1)}
          >
            {percent}%
          </button>
          <button
            type="button"
            className="text-size-btn text-size-btn--step text-size-btn--plus"
            aria-label="Larger text"
            onClick={() => setFontScale(Math.min(1.4, Number((fontScale + 0.05).toFixed(2))))}
          >
            +
          </button>
        </div>

        <button
          type="button"
          className="theme-toggle"
          aria-label={`${currentTheme.label} mode. Switch to ${THEMES.find((item) => item.id === currentTheme.next).label} mode`}
          title={`${currentTheme.label} mode`}
          onClick={() => setTheme(currentTheme.next)}
        >
          <span className="theme-icon-wrap" key={currentTheme.id}>
            <ThemeIcon theme={currentTheme.id} />
          </span>
          <span className="theme-toggle-label">{currentTheme.label}</span>
        </button>

        {reader && (
          <>
            <button
              type="button"
              className={`nav-bookmark-btn${bookmarkActive ? ' nav-bookmark-btn--active' : ''}`}
              aria-label={bookmarkActive ? 'Remove bookmark' : 'Add bookmark'}
              onClick={onToggleBookmark}
            >
              <svg className="bookmark-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-3.2L6 20V5.5a1 1 0 0 1 1-1Z"
                  fill={bookmarkActive ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
              </svg>
            </button>
            <button type="button" className="chapters-mobile-btn" aria-label="Open chapters menu" onClick={onOpenChapters}>
              <svg className="chapters-hamburger" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 7h14M5 12h14M5 17h14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
            </button>
            <Link className="nav-notes-btn" to="/photos" aria-label="Open gallery">
              Gallery
            </Link>
          </>
        )}
      </div>
    </header>
  )
}
