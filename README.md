# Wordhaven

Web học tiếng Anh cho người Việt: từ vựng B1-C2 ôn theo lịch, bài luyện cho cả bốn kỹ năng IELTS, đề thi thử 40 câu làm trên máy, sổ lỗi, kế hoạch học mỗi ngày, AI chấm bài viết và AI Tutor sửa ngữ pháp khi bạn nói.

Đây là web tĩnh (React, TypeScript, Vite). Nội dung là file JSON; tiến độ học lưu trong trình duyệt. Riêng AI Tutor và phần chấm bài viết cần một API nhỏ, chạy sẵn trong `npm run dev` và `npm run preview`.

## Chạy

Cần Node 22.18 trở lên.

```bash
npm install
npm run dev        # chạy khi phát triển
npm run build      # kiểm tra kiểu và tạo dist/, đưa lên host tĩnh nào cũng được (trừ hai phần AI)
npm run preview    # chạy bản đã build, có cả hai phần AI
npm test           # unit test
npm run test:e2e   # test trên trình duyệt, cần Google Chrome cài sẵn
```

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `src/pages` | Mỗi màn hình một file |
| `src/components` | Khung trang và các thành phần dùng chung; `exam/` là phòng thi thử, `WordLookup.tsx` là tra từ khi bấm đúp, `NoteEditor.tsx` là form ghi chú từ |
| `src/styles.css` | Màu, khung trang, nút, thẻ dùng chung; CSS riêng của trang nằm cạnh file trang |
| `src/lib/covers.ts` | Ảnh bìa cho từng chủ đề, file ở `public/media/covers` |
| `src/lib` | Logic không dính giao diện: lịch ôn (`srs.ts`), bài tập từ (`quiz.ts`), kế hoạch mỗi ngày (`plan.ts`), đề thi (`exam.ts`), chấm điểm (`grade.ts`), lưu tiến độ (`store.ts`), tải dữ liệu (`data.ts`) |
| `server` | API của hai phần AI: `tutor.ts` và `writing.ts` là prompt và lệnh gọi Claude, `handler.ts` kiểm tra dữ liệu vào và báo lỗi |
| `src/types.ts` | Kiểu dữ liệu của từ và bài học |
| `scripts/data` | Lấy, sinh, kiểm tra và ghép dữ liệu |
| `data/raw` | Dữ liệu tải từ các website |
| `data/open` | Dữ liệu từ hai kho mở IELTS Prep và Word Atlas; nguồn, giấy phép và thay đổi ghi trong `data/open/README.md` |
| `data/generated` | Nội dung AI soạn từ `data/raw`, mỗi lô một file; sửa nội dung ở đây |
| `public/data` | File web đọc; do `data:build` tạo và ghi đè, không sửa tay |
| `public/dict` | Từ điển Anh-Việt chia thành tệp nhỏ; do `data:dict` tạo |

## Tra và ghi từ khi đọc

Bấm đúp một từ hoặc bôi đen một cụm (tối đa năm từ) trong bài đọc, lời thoại sau khi nộp bài, bài viết mẫu hoặc khi xem lại đề thi. Nút "Tra từ" có ở mọi trang, gõ tiếng Anh; gõ tiếng Việt thì chỉ tìm trong danh sách của web. Sau khi nộp bài, mục "Từ vựng trong bài" (`WordPanel.tsx`) có ô tìm từ, gợi ý từ đáng học và nút ôn riêng từ của bài đó.

