# Vở Anh

Web học tiếng Anh cho người Việt: từ vựng B1-C2 với flashcard ôn theo lịch, bài luyện IELTS cho cả bốn kỹ năng Reading, Listening, Writing, Speaking, và AI Tutor nghe bạn nói tiếng Anh rồi sửa lỗi ngữ pháp.

Đây là web tĩnh (React, TypeScript, Vite). Nội dung là file JSON; tiến độ học lưu trong trình duyệt. Riêng AI Tutor cần một API nhỏ, chạy sẵn trong `npm run dev` và `npm run preview`.

## Chạy

Cần Node 22.18 trở lên.

```bash
npm install
npm run dev        # chạy khi phát triển
npm run build      # kiểm tra kiểu và tạo dist/, đưa lên host tĩnh nào cũng được (trừ AI Tutor)
npm run preview    # chạy bản đã build, có AI Tutor
npm test           # unit test
npm run test:e2e   # test trên trình duyệt, cần Google Chrome cài sẵn
```

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `src/pages` | Mỗi màn hình một file |
| `src/components` | Khung trang và các thành phần dùng chung |
| `src/lib` | Logic không dính giao diện: lịch ôn (`srs.ts`), chấm điểm (`grade.ts`), lưu tiến độ (`store.ts`), tải dữ liệu (`data.ts`) |
| `server` | API của AI Tutor: `tutor.ts` là prompt và lệnh gọi Claude, `handler.ts` kiểm tra dữ liệu vào và báo lỗi |
| `src/types.ts` | Kiểu dữ liệu của từ và bài học |
| `scripts/data` | Lấy, sinh, kiểm tra và ghép dữ liệu |
| `data/raw` | Dữ liệu tải từ các website |
| `data/generated` | Nội dung AI soạn từ `data/raw`, mỗi lô một file; sửa nội dung ở đây |
| `public/data` | File web đọc; do `data:build` tạo và ghi đè, không sửa tay |

## AI Tutor

Trình duyệt chuyển giọng nói thành chữ, server gửi phần chữ cho Claude (`claude-opus-5-6`), Claude trả về danh sách lỗi, câu đã sửa và câu trả lời, trình duyệt đọc to. Lỗi được lưu vào sổ lỗi trên máy.

Cần một tài khoản Claude API, tính tiền theo lượt dùng. Chọn một cách rồi chạy lại web:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Có thể ghi `ANTHROPIC_API_KEY=...` vào file `.env` ở thư mục gốc; file này đã nằm trong `.gitignore` và không vào bản build.

- API chỉ nhận request từ chính trang web và chưa có đăng nhập hay giới hạn lượt gọi. Trước khi đưa lên internet phải thêm hai thứ đó, nếu không người lạ sẽ dùng tiền của bạn.
- Để chạy trên server Node khác, gắn `tutorHandler` trong `server/handler.ts` vào đường dẫn `/api/tutor`.
- Nhận dạng giọng nói cần Chrome, Edge hoặc Safari; trình duyệt khác thì gõ. Chrome gửi giọng nói tới Google để nhận dạng.
- Bộ nhận dạng đôi khi tự sửa lỗi của người nói hoặc nghe nhầm. Bấm "Dừng để sửa lời" để xem lại chữ trước khi gửi.

