import Anthropic from '@anthropic-ai/sdk';
import {
  GEMINI_TRANSLATION_SCHEMA,
  TRANSLATION_OUTPUT_SCHEMA,
  buildSystemPrompt,
  buildUserPrompt,
} from './prompts.js';
import {
  CLAUDE_MODELS,
  DEFAULT_MODEL,
  DEFAULT_MODEL_BY_PROVIDER,
  DEFAULT_PROVIDER,
  GEMINI_MODELS,
  PROVIDERS,
  SUPPORTED_MODELS,
  normalizeModelForProvider,
} from './settings.js';

export {
  CLAUDE_MODELS,
  DEFAULT_MODEL,
  DEFAULT_MODEL_BY_PROVIDER,
  DEFAULT_PROVIDER,
  GEMINI_MODELS,
  PROVIDERS,
  SUPPORTED_MODELS,
};

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_CLAUDE_BATCH_SIZE = 120;
const DEFAULT_GEMINI_BATCH_SIZE = 40;
const DEFAULT_CONTEXT_SIZE = 5;
const DEFAULT_MAX_MISSING_RETRIES = 2;
const DEFAULT_TRANSIENT_RETRIES = 1;
const GEMINI_REQUEST_TIMEOUT_MS = 45000;

const GEMINI_FALLBACK_ORDER = Object.freeze([
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-4-hydrogen',
]);

const RETRYABLE_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);
const FALLBACK_HTTP_STATUSES = new Set([404, 429, 500, 502, 503, 504]);
const INITIAL_SECONDS_PER_CUE = 0.38;
const INITIAL_OVERHEAD_PER_BATCH_SEC = 3;

/**
 * Ước tính số giây còn lại để hoàn tất toàn bộ bài dịch.
 * - Dùng tốc độ thực tế đã lưu (`secPerCueHint`) hoặc mức ước lượng thận trọng (`0.38s/câu + 3s/lô`)
 *   để hoàn thành trước hoặc đúng lúc đếm ngược kết thúc.
 * - Khi `completed === 0`, tự trừ thời gian đã trôi qua nên KHÔNG bị nhảy reset lại từ đầu khi retry.
 * @param {{ completed: number, total: number, elapsedMs: number, batchCount?: number, secPerCueHint?: number }} params
 * @returns {number}
 */
export function estimateRemainingSeconds({
  completed,
  total,
  elapsedMs,
  batchCount = 1,
  secPerCueHint,
}) {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const done = Math.max(0, completed);
  const remaining = Math.max(0, total - done);
  if (remaining === 0) return 0;

  const elapsedSec = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs / 1000 : 0;
  const baseRate =
    typeof secPerCueHint === 'number' && Number.isFinite(secPerCueHint) && secPerCueHint > 0
      ? secPerCueHint
      : INITIAL_SECONDS_PER_CUE;

  const initialTotalSec = Math.max(
    8,
    Math.round(total * baseRate + Math.max(1, batchCount) * INITIAL_OVERHEAD_PER_BATCH_SEC),
  );

  if (done === 0) {
    return Math.max(2, Math.round(initialTotalSec - elapsedSec));
  }

  // Cộng 10% biên an toàn để người dùng không phải chờ thêm sau khi đồng hồ về 0
  const measuredRate = (elapsedSec / done) * 1.1;
  const weight = Math.min(0.85, done / total + 0.35);
  const blendedRate = weight * measuredRate + (1 - weight) * baseRate;
  return Math.max(1, Math.round(remaining * blendedRate));
}

/**
 * Định dạng số giây ước tính sang chuỗi tiếng Việt dễ hiểu (vd `~15 giây`, `~1 phút 20 giây`).
 * @param {number} seconds
 * @returns {string}
 */
export function formatEtaVietnamese(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'vài giây nữa';
  const rounded = Math.max(1, Math.round(seconds));
  if (rounded < 60) {
    return `~${rounded} giây`;
  }
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return secs > 0 ? `~${mins} phút ${secs} giây` : `~${mins} phút`;
}

