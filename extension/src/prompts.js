/**
 * JSON Schema bắt buộc cho structured outputs của Claude (`output_config.format`).
 */
export const TRANSLATION_OUTPUT_SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          vi: { type: 'string' },
        },
        required: ['id', 'vi'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
});

/**
 * OpenAPI 3.0 schema cho Gemini `generationConfig.responseSchema` (không dùng `additionalProperties`).
 */
export const GEMINI_TRANSLATION_SCHEMA = Object.freeze({
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'INTEGER' },
          vi: { type: 'STRING' },
        },
        required: ['id', 'vi'],
      },
    },
  },
  required: ['items'],
});

/**
 * Định dạng bảng thuật ngữ gọn, ổn định để đưa vào system prompt (tối ưu prompt caching).
 * @param {Array<{ en: string, keep: boolean, vi_note?: string, vi?: string }>} [glossary=[]]
 * @returns {string}
 */
export function formatGlossaryForPrompt(glossary = []) {
  if (!Array.isArray(glossary) || glossary.length === 0) {
    return '(Không có bảng thuật ngữ riêng.)';
  }

  return glossary
    .map((term) => {
      if (term.keep) {
        return term.vi_note
          ? `- ${term.en} => GIỮ NGUYÊN (lần đầu xuất hiện thêm giải thích ngắn: (${term.vi_note}))`
          : `- ${term.en} => GIỮ NGUYÊN`;
      }
      return `- ${term.en} => dịch là "${term.vi ?? term.en}"`;
    })
    .join('\n');
}

/**
 * Tạo system prompt cố định theo khóa học/bảng thuật ngữ để tận dụng prompt caching của Claude.
 * @param {Array<{ en: string, keep: boolean, vi_note?: string, vi?: string }>} [glossary=[]]
 * @returns {string}
 */
export function buildSystemPrompt(glossary = []) {
  return [
    'Bạn là chuyên gia dịch phụ đề bài giảng kỹ thuật cho người Việt học ngành Dữ liệu (Data Engineering, BI, Cloud).',
    '',
    'Quy tắc dịch bắt buộc:',
    '1. Với các thuật ngữ ghi "GIỮ NGUYÊN" trong bảng thuật ngữ bên dưới: giữ nguyên từ tiếng Anh trong bản dịch. Lần đầu thuật ngữ đó xuất hiện trong bài (nếu có ghi chú giải thích), thêm phần giải thích ngắn trong ngoặc đơn ngay sau từ đó; các lần sau chỉ giữ nguyên tiếng Anh.',
    '2. Với các thuật ngữ ghi "dịch là ...": luôn dịch đúng theo từ tiếng Việt đã chỉ định.',
    '3. Giữ nguyên tên sản phẩm, tên dịch vụ, tên hàm, mã lệnh, câu lệnh SQL/DAX/code và tên menu/nút bấm trên giao diện (ví dụ: Home → Transform data, Admin portal, Settings).',
    '4. Dịch tự nhiên, mạch lạc, xưng hô như giảng viên đang nói với học viên (mình/bạn hoặc chúng ta), câu ngắn gọn để người học đọc kịp trên phụ đề video.',
    '5. Trả về JSON đúng schema { "items": [{ "id": <số>, "vi": "<bản dịch>" }] }. Phải trả về ĐẦY ĐỦ đúng từng `id` được yêu cầu, KHÔNG gộp câu, KHÔNG bỏ sót câu, KHÔNG bịa thêm id.',
    '',
    'Bảng thuật ngữ áp dụng:',
    formatGlossaryForPrompt(glossary),
  ].join('\n');
}

/**
 * Tạo user prompt chứa ngữ cảnh khóa/bài, tối đa 5 câu trước (nếu có) và danh sách câu cần dịch.
 * @param {{
 *   courseTitle?: string,
 *   lectureTitle?: string,
 *   cues: Array<{ id: number, en: string }>,
 *   contextCues?: Array<{ id: number, en: string }>
 * }} params
 * @returns {string}
 */
export function buildUserPrompt({ courseTitle = '', lectureTitle = '', cues, contextCues = [] }) {
  const sections = [];

  if (courseTitle || lectureTitle) {
    sections.push(
      `Ngữ cảnh bài giảng:\n- Khóa học: ${courseTitle || '(không rõ)'}\n- Bài học: ${lectureTitle || '(không rõ)'}`,
    );
  }

  if (Array.isArray(contextCues) && contextCues.length > 0) {
    const contextPayload = contextCues.map((c) => ({ id: c.id, en: c.en }));
    sections.push(
      'Các câu ngay trước đó (CHỈ dùng để hiểu ngữ cảnh mạch bài, KHÔNG đưa vào mảng `items` trả về):\n' +
        JSON.stringify(contextPayload, null, 2),
    );
  }

  const targetPayload = cues.map((c) => ({ id: c.id, en: c.en }));
  sections.push(
    'Dịch chính xác các câu sau sang tiếng Việt và trả về đủ mọi `id`:\n' +
      JSON.stringify(targetPayload, null, 2),
  );

  return sections.join('\n\n');
}
