import './AiError.css'
import { TutorError } from '../lib/tutor.ts'

const TEXTS: Record<string, string> = {
  busy: 'Claude đang giới hạn số lượt gọi. Đợi một phút rồi gửi lại.',
  no_server: 'Web đang chạy trên host tĩnh nên không có phần AI. Mở bằng npm run dev hoặc npm run preview.',
}

/** Says why a request to Claude failed and what to do. `kept` tells the learner that their text is still there. */
export function AiError({ error, kept }: { error: unknown; kept: string }) {
  const code = error instanceof TutorError ? error.code : 'offline'
  return (
    <div className="setup" role="alert">
      {code === 'no_credentials' ? (
        <>
          <p><strong>Web chưa có tài khoản Claude API.</strong> {kept}</p>
          <p>Đăng nhập một lần bằng <code>ant auth login</code> (<a href="https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart" target="_blank" rel="noreferrer">cách cài lệnh ant</a>), hoặc tạo file <code>.env</code> ở thư mục dự án với dòng <code>ANTHROPIC_API_KEY=...</code>, rồi chạy lại web.</p>
        </>
      ) : <p>{TEXTS[code] ?? `Chưa nhận được câu trả lời${error instanceof TutorError && error.message ? ` (${error.message})` : ''}. ${kept.replace(/\.$/, '')}, thử gửi lại.`}</p>}
    </div>
  )
}
