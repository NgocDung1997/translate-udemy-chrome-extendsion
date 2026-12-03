import { parseVtt, mergeSentences } from './vtt.js';
import { buildGlossary, glossaryVersion } from './glossary.js';
import { listGeminiModels, testApiKey, translateCues } from './translator.js';
import {
  buildCacheKey,
  clearAll,
  deleteByLectureId,
  get as cacheGet,
  hashCaption,
  put as cachePut,
  sizeEstimate,
} from './cache.js';
import { getActiveApiKey, loadSettings } from './settings.js';

/**
 * Danh sách toàn bộ loại message giữa content/options và background service worker.
 * Quy ước: UPPER_SNAKE_CASE.
 */
export const MESSAGE_TYPES = Object.freeze({
  PING: 'PING',
  FETCH_VTT: 'FETCH_VTT',
  LOAD_LECTURE: 'LOAD_LECTURE',
  RETRANSLATE_LECTURE: 'RETRANSLATE_LECTURE',
  TRANSLATION_PROGRESS: 'TRANSLATION_PROGRESS',
  TEST_API_KEY: 'TEST_API_KEY',
  LIST_GEMINI_MODELS: 'LIST_GEMINI_MODELS',
  GET_CACHE_STATS: 'GET_CACHE_STATS',
  CLEAR_CACHE: 'CLEAR_CACHE',
  OPEN_OPTIONS: 'OPEN_OPTIONS',
});

/** @type {Map<string, Promise<any>>} */
const inFlightTranslations = new Map();

const ETA_STATS_KEY = 'udemyViEtaStats';

async function loadSecPerCueHint(modelKey) {
  try {
    const data = await globalThis.chrome?.storage?.local?.get(ETA_STATS_KEY);
    const val = data?.[ETA_STATS_KEY]?.[modelKey];
    return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : undefined;
  } catch {
    return undefined;
  }
}