Thứ tự tra (`src/lib/dictionary.ts`): danh sách của web, rồi từ điển Anh-Việt trong `public/dict`, cuối cùng mới gửi từ tới [Free Dictionary API](https://dictionaryapi.dev) (dữ liệu Wiktionary, CC BY-SA). Form ghi chú cũng hỏi Free Dictionary API để có thêm định nghĩa tiếng Anh.

`public/dict` do `npm run data:dict` tạo từ [english-vietnamese-dictionary](https://github.com/skypediacode/english-vietnamese-dictionary) (CC BY-SA 4.0, hơn 120.000 từ và cụm từ); trình duyệt chỉ tải tệp chứa từ đang tra. Tác giả bộ này ghi rằng dữ liệu được rà bằng AI, chưa có chuyên gia kiểm định, nên nghĩa đứng đầu có thể không hợp với câu. Từ đã lưu kèm câu gốc trong bài, vào lịch ôn, và nằm ở Từ vựng, trạng thái "Có ghi chú".

Cambridge không cho web khác chép nội dung và chặn truy cập tự động, nên web chỉ mở đúng trang của từ; người học tự dán định nghĩa và ví dụ vào ghi chú của mình. Ghi chú nằm trong trình duyệt và trong bản sao lưu ở trang Tiến độ.

## AI Tutor và chấm bài viết

Hai phần dùng chung tài khoản và cách cài. Phần chấm bài gửi đề và bài viết cho Claude, nhận band theo bốn tiêu chí cùng danh sách lỗi; band chỉ là ước lượng.

Với AI Tutor, giọng nói được chuyển thành chữ trong trình duyệt (`src/lib/listen.ts`), server gửi phần chữ cho Claude (`claude-opus-5-6`), Claude trả về danh sách lỗi, câu đã sửa và câu trả lời, trình duyệt đọc to. Lỗi được lưu vào sổ lỗi trên máy.

Cần một tài khoản Claude API, tính tiền theo lượt dùng. Chọn một cách rồi chạy lại web:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Có thể ghi `ANTHROPIC_API_KEY=...` vào file `.env` ở thư mục gốc; file này đã nằm trong `.gitignore` và không vào bản build.

- API chỉ nhận request từ chính trang web và chưa có đăng nhập hay giới hạn lượt gọi. Trước khi đưa lên internet phải thêm hai thứ đó, nếu không người lạ sẽ dùng tiền của bạn.
- Để chạy trên server Node khác, gắn các handler trong `server/handler.ts` vào `/api/tutor` và `/api/writing`, như trong `vite.config.ts`.
- Claude Opus 5.6 yêu cầu lưu dữ liệu 30 ngày. Khi model từ chối trả lời, máy chủ của Anthropic tự chuyển sang model Claude khác.
- Nhận dạng giọng nói: Chrome, Edge và Safari dùng dịch vụ của hãng (Chrome gửi giọng nói tới Google). Brave chặn dịch vụ đó và Firefox không có, nên ở đó web tải mô hình [Moonshine](https://huggingface.co/onnx-community/moonshine-base-ONNX) một lần rồi nhận dạng ngay trên máy (`src/lib/transcribe.worker.ts`); chữ chỉ hiện sau khi dừng nói.
- Tên cũ của web là Vở Anh. Khóa lưu trong trình duyệt vẫn bắt đầu bằng `vo-anh:`; đổi khóa là mất tiến độ của người đang học.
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

Đợt nâng cấp tháng 12/2026 cũng vậy: Codex tải hai kho mở, tìm chủ đề Speaking đang ra, giải thích và soát đáp án 19 đề, soạn phần lớn bài viết, chủ đề đang ra và từ mới; hết hạn mức, nên các lô còn lại (`open-speaking-03` trở đi, `vocab-atlas-16` trở đi, các lô `extras`) do Claude soạn bằng `ENGINE=claude`.

**Audio đề nghe** tạo bằng `scripts/data/listening-audio.py`; cách cài ghi ở đầu file.

**Sửa một từ hoặc một câu hỏi:** sửa trong `data/generated`, rồi chạy `npm run data:build`.

**Thêm bài viết hoặc nói:** thêm dòng vào cuối danh sách `WRITING` hoặc `SPEAKING` trong `scripts/data/generate.mjs`. Mỗi lô gồm 5 dòng, nên nếu lô cuối đang thiếu thì xóa file của lô đó, rồi chạy `npm run data:generate` và `npm run data:build`.

**Thêm bài đọc hoặc nghe:** thêm bài vào danh sách `subjects` hoặc `stories` trong `scripts/data/fetch-articles.mjs`, tăng số lượng ở lệnh `select(...)` cuối file, chạy `npm run data:fetch`, `npm run data:generate`, `npm run data:build`.

**Thêm từ:** tăng số lượng trong `targets` của `scripts/data/fetch-vocab.mjs`, chạy `npm run data:fetch`, xóa các file `data/generated/vocab-*.json` vì ranh giới các lô đã đổi, rồi chạy hai bước còn lại.

Chạy lại `npm run dev` sau `data:build`: server đang chạy không thấy file mới trong `public`.

`data:generate` cần Codex CLI đã đăng nhập và dùng hạn mức của tài khoản đó. Thêm `ENGINE=claude` để dùng Claude CLI thay thế. Mặc định chạy 6 luồng; đổi bằng biến `CODEX_JOBS`. Chạy riêng một loại: `node scripts/data/generate.mjs reading`.

## Nguồn và giấy phép

| Nguồn | Dùng cho | Điều kiện |
|---|---|---|
| The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from http://www.cefr-j.org/download.html on 1/20/2020 ([bản dùng ở đây](https://github.com/openlanguageprofiles/olp-en-cefrj)) | Từ B1, B2 | Dùng miễn phí, kể cả thương mại, phải trích dẫn nguồn |
| [Octanove Vocabulary Profile C1/C2 1.0](https://github.com/openlanguageprofiles/olp-en-cefrj) | Từ C1, C2 | CC BY-SA 4.0 |
| Wiktionary, qua [kaikki.org](https://kaikki.org/dictionary/) | Phiên âm, nghĩa gốc, link audio | CC BY-SA 4.0 và GFDL |
| Wikimedia Commons | File audio phát âm | Giấy phép riêng từng file |
| [Wikipedia](https://en.wikipedia.org/) | Bài đọc, đã viết lại | CC BY-SA 4.0; link bài gốc nằm cuối mỗi bài |
| [VOA Learning English](https://learningenglish.voanews.com/p/6861.html) | Bài nghe | Phạm vi công cộng, phải ghi nguồn; không gồm nội dung của AP, Reuters, AFP |
| [IELTS Prep / BandReady](https://github.com/Luxshan2000/ielts-prep) | 19 đề thi thử, phần lớn bài viết và bài nói | CC0 1.0 |
| [Word Atlas](https://github.com/designfuchen/word-atlas), Word Atlas contributors | Từ mới, cụm từ, họ từ, hình minh họa, một phần audio | CC BY 4.0 |
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords) | Xếp hạng độ phổ biến khi chọn từ | CC BY-SA 4.0 |
| [Norvig, Natural Language Corpus Data](https://norvig.com/ngrams/) | Xếp hạng độ phổ biến khi chọn từ | Trang gốc chỉ nêu MIT cho mã nguồn, không nêu giấy phép riêng cho số liệu; web không phân phối lại số liệu này |

Nội dung dựa trên các nguồn CC BY-SA phải giữ cùng giấy phép khi phân phối lại. Bài viết, bài nói và câu hỏi do AI soạn, không phải đề thi IELTS chính thức.

## Giới hạn

- Nội dung do AI soạn. Script chỉ kiểm tra được cấu trúc và trích dẫn, không bảo đảm mọi nghĩa tiếng Việt và mọi đáp án đều đúng.
- Tiến độ chỉ có trên trình duyệt đang dùng. Xóa dữ liệu trang là mất tiến độ.
- Đề thi thử theo đúng cấu trúc IELTS nhưng do dự án mở soạn với hỗ trợ của AI, không phải đề chính thức. Mọi band đều là ước lượng.
- Speaking không chấm điểm. Chủ đề "đang ra" lấy từ các trang tổng hợp công khai, có thể thay đổi theo quý. AI Tutor sửa ngữ pháp, không chấm phát âm.
- Audio đề thi nằm sẵn trong web; audio bài luyện nghe và phát âm từ phát trực tiếp từ VOA, Wikimedia và GitHub nên cần mạng. Khi không phát được audio của một từ, web dùng giọng đọc của trình duyệt; bài nghe thì không có bản thay thế.

## Giao diện

Bố cục tham khảo từ [Lingo](https://github.com/sanidhyy/duolingo-clone) (thanh điều hướng bên, nút có gờ, chế độ học toàn màn hình) và [Qwerty Learner](https://github.com/RealKai42/qwerty-learner) (cách chia mục học, trang thống kê). Chỉ học bố cục, không dùng code hay hình của hai dự án này. Màu lấy từ hình minh họa của Word Atlas.
