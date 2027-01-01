import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { AppStateProvider } from './context/AppState'
import Header from './components/Header'
import Library from './pages/Library'
import Reader from './pages/Reader'
import Photos from './pages/Photos'
import Lifestyle from './pages/Lifestyle'

function Shell() {
  const location = useLocation()
  const reader = location.pathname.startsWith('/read/')
  const stageKey = reader ? 'read' : location.pathname

  return (
    <div className={`app${reader ? ' app--reader' : ''}`}>
      {!reader && <Header />}
      <div className="app-body">
        <div className="page-stage" key={stageKey}>
          <Routes>
            <Route path="/" element={<Library />} />
            <Route path="/lifestyle" element={<Lifestyle />} />
            <Route path="/photos" element={<Photos />} />
            <Route path="/read/:bookId" element={<Reader />} />
            <Route path="/read/:bookId/:chapterId" element={<Reader />} />
          </Routes>
        </div>
      </div>
      <footer className="app-footer">
        <nav className="app-footer-nav" aria-label="Footer">
          <NavLink className="app-footer-link" to="/" end>
            Stories
          </NavLink>
          <span className="app-footer-sep">·</span>
          <NavLink className="app-footer-link" to="/lifestyle">
            Lifestyle
          </NavLink>
          <span className="app-footer-sep">·</span>
          <NavLink className="app-footer-link" to="/photos">
            Gallery
          </NavLink>
        </nav>
        <p className="app-footer-meta">Naked Stories · naturist reading and photos</p>
      </footer>
    </div>
  )
}

export default function App() {
  return (
    <AppStateProvider>
      <Shell />
    </AppStateProvider>
  )
}