/**
 * Kiểm tra model Gemini có hỗ trợ `thinkingConfig.thinkingLevel` (dòng Gemini 3 / 4) hay không.
 * @param {string} model
 * @returns {boolean}
 */
export function supportsGeminiThinkingLevel(model) {
  return typeof model === 'string' && /^gemini-(?:[3-9]|\d{2,})(?:[.-]|$)/i.test(model);
}

/**
 * Tạo chuỗi model dự phòng khi model Gemini chính bị quá tải (HTTP 503/429).
 * @param {string} primaryModel
 * @returns {string[]}
 */
export function buildGeminiFallbackChain(primaryModel) {
  const chain = [primaryModel];
  for (const fallback of GEMINI_FALLBACK_ORDER) {
    if (!chain.includes(fallback)) {
      chain.push(fallback);
    }
  }
  return chain;
}

/**
 * Xác định nhà cung cấp AI từ tham số truyền vào (`provider`, `model`, hoặc mock `client`).
 * @param {{ provider?: string, model?: string, client?: any }} params
 * @returns {'gemini' | 'claude'}
 */
export function resolveProvider({ provider, model, client } = {}) {
  if (provider === PROVIDERS.CLAUDE || provider === PROVIDERS.GEMINI) {
    return provider;
  }
  if (typeof model === 'string' && CLAUDE_MODELS.includes(model)) {
    return PROVIDERS.CLAUDE;
  }
  if (typeof model === 'string' && /^gemini-/i.test(model.replace(/^models\//, ''))) {
    return PROVIDERS.GEMINI;
  }
  if (client) {
    return PROVIDERS.CLAUDE;
  }
  return DEFAULT_PROVIDER;
}

/**
 * Chia danh sách câu thành các nhóm `batchSize` câu, mỗi nhóm từ thứ 2 trở đi
 * đính kèm tối đa `contextSize` câu cuối của nhóm trước làm ngữ cảnh.
 * @param {Array<{ id: number, en: string }>} cues
 * @param {number} [batchSize=120]
 * @param {number} [contextSize=5]
 * @returns {Array<{ cues: Array<{ id: number, en: string }>, contextCues: Array<{ id: number, en: string }> }>}
 */
export function splitBatches(cues, batchSize = DEFAULT_CLAUDE_BATCH_SIZE, contextSize = DEFAULT_CONTEXT_SIZE) {
  if (!Array.isArray(cues) || cues.length === 0) {
    return [];
  }

  const size = Math.max(1, batchSize);
  const ctxSize = Math.max(0, contextSize);
  const batches = [];

  for (let offset = 0; offset < cues.length; offset += size) {
    const chunk = cues.slice(offset, offset + size);
    const contextCues =
      offset > 0 && ctxSize > 0
        ? cues.slice(Math.max(0, offset - ctxSize), offset)
        : [];
    batches.push({ cues: chunk, contextCues });
  }

  return batches;
}

/**
 * Đổi lỗi từ Gemini / Claude API hoặc mạng sang thông báo tiếng Việt rõ ràng (không lộ API key).
 * @param {unknown} error
 * @param {'gemini' | 'claude'} [provider='gemini']
 * @returns {string}
 */
export function formatTranslatorError(error, provider = DEFAULT_PROVIDER) {
  const status = typeof error === 'object' && error !== null ? error.status : undefined;
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');
  const lower = rawMessage.toLowerCase();
  const providerName = provider === PROVIDERS.CLAUDE ? 'Claude' : 'Gemini';

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('authentication') ||
    lower.includes('invalid x-api-key') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied')
  ) {
    return `API key ${providerName} không hợp lệ (lỗi ${status ?? 401}). Vui lòng mở trang Cài đặt để kiểm tra lại key.`;
  }

  if (
    status === 402 ||
    lower.includes('credit balance') ||
    lower.includes('insufficient') ||
    lower.includes('billing')
  ) {
    return provider === PROVIDERS.CLAUDE
      ? 'Tài khoản Anthropic đã hết credit. Vui lòng nạp thêm số dư tại console.anthropic.com.'
      : 'Tài khoản Google AI chưa kích hoạt thanh toán hoặc đã hết hạn mức. Vui lòng kiểm tra tại aistudio.google.com.';
  }

  if (
    status === 429 ||
    lower.includes('rate_limit') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota')
  ) {
    return provider === PROVIDERS.GEMINI
      ? 'Gemini API đã chạm giới hạn lượt gọi / hạn mức miễn phí (lỗi 429). Vui lòng đợi 1 phút hoặc chuyển sang model Flash-Lite.'
      : 'Claude API đang giới hạn tốc độ gọi (lỗi 429). Vui lòng thử lại sau ít phút.';
  }

  if (status === 404 || lower.includes('not_found') || lower.includes('is not found')) {
    return provider === PROVIDERS.GEMINI
      ? 'Không tìm thấy model Gemini đã chọn (lỗi 404). Hãy mở trang Cài đặt → bấm "Tải danh sách model từ key" để chọn model đang mở cho key của bạn.'
      : 'Không tìm thấy model Claude đã chọn (lỗi 404). Hãy kiểm tra lại mục Model trong trang Cài đặt.';
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('connection') ||
    lower.includes('enotfound') ||
    lower.includes('econnreset') ||
    lower.includes('timeout')
  ) {
    return `Lỗi kết nối mạng tới ${providerName} API. Vui lòng kiểm tra kết nối Internet rồi thử lại.`;
  }

  if (status && status >= 500) {
    return `Máy chủ ${providerName} API đang quá tải tạm thời (HTTP ${status}) dù đã thử lại. Vui lòng đợi vài giây rồi bấm "Dịch lại bài này".`;
  }

  return `Lỗi khi dịch bằng ${providerName}: ${rawMessage || 'không rõ nguyên nhân'}.`;
}

/**
 * Khởi tạo Anthropic SDK client chạy trực tiếp trong trình duyệt / service worker.
 * @param {string} apiKey
 */
export function createAnthropicClient(apiKey) {
  return new Anthropic({
    apiKey,
    dangerouslyAllowBrowser: true,
  });
}

/**
 * Đọc mảng `items` từ phản hồi `finalMessage` của Claude (hỗ trợ cả `parsed_output` và `content[].text`).
 * @param {any} message
 * @returns {Array<{ id: number, vi: string }>}
 */
export function extractTranslationItems(message) {
  if (message?.parsed_output && Array.isArray(message.parsed_output.items)) {
    return message.parsed_output.items;
  }

  const textBlock = Array.isArray(message?.content)
    ? message.content.find((block) => block?.type === 'text' && typeof block.text === 'string')
    : null;

  if (!textBlock) {
    throw new Error('Claude không trả về nội dung văn bản hợp lệ.');
  }

  return parseItemsJson(textBlock.text, 'Claude');
}

/**
 * Đọc mảng `items` từ phản hồi JSON của Gemini `generateContent`.
 * Bỏ qua phần `thought: true` (nếu model thinking trả kèm).
 * @param {any} responseJson
 * @returns {Array<{ id: number, vi: string }>}
 */
export function extractGeminiTranslationItems(responseJson) {
  const candidate = responseJson?.candidates?.[0];
  const parts = candidate?.content?.parts;

  if (!Array.isArray(parts) || parts.length === 0) {
    const blockReason = responseJson?.promptFeedback?.blockReason || candidate?.finishReason;
    throw new Error(
      blockReason
        ? `Gemini không trả về bản dịch (lý do: ${blockReason}).`
        : 'Gemini không trả về nội dung văn bản hợp lệ.',
    );
  }

  const text = parts
    .filter((part) => typeof part?.text === 'string' && !part.thought)
    .map((part) => part.text)
    .join('')
    .trim();

  if (!text) {
    throw new Error('Gemini trả về phản hồi rỗng.');
  }

  return parseItemsJson(text, 'Gemini');
}

function parseItemsJson(rawText, providerName) {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error(`Không đọc được JSON bản dịch từ phản hồi của ${providerName}.`);
  }

  if (!parsed || !Array.isArray(parsed.items)) {
    throw new Error(`Dữ liệu bản dịch từ ${providerName} thiếu mảng \`items\`.`);
  }

  return parsed.items;
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Gọi Claude một lượt bằng streaming + structured outputs (`output_config.format`).
 */
async function callClaudeBatch({ client, model, systemPrompt, userPrompt, expectedCount }) {
  const maxTokens = Math.min(16384, Math.max(1024, expectedCount * 110));

  try {
    const stream = client.messages.stream({
      model,
      max_tokens: maxTokens,
      system: [
        {
          type: 'text',
          text: systemPrompt,
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [
        {
          role: 'user',
          content: userPrompt,
        },
      ],
      output_config: {
        format: {
          type: 'json_schema',
          schema: TRANSLATION_OUTPUT_SCHEMA,
        },
      },
    });

    const finalMessage = await stream.finalMessage();
    return extractTranslationItems(finalMessage);
  } catch (error) {
    const formatted = formatTranslatorError(error, PROVIDERS.CLAUDE);
    const wrapped = new Error(formatted);
    wrapped.cause = error;
    throw wrapped;
  }
}

/**
 * Gọi 1 lượt Gemini REST API (không retry).
 */
async function callGeminiSingleAttempt({
  apiKey,
  model,
  systemPrompt,
  userPrompt,
  expectedCount,
  fetchImpl,
}) {
  const maxOutputTokens = Math.min(65536, Math.max(4096, expectedCount * 180));
  const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;

  const generationConfig = {
    maxOutputTokens,
    responseMimeType: 'application/json',
    responseSchema: GEMINI_TRANSLATION_SCHEMA,
  };

  if (supportsGeminiThinkingLevel(model)) {
    generationConfig.thinkingConfig = { thinkingLevel: 'low' };
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), GEMINI_REQUEST_TIMEOUT_MS) : null;

  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: controller?.signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig,
      }),
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw Object.assign(new Error('Gemini phản hồi quá lâu (timeout 45s).'), { status: 504 });
    }
    throw err;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const apiErr = Object.assign(
      new Error(body?.error?.message || `HTTP ${response.status}`),
      { status: response.status },
    );
    throw apiErr;
  }

  return extractGeminiTranslationItems(body);
}

