import { Component, Suspense, useEffect, type ReactNode } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { forgetFailures } from '../lib/data.ts'
import { streak } from '../lib/srs.ts'
import { useProgress } from '../lib/store.ts'
import { LookupButton } from './WordSearch.tsx'
import { Icon } from './Icon.tsx'

/** Address, label, the other addresses that belong to the section, and the icon. */
const NAV = [
  ['/', 'Hôm nay', [], 'home'],
  ['/vocab', 'Từ vựng', ['/study'], 'vocab'],
  ['/practice', 'Luyện tập', ['/lesson'], 'practice'],
  ['/exams', 'Thi thử', [], 'exams'],
  ['/tutor', 'AI Tutor', [], 'tutor'],
  ['/progress', 'Tiến độ', ['/mistakes'], 'progress'],
] as const

const within = (pathname: string, section: string) => pathname === section || (section !== '/' && pathname.startsWith(`${section}/`))

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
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
  const run = streak(useProgress().days)
  const focus = pathname === '/study'
  // Braces matter: newer Chrome returns a promise here, which React would call as a cleanup function.
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return (
    <div className={focus ? 'shell focus' : pathname.startsWith('/lesson/') ? 'shell rail' : 'shell'}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}>Tới nội dung chính</a>
      {!focus && <header className="side">
        <Link to="/" className="brand"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" /><span>Wordhaven</span></Link>
        {/* A lesson has its own button, which also notes the lesson a word comes from. */}
        {!pathname.startsWith('/lesson/') && <LookupButton from={null} />}
        <nav aria-label="Chính">
          {NAV.map(([to, label, children, icon]) => {
            const active = [to, ...children].some((section) => within(pathname, section))
            return (
              <Link key={to} to={to} className={active ? 'active' : undefined} aria-current={pathname === to ? 'page' : active ? 'true' : undefined}>
                <Icon name={icon} />
                <span>{label}</span>
              </Link>
            )
          })}
        </nav>
        {run > 0 && <p className="sidestats"><Link to="/progress"><Icon name="flame" size={20} />Chuỗi {run} ngày</Link></p>}
      </header>}
      <main id="main" tabIndex={-1}>
        <ErrorBoundary key={pathname}>
          <Suspense fallback={<div className="page skeleton" role="status" aria-label="Đang tải"><i /><i /><i /></div>}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      {!focus && <footer className="sources">
        <p>Wordhaven là trang tự học, không liên kết với các đơn vị tổ chức kỳ thi IELTS (British Council, IDP, Cambridge).</p>
        <details>
          <summary>Nguồn dữ liệu và giấy phép</summary>
          <ul>
            <li>Từ vựng: The CEFR-J Wordlist Version 1.5 (Yukio Tono, Tokyo University of Foreign Studies); <a href="https://github.com/openlanguageprofiles/olp-en-cefrj">Octanove Vocabulary Profile C1/C2</a> và <a href="https://kaikki.org/dictionary/">Wiktionary qua kaikki.org</a>, theo <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, đã biên soạn lại.</li>
            <li>Tra từ Anh-Việt: <a href="https://github.com/skypediacode/english-vietnamese-dictionary">Skypedia English-Vietnamese Dictionary</a> (từ minhqnd/dictionary, Wiktionary và các nguồn mở khác), theo <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, đã chia nhỏ và lược bớt. Từ không có ở đó: Wiktionary qua <a href="https://dictionaryapi.dev">Free Dictionary API</a>, theo <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</li>
            <li>Kết hợp từ, họ từ, hình minh họa và một phần từ mới cùng âm thanh: <a href="https://github.com/designfuchen/word-atlas">Word Atlas contributors</a>, theo <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, đã chỉnh sửa.</li>
            <li>Đề thi thử và một phần bài luyện: <a href="https://github.com/Luxshan2000/ielts-prep">IELTS Prep / BandReady</a>, nội dung theo CC0.</li>
            <li>Âm thanh: phát âm từ Wikimedia Commons; giọng đọc trong đề nghe tạo bằng Kokoro.</li>
            <li>Nguồn của từng bài đọc, bài nghe ghi ở cuối bài.</li>
          </ul>
        </details>
      </footer>}
    </div>
  )
}
