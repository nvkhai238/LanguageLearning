import type { ExamType, Question } from '../types.ts'

/** Vietnamese names of the question types, for exams and lessons. */
export const TYPE_NAMES: Record<ExamType | Question['type'], string> = {
  true_false_not_given: 'Đúng, sai hay không có thông tin (True/False/Not Given)',
  yes_no_not_given: 'Ý kiến tác giả (Yes/No/Not Given)',
  multiple_choice: 'Trắc nghiệm',
  matching_headings: 'Nối tiêu đề với đoạn',
  matching_information: 'Tìm đoạn chứa thông tin',
  matching_features: 'Nối đặc điểm với đối tượng',
  matching_sentence_endings: 'Nối nửa sau của câu',
  matching: 'Nối thông tin',
  sentence_completion: 'Điền vào câu',
  summary_completion: 'Điền vào đoạn tóm tắt',
  summary_completion_bank: 'Điền tóm tắt từ danh sách cho sẵn',
  note_completion: 'Điền ghi chú',
  table_completion: 'Điền bảng',
  form_completion: 'Điền biểu mẫu',
  flow_chart_completion: 'Điền sơ đồ quy trình',
  diagram_labelling: 'Ghi nhãn hình vẽ',
  map_labelling: 'Ghi nhãn bản đồ',
  short_answer: 'Trả lời ngắn',
  mcq: 'Trắc nghiệm (bài luyện)',
  tfng: 'True/False/Not Given (bài luyện)',
  gap: 'Điền từ (bài luyện)',
  heading: 'Nối tiêu đề (bài luyện)',
}