async function recordSecPerCue(modelKey, cuesCount, elapsedMs) {
  if (!cuesCount || cuesCount < 5 || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return;
  try {
    const storage = globalThis.chrome?.storage?.local;
    if (!storage) return;
    // Cộng 15% biên an toàn vào tốc độ trung bình lưu lại để ETA sau này luôn đủ rộng
    const measured = Math.min(1.5, Math.max(0.12, (elapsedMs / 1000 / cuesCount) * 1.15));
    const data = await storage.get(ETA_STATS_KEY);
    const stats = data?.[ETA_STATS_KEY] && typeof data[ETA_STATS_KEY] === 'object'
      ? { ...data[ETA_STATS_KEY] }
      : {};
    const prev = typeof stats[modelKey] === 'number' ? stats[modelKey] : measured;
    stats[modelKey] = Math.round((0.65 * measured + 0.35 * prev) * 1000) / 1000;
    await storage.set({ [ETA_STATS_KEY]: stats });
  } catch {
    // Bỏ qua nếu không lưu được thống kê tốc độ
  }
}

/**
 * Tải nội dung file `.vtt` từ `*.udemycdn.com` trong service worker (tránh CORS).
 * Không log URL đầy đủ vì URL có chữ ký CloudFront.
 * @param {string} captionUrl
 * @param {typeof fetch} [fetchImpl=fetch]
 * @returns {Promise<string>}
 */
export async function fetchVttText(captionUrl, fetchImpl = fetch) {
  if (typeof captionUrl !== 'string' || !captionUrl.startsWith('https://')) {
    throw new Error('Đường dẫn file phụ đề .vtt không hợp lệ.');
  }

  const response = await fetchImpl(captionUrl);
  if (!response.ok) {
    throw new Error(`Không tải được file phụ đề .vtt (HTTP ${response.status}).`);
  }

  return response.text();
}

/**
 * Điều phối toàn bộ luồng xử lý một bài học:
 * Tải .vtt → đọc/ghép câu → băm SHA-256 → kiểm tra cache → dịch bằng Claude → lưu cache.
 * @param {{
 *   captionUrl: string,
 *   courseId: number | string,
 *   courseTitle?: string,
 *   lectureId: string | number,
 *   lectureTitle?: string,
 *   forceRetranslate?: boolean
 * }} payload
 * @param {{
 *   onProgress?: (progress: { completed: number, total: number, percent: number }) => void,
 *   fetchImpl?: typeof fetch,
 *   settingsOverride?: any
 * }} [deps]
 */
export async function loadOrTranslateLecture(payload, deps = {}) {
  const {
    captionUrl,
    courseId,
    courseTitle = '',
    lectureId,
    lectureTitle = '',
    forceRetranslate = false,
  } = payload ?? {};

  if (!captionUrl || !lectureId) {
    throw new Error('Thiếu thông tin bài học hoặc phụ đề để dịch.');
  }

  if (forceRetranslate) {
    await deleteByLectureId(lectureId);
  }

  const vttText = await fetchVttText(captionUrl, deps.fetchImpl ?? fetch);
  const rawCues = parseVtt(vttText);
  const mergedCues = mergeSentences(rawCues);

  if (mergedCues.length === 0) {
    return {
      cues: [],
      fromCache: false,
      model: '',
    };
  }

  const settings = deps.settingsOverride ?? (await loadSettings());
  const enabledTopics = settings.glossaryAutoDetect ? undefined : settings.enabledTopics;
  const glossary = buildGlossary(courseTitle, enabledTopics);
  const gVersion = glossaryVersion(glossary);
  const captionHash = await hashCaption(vttText);
  const cacheKey = buildCacheKey({
    lectureId,
    captionHash,
    glossaryVersion: gVersion,
    model: settings.model,
  });

  if (!forceRetranslate) {
    const cached = await cacheGet(cacheKey);
    if (cached && Array.isArray(cached.cues) && cached.cues.length > 0) {
      console.log(`[UdemyVi] Đọc bản dịch bài ${lectureId} từ cache (${cached.cues.length} câu).`);
      return {
        cues: cached.cues,
        fromCache: true,
        model: settings.model,
      };
    }
  }

  if (inFlightTranslations.has(cacheKey)) {
    return inFlightTranslations.get(cacheKey);
  }

  const workPromise = (async () => {
    const modelStatKey = `${settings.provider}:${settings.model}`;
    const secPerCueHint = await loadSecPerCueHint(modelStatKey);
    const startedAt = Date.now();

    console.log(
      `[UdemyVi] Dịch bài ${lectureId} (${mergedCues.length} câu) bằng ${settings.provider}/${settings.model}…`,
    );

    const translated = await translateCues({
      cues: mergedCues,
      glossary,
      courseTitle,
      lectureTitle,
      provider: settings.provider,
      model: settings.model,
      apiKey: getActiveApiKey(settings),
      secPerCueHint,
      onProgress: deps.onProgress,
    });

    await recordSecPerCue(modelStatKey, mergedCues.length, Date.now() - startedAt);

    const viById = new Map(translated.map((item) => [item.id, item.vi]));
    const fullCues = mergedCues.map((cue) => ({
      ...cue,
      vi: viById.get(cue.id) ?? '',
    }));

    await cachePut(cacheKey, {
      courseId,
      lectureId,
      lectureTitle,
      cues: fullCues,
      createdAt: Date.now(),
    });

    return {
      cues: fullCues,
      fromCache: false,
      model: settings.model,
    };
  })();

  inFlightTranslations.set(cacheKey, workPromise);
  try {
    return await workPromise;
  } finally {
    inFlightTranslations.delete(cacheKey);
  }
}

/**
 * Xử lý message đồng bộ (hàm thuần cho unit test smoke).
 * @param {unknown} message
 * @returns {{ ok: true, data: unknown } | { ok: false, error: string }}
 */
export function handleMessage(message) {
  if (!message || typeof message !== 'object' || typeof message.type !== 'string') {
    return {
      ok: false,
      error: 'Tin nhắn không hợp lệ.',
    };
  }

  if (message.type === MESSAGE_TYPES.PING) {
    return {
      ok: true,
      data: 'pong',
    };
  }

  return {
    ok: false,
    error: `Không hỗ trợ loại tin nhắn: ${message.type}`,
  };
}

/**
 * Xử lý toàn bộ message bất đồng bộ trong service worker.
 * @param {any} message
 * @param {chrome.runtime.MessageSender} [sender]
 * @returns {Promise<{ ok: true, data: unknown } | { ok: false, error: string }>}
 */
export async function handleAsyncMessage(message, sender) {
  if (!message || typeof message !== 'object' || typeof message.type !== 'string') {
    return { ok: false, error: 'Tin nhắn không hợp lệ.' };
  }

  try {
    switch (message.type) {
      case MESSAGE_TYPES.PING:
        return { ok: true, data: 'pong' };

      case MESSAGE_TYPES.FETCH_VTT: {
        const vttText = await fetchVttText(message.captionUrl);
        return { ok: true, data: { vttText } };
      }

      case MESSAGE_TYPES.LOAD_LECTURE:
      case MESSAGE_TYPES.RETRANSLATE_LECTURE: {
        const tabId = sender?.tab?.id;
        const result = await loadOrTranslateLecture(
          {
            ...message,
            forceRetranslate: message.type === MESSAGE_TYPES.RETRANSLATE_LECTURE,
          },
          {
            onProgress: (progress) => {
              if (typeof tabId === 'number' && globalThis.chrome?.tabs?.sendMessage) {
                chrome.tabs
                  .sendMessage(tabId, {
                    type: MESSAGE_TYPES.TRANSLATION_PROGRESS,
                    lectureId: message.lectureId,
                    ...progress,
                  })
                  .catch(() => {});
              }
            },
          },
        );
        return { ok: true, data: result };
      }

      case MESSAGE_TYPES.TEST_API_KEY: {
        const result = await testApiKey({
          provider: message.provider,
          apiKey: message.apiKey,
          model: message.model,
        });
        return { ok: true, data: result };
      }

      case MESSAGE_TYPES.LIST_GEMINI_MODELS: {
        const models = await listGeminiModels({
          apiKey: message.apiKey,
        });
        return { ok: true, data: { models } };
      }

      case MESSAGE_TYPES.GET_CACHE_STATS: {
        const stats = await sizeEstimate();
        return { ok: true, data: stats };
      }

      case MESSAGE_TYPES.CLEAR_CACHE: {
        await clearAll();
        return { ok: true, data: true };
      }

      case MESSAGE_TYPES.OPEN_OPTIONS: {
        if (globalThis.chrome?.runtime?.openOptionsPage) {
          await chrome.runtime.openOptionsPage();
        }
        return { ok: true, data: true };
      }

      default:
        return { ok: false, error: `Không hỗ trợ loại tin nhắn: ${message.type}` };
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return { ok: false, error: errorMessage };
  }
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === MESSAGE_TYPES.PING) {
      sendResponse(handleMessage(message));
      return false;
    }

    handleAsyncMessage(message, sender).then(sendResponse);
    return true;
  });

  console.log('[UdemyVi] background ready');
}
