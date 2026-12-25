import { Component, Suspense, useEffect, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { forgetFailures } from '../lib/data.ts'

const NAV = [
  ['/', 'Hôm nay'],
  ['/vocab', 'Từ vựng'],
  ['/practice/reading', 'Reading'],
  ['/practice/listening', 'Listening'],
  ['/practice/writing', 'Writing'],
  ['/practice/speaking', 'Speaking'],
  ['/tutor', 'AI Tutor'],
] as const

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="page notice" role="alert">
        <h1>Chưa mở được trang này</h1>
        <p>{this.state.error.message}. Kiểm tra kết nối mạng rồi thử lại.</p>
        <button className="btn primary" onClick={() => { forgetFailures(); this.setState({ error: null }) }}>Thử lại</button>
      </div>
    )
  }
}

export function Layout() {
  const { pathname } = useLocation()
  // Braces matter: newer Chrome returns a promise here, which React would call as a cleanup function.
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}>Tới nội dung chính</a>
      <header className="topbar">
        <Link to="/" className="brand">Vở Anh</Link>
        <nav aria-label="Chính">
          {NAV.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'}>{label}</NavLink>)}
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        <ErrorBoundary key={pathname}>
          <Suspense fallback={<div className="page skeleton" role="status" aria-label="Đang tải"><i /><i /><i /></div>}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <footer className="sources">
        <p>
          Từ vựng: The CEFR-J Wordlist Version 1.5 (Yukio Tono, Tokyo University of Foreign Studies), <a href="https://github.com/openlanguageprofiles/olp-en-cefrj">Octanove Vocabulary Profile C1/C2</a> và <a href="https://kaikki.org/dictionary/">Wiktionary qua kaikki.org</a>, hai nguồn sau theo <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, đã biên soạn lại. Audio phát âm: Wikimedia Commons. Nguồn của từng bài đọc, bài nghe ghi ở cuối bài.
        </p>
      </footer>
    </>
  )
}
