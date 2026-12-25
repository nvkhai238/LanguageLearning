import { Link } from 'react-router'

export function NotFound() {
  return (
    <div className="page notice">
      <h1>Không có trang này</h1>
      <p>Đường dẫn có thể đã đổi hoặc gõ nhầm.</p>
      <Link className="btn primary" to="/">Về trang Hôm nay</Link>
    </div>
  )
}