Cách làm tham khảo từ [PrivaGlot](https://github.com/PrivaGlot-app/PrivaGlot) (sửa lỗi trước khi trò chuyện, hỏi lại khi nghe không rõ) và [SpeakUp](https://github.com/uarkhangelsky-hub/speakup) (đối chiếu câu sai và câu đúng, sổ lỗi). Không chép mã từ hai dự án này.

## Dữ liệu

```mermaid
flowchart LR
  A[Các website nguồn] -->|data:fetch| B[data/raw]
  B -->|data:generate, dùng Codex| C[data/generated]
  B --> D[data:build, kiểm tra và ghép]
  C --> D
  D --> E[public/data]
  E --> F[Web]
  classDef n fill:#f1f5f9,stroke:#475569,color:#0f172a
  classDef s fill:#e2e8f0,stroke:#475569,color:#0f172a
  class A,F s
  class B,C,D,E n
```

Bước sinh nội dung bỏ qua lô đã có file, nên có thể dừng và chạy lại. Lô nào sai quy tắc trong `validate.mjs` (ví dụ đáp án không có trích dẫn thật trong bài) sẽ bị trả lại cho Codex làm lại, tối đa ba lần.

**Ai soạn nội dung hiện có:** Codex tải toàn bộ dữ liệu thô và soạn phần đầu: 28 lô từ vựng (`vocab-01` đến `vocab-28`), 15 bài đọc, 26 bài nghe, toàn bộ bài viết và bài nói. Codex hết hạn mức giữa chừng, nên các lô còn lại do Claude soạn từ cùng dữ liệu thô và qua cùng bước kiểm tra. `data/raw` có 68 bài Wikipedia nhưng 28 bài trong đó chưa được soạn thành bài đọc; `npm run data:generate` sẽ soạn tiếp đúng những lô chưa có.

**Sửa một từ hoặc một câu hỏi:** sửa trong `data/generated`, rồi chạy `npm run data:build`.

**Thêm bài viết hoặc nói:** thêm dòng vào cuối danh sách `WRITING` hoặc `SPEAKING` trong `scripts/data/generate.mjs`. Mỗi lô gồm 5 dòng, nên nếu lô cuối đang thiếu thì xóa file của lô đó, rồi chạy `npm run data:generate` và `npm run data:build`.

**Thêm bài đọc hoặc nghe:** thêm bài vào danh sách `subjects` hoặc `stories` trong `scripts/data/fetch-articles.mjs`, tăng số lượng ở lệnh `select(...)` cuối file, chạy `npm run data:fetch`, `npm run data:generate`, `npm run data:build`.

**Thêm từ:** tăng số lượng trong `targets` của `scripts/data/fetch-vocab.mjs`, chạy `npm run data:fetch`, xóa các file `data/generated/vocab-*.json` vì ranh giới các lô đã đổi, rồi chạy hai bước còn lại.

`data:generate` cần Codex CLI đã đăng nhập và dùng hạn mức của tài khoản đó. Mặc định chạy 6 luồng; đổi bằng biến `CODEX_JOBS`. Chạy riêng một loại: `node scripts/data/generate.mjs reading`.

## Nguồn và giấy phép

| Nguồn | Dùng cho | Điều kiện |
|---|---|---|
| The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from http://www.cefr-j.org/download.html on 1/20/2020 ([bản dùng ở đây](https://github.com/openlanguageprofiles/olp-en-cefrj)) | Từ B1, B2 | Dùng miễn phí, kể cả thương mại, phải trích dẫn nguồn |
| [Octanove Vocabulary Profile C1/C2 1.0](https://github.com/openlanguageprofiles/olp-en-cefrj) | Từ C1, C2 | CC BY-SA 4.0 |
| Wiktionary, qua [kaikki.org](https://kaikki.org/dictionary/) | Phiên âm, nghĩa gốc, link audio | CC BY-SA 4.0 và GFDL |
| Wikimedia Commons | File audio phát âm | Giấy phép riêng từng file |
| [Wikipedia](https://en.wikipedia.org/) | Bài đọc, đã viết lại | CC BY-SA 4.0; link bài gốc nằm cuối mỗi bài |
| [VOA Learning English](https://learningenglish.voanews.com/p/6861.html) | Bài nghe | Phạm vi công cộng, phải ghi nguồn; không gồm nội dung của AP, Reuters, AFP |
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords) | Xếp hạng độ phổ biến khi chọn từ | CC BY-SA 4.0 |
| [Norvig, Natural Language Corpus Data](https://norvig.com/ngrams/) | Xếp hạng độ phổ biến khi chọn từ | Trang gốc chỉ nêu MIT cho mã nguồn, không nêu giấy phép riêng cho số liệu; web không phân phối lại số liệu này |

Nội dung dựa trên các nguồn CC BY-SA phải giữ cùng giấy phép khi phân phối lại. Bài viết, bài nói và câu hỏi do AI soạn, không phải đề thi IELTS chính thức.

## Giới hạn

- Nội dung do AI soạn. Script chỉ kiểm tra được cấu trúc và trích dẫn, không bảo đảm mọi nghĩa tiếng Việt và mọi đáp án đều đúng.
- Tiến độ chỉ có trên trình duyệt đang dùng. Xóa dữ liệu trang là mất tiến độ.
- Band là ước lượng từ bài ngắn 8-13 câu, không thay cho đề 40 câu.
- Bài Writing và Speaking không chấm điểm, chỉ có bài mẫu để đối chiếu. AI Tutor sửa ngữ pháp, không chấm phát âm.
- Audio phát trực tiếp từ VOA và Wikimedia nên cần mạng. Khi không phát được audio của một từ, web dùng giọng đọc của trình duyệt; bài nghe thì không có bản thay thế.