/**
 * Sắp xếp danh sách model lấy từ `listGeminiModels` ưu tiên các model Flash/Lite nhanh, ít 503 nhất.
 * @param {Array<{ id: string }>} liveModels
 * @returns {string[]}
 */
function rankLiveFallbackModels(liveModels) {
  const score = (id) => {
    const lower = id.toLowerCase();
    let pts = 0;
    if (lower.includes('flash-lite')) pts += 40;
    else if (lower.includes('flash')) pts += 35;
    else if (lower.includes('hydrogen')) pts += 25;
    else if (lower.includes('neon') || lower.includes('pro')) pts += 15;
    if (lower.includes('preview') || lower.includes('exp')) pts -= 10;
    if (lower.includes('latest')) pts -= 5;
    return pts;
  };

  return [...liveModels]
    .sort((a, b) => score(b.id) - score(a.id) || b.id.localeCompare(a.id, 'en', { numeric: true }))
    .map((m) => m.id);
}

/**
 * Gọi Gemini REST API có tự động thử lại khi gặp lỗi tạm thời (503/500/429),
 * tự dò danh sách model thật đang mở cho API key qua `GET /v1beta/models`,
 * và tự chuyển dự phòng ngay nếu model chính tiếp tục quá tải.
 */
async function callGeminiBatch({
  apiKey,
  model,
  systemPrompt,
  userPrompt,
  expectedCount,
  fetchImpl = fetch,
  sleepImpl = defaultSleep,
  maxTransientRetries = DEFAULT_TRANSIENT_RETRIES,
  enableFallback = true,
  onStatus,
}) {
  const triedModels = new Set();
  const attemptTrace = [];
  const queue = enableFallback ? buildGeminiFallbackChain(model) : [model];
  let discoveredLive = false;
  let lastError = null;
  let idx = 0;

  while (idx < queue.length && triedModels.size < 6) {
    const candidateModel = queue[idx];
    idx += 1;

    if (triedModels.has(candidateModel)) continue;
    triedModels.add(candidateModel);

    const isPrimary = triedModels.size === 1;
    const retriesForModel = isPrimary ? maxTransientRetries : 0;

    if (!isPrimary) {
      console.warn(`[UdemyVi] ${model} đang bận, tự chuyển dự phòng sang ${candidateModel}…`);
      onStatus?.('Đang tải dữ liệu…');
    }

    let modelFailedStatus = null;
    for (let attempt = 0; attempt <= retriesForModel; attempt += 1) {
      try {
        const items = await callGeminiSingleAttempt({
          apiKey,
          model: candidateModel,
          systemPrompt,
          userPrompt,
          expectedCount,
          fetchImpl,
        });
        return { items, modelUsed: candidateModel };
      } catch (error) {
        lastError = error;
        const status = typeof error === 'object' && error !== null ? error.status : undefined;
        modelFailedStatus = status ?? 'err';

        // Lỗi xác thực / thanh toán: dừng ngay không retry hay fallback
        if (status === 400 || status === 401 || status === 402 || status === 403) {
          const wrapped = new Error(formatTranslatorError(error, PROVIDERS.GEMINI));
          wrapped.cause = error;
          throw wrapped;
        }

        const canRetrySameModel =
          RETRYABLE_HTTP_STATUSES.has(status) && attempt < retriesForModel;
        if (canRetrySameModel) {
          const delayMs = 800 * 2 ** attempt + Math.floor(Math.random() * 250);
          console.warn(
            `[UdemyVi] Gemini (${candidateModel}) tạm bận (${status}), tự thử lại ${attempt + 1}/${retriesForModel}…`,
          );
          onStatus?.('Đang tải dữ liệu…');
          await sleepImpl(delayMs);
          continue;
        }

        break;
      }
    }

    attemptTrace.push(`${candidateModel}[${modelFailedStatus}]`);

    if (!enableFallback || !FALLBACK_HTTP_STATUSES.has(modelFailedStatus)) {
      break;
    }

    // Khi model chính thất bại vì 503/404/429, gọi GET /v1beta/models để ưu tiên các model THẬT đang mở trên key
    if (!discoveredLive) {
      discoveredLive = true;
      try {
        const liveModels = await listGeminiModels({ apiKey, fetchImpl });
        const rankedLive = rankLiveFallbackModels(liveModels).filter((id) => !triedModels.has(id));
        if (rankedLive.length > 0) {
          queue.splice(idx, 0, ...rankedLive);
        }
      } catch {
        // Nếu không gọi được listGeminiModels thì tiếp tục dùng danh sách dự phòng tĩnh trong queue
      }
    }
  }

  const baseMessage = formatTranslatorError(lastError, PROVIDERS.GEMINI);
  const traceNote =
    attemptTrace.length > 1 ? ` (Đã thử: ${attemptTrace.join(', ')})` : '';
  const wrapped = new Error(`${baseMessage}${traceNote}`);
  wrapped.cause = lastError;
  throw wrapped;
}

/**
 * Dịch danh sách câu sang tiếng Việt bằng Gemini (mặc định) hoặc Claude theo bảng thuật ngữ.
 * Tự chia nhóm câu (kèm 5 câu cuối nhóm trước), tự thử lại khi gặp HTTP 503/429,
 * và tự dịch bù tối đa 2 lần nếu thiếu `id`.
 * @param {{
 *   cues: Array<{ id: number, en: string }>,
 *   glossary?: Array<{ en: string, keep: boolean, vi_note?: string, vi?: string }>,
 *   courseTitle?: string,
 *   lectureTitle?: string,
 *   provider?: 'gemini' | 'claude',
 *   model?: string,
 *   apiKey?: string,
 *   onProgress?: (progress: { completed: number, total: number, percent: number, message?: string }) => void,
 *   client?: any,
 *   fetchImpl?: typeof fetch,
 *   sleepImpl?: (ms: number) => Promise<void>,
 *   batchSize?: number,
 *   contextSize?: number,
 *   maxMissingRetries?: number,
 *   maxTransientRetries?: number,
 *   enableFallback?: boolean
 * }} params
 * @returns {Promise<Array<{ id: number, vi: string }>>}
 */
export async function translateCues({
  cues,
  glossary = [],
  courseTitle = '',
  lectureTitle = '',
  provider,
  model,
  apiKey,
  onProgress,
  client,
  fetchImpl = fetch,
  sleepImpl = defaultSleep,
  batchSize,
  contextSize = DEFAULT_CONTEXT_SIZE,
  maxMissingRetries = DEFAULT_MAX_MISSING_RETRIES,
  maxTransientRetries = DEFAULT_TRANSIENT_RETRIES,
  enableFallback = true,
  secPerCueHint,
}) {
  if (!Array.isArray(cues) || cues.length === 0) {
    return [];
  }

  const activeProvider = resolveProvider({ provider, model, client });
  let activeModel = normalizeModelForProvider(activeProvider, model);
  const effectiveBatchSize =
    typeof batchSize === 'number' && batchSize > 0
      ? batchSize
      : activeProvider === PROVIDERS.GEMINI
        ? DEFAULT_GEMINI_BATCH_SIZE
        : DEFAULT_CLAUDE_BATCH_SIZE;

  let claudeClient = null;
  const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : '';

  if (activeProvider === PROVIDERS.CLAUDE) {
    claudeClient = client ?? (() => {
      if (!trimmedKey) {
        throw new Error('Chưa nhập API key Claude. Vui lòng mở trang Cài đặt để thêm key.');
      }
      return createAnthropicClient(trimmedKey);
    })();
  } else if (!trimmedKey) {
    throw new Error('Chưa nhập API key Gemini. Vui lòng mở trang Cài đặt để thêm key.');
  }

  const systemPrompt = buildSystemPrompt(glossary);
  const batches = splitBatches(cues, effectiveBatchSize, contextSize);

  /** @type {Map<number, string>} */
  const translatedById = new Map();
  const total = cues.length;
  const startedAt = Date.now();

  const emitProgress = (message) => {
    const completed = Math.min(total, translatedById.size);
    const percent = Math.round((completed / total) * 100);
    const etaSeconds = estimateRemainingSeconds({
      completed,
      total,
      elapsedMs: Date.now() - startedAt,
      batchCount: batches.length,
      secPerCueHint,
    });
    const payload = { completed, total, percent, etaSeconds };
    if (message) payload.message = message;
    onProgress?.(payload);
  };

  const runBatch = async ({ userPrompt, expectedCount }) => {
    if (activeProvider === PROVIDERS.CLAUDE) {
      return callClaudeBatch({
        client: claudeClient,
        model: activeModel,
        systemPrompt,
        userPrompt,
        expectedCount,
      });
    }
    const { items, modelUsed } = await callGeminiBatch({
      apiKey: trimmedKey,
      model: activeModel,
      systemPrompt,
      userPrompt,
      expectedCount,
      fetchImpl,
      sleepImpl,
      maxTransientRetries,
      enableFallback,
      onStatus: (message) => emitProgress(message),
    });
    // Ghi nhớ model dự phòng đang chạy ổn cho các batch tiếp theo trong cùng bài
    activeModel = modelUsed;
    return items;
  };

  emitProgress();

  for (const batch of batches) {
    const expectedIds = new Set(batch.cues.map((c) => c.id));
    const userPrompt = buildUserPrompt({
      courseTitle,
      lectureTitle,
      cues: batch.cues,
      contextCues: batch.contextCues,
    });

    const items = await runBatch({
      userPrompt,
      expectedCount: batch.cues.length,
    });

    for (const item of items) {
      if (
        item &&
        typeof item.id === 'number' &&
        expectedIds.has(item.id) &&
        typeof item.vi === 'string' &&
        item.vi.trim().length > 0
      ) {
        translatedById.set(item.id, item.vi.trim());
      }
    }

    emitProgress();
  }

  for (let attempt = 1; attempt <= maxMissingRetries; attempt += 1) {
    const missingCues = cues.filter((c) => !translatedById.has(c.id));
    if (missingCues.length === 0) {
      break;
    }

    const expectedMissingIds = new Set(missingCues.map((c) => c.id));
    const retryPrompt = buildUserPrompt({
      courseTitle,
      lectureTitle,
      cues: missingCues,
    });

    const retryItems = await runBatch({
      userPrompt: retryPrompt,
      expectedCount: missingCues.length,
    });

    for (const item of retryItems) {
      if (
        item &&
        typeof item.id === 'number' &&
        expectedMissingIds.has(item.id) &&
        typeof item.vi === 'string' &&
        item.vi.trim().length > 0
      ) {
        translatedById.set(item.id, item.vi.trim());
      }
    }

    emitProgress();
  }

  const stillMissing = cues.filter((c) => !translatedById.has(c.id));
  if (stillMissing.length > 0) {
    const providerLabel = activeProvider === PROVIDERS.CLAUDE ? 'Claude' : 'Gemini';
    throw new Error(
      `Bản dịch từ ${providerLabel} vẫn thiếu ${stillMissing.length} câu sau ${maxMissingRetries} lần thử lại.`,
    );
  }

  return cues.map((cue) => ({
    id: cue.id,
    vi: translatedById.get(cue.id),
  }));
}

/**
 * Gửi một yêu cầu cực ngắn để kiểm tra API key và model từ trang Cài đặt.
 * Có tự thử lại 1 lần nếu Gemini trả HTTP 503 tạm thời.
 * @param {{ provider?: 'gemini' | 'claude', apiKey: string, model?: string, client?: any, fetchImpl?: typeof fetch, sleepImpl?: (ms: number) => Promise<void> }} params
 * @returns {Promise<{ ok: true, provider: 'gemini' | 'claude', model: string }>}
 */
export async function testApiKey({
  provider,
  apiKey,
  model,
  client,
  fetchImpl = fetch,
  sleepImpl = defaultSleep,
}) {
  const activeProvider = resolveProvider({ provider, model, client });
  let activeModel = normalizeModelForProvider(activeProvider, model);

  const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!client && !trimmedKey) {
    throw new Error('Vui lòng nhập API key trước khi kiểm tra.');
  }

  if (activeProvider === PROVIDERS.CLAUDE) {
    const activeClient = client ?? createAnthropicClient(trimmedKey);
    try {
      const stream = activeClient.messages.stream({
        model: activeModel,
        max_tokens: 16,
        messages: [{ role: 'user', content: 'Trả lời đúng 1 chữ: OK' }],
      });
      await stream.finalMessage();
      return { ok: true, provider: PROVIDERS.CLAUDE, model: activeModel };
    } catch (error) {
      throw new Error(formatTranslatorError(error, PROVIDERS.CLAUDE));
    }
  }

  const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(activeModel)}:generateContent`;
  const generationConfig = { maxOutputTokens: 256 };
  if (supportsGeminiThinkingLevel(activeModel)) {
    generationConfig.thinkingConfig = { thinkingLevel: 'low' };
  }

  let lastError = null;
  for (let attempt = 0; attempt <= 1; attempt += 1) {
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': trimmedKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: 'Trả lời đúng 1 chữ: OK' }],
            },
          ],
          generationConfig,
        }),
      });

      const body = await response.json().catch(() => null);
      if (!response.ok) {
        const apiErr = Object.assign(
          new Error(body?.error?.message || `HTTP ${response.status}`),
          { status: response.status },
        );
        if (RETRYABLE_HTTP_STATUSES.has(response.status) && attempt === 0) {
          lastError = apiErr;
          await sleepImpl(1500);
          continue;
        }
        throw apiErr;
      }

      if (!Array.isArray(body?.candidates) || body.candidates.length === 0) {
        throw new Error('Gemini không trả về phản hồi hợp lệ.');
      }

      return { ok: true, provider: PROVIDERS.GEMINI, model: activeModel };
    } catch (error) {
      lastError = error;
      const status = typeof error === 'object' && error !== null ? error.status : undefined;
      if (RETRYABLE_HTTP_STATUSES.has(status) && attempt === 0) {
        await sleepImpl(1500);
        continue;
      }
      throw new Error(formatTranslatorError(error, PROVIDERS.GEMINI));
    }
  }

  throw new Error(formatTranslatorError(lastError, PROVIDERS.GEMINI));
}

const EXCLUDED_GEMINI_MODEL_RE = /(?:embedding|imagen|veo|tts|audio|image|robotics|computer-use|aqa|bisociate)/i;

/**
 * Gọi endpoint `GET /v1beta/models` của Google để lấy danh sách model Gemini thật
 * đang mở cho API key của người dùng (lọc những model hỗ trợ `generateContent` cho văn bản).
 * @param {{ apiKey: string, fetchImpl?: typeof fetch }} params
 * @returns {Promise<Array<{ id: string, displayName: string }>>}
 */
export async function listGeminiModels({ apiKey, fetchImpl = fetch }) {
  const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!trimmedKey) {
    throw new Error('Vui lòng nhập Gemini API key trước khi tải danh sách model.');
  }

  const endpoint = `${GEMINI_API_BASE}?pageSize=100`;
  try {
    const response = await fetchImpl(endpoint, {
      method: 'GET',
      headers: {
        'x-goog-api-key': trimmedKey,
      },
    });

    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const apiErr = Object.assign(
        new Error(body?.error?.message || `HTTP ${response.status}`),
        { status: response.status },
      );
      throw apiErr;
    }

    const models = Array.isArray(body?.models) ? body.models : [];
    const eligible = models
      .filter((m) => {
        if (!m || typeof m.name !== 'string') return false;
        const id = m.name.replace(/^models\//, '');
        if (!/^gemini-/i.test(id)) return false;
        if (EXCLUDED_GEMINI_MODEL_RE.test(id)) return false;
        const methods = Array.isArray(m.supportedGenerationMethods)
          ? m.supportedGenerationMethods
          : [];
        return methods.includes('generateContent');
      })
      .map((m) => ({
        id: m.name.replace(/^models\//, ''),
        displayName: typeof m.displayName === 'string' && m.displayName.trim()
          ? m.displayName.trim()
          : m.name.replace(/^models\//, ''),
      }));

    eligible.sort((a, b) => b.id.localeCompare(a.id, 'en', { numeric: true }));
    return eligible;
  } catch (error) {
    throw new Error(formatTranslatorError(error, PROVIDERS.GEMINI));
  }
}
