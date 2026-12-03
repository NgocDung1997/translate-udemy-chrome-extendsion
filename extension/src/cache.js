const DB_NAME = 'udemy_vi_cache';
const DB_VERSION = 1;
const STORE_NAME = 'translations';

/**
 * Tạo khóa cache chuẩn theo spec: `${lectureId}:${captionHash}:${glossaryVersion}:${model}`.
 * @param {{ lectureId: string | number, captionHash: string, glossaryVersion: string, model: string }} params
 * @returns {string}
 */
export function buildCacheKey({ lectureId, captionHash, glossaryVersion, model }) {
  return `${String(lectureId)}:${captionHash}:${glossaryVersion}:${model}`;
}

/**
 * Băm nội dung phụ đề bằng SHA-256 (crypto.subtle) trả về chuỗi hex 64 ký tự.
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function hashCaption(text) {
  const input = typeof text === 'string' ? text : '';
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Chuẩn hóa bản ghi trước khi lưu để đảm bảo KHÔNG lưu URL `.vtt` có chữ ký.
 * @param {string} key
 * @param {{ courseId?: string | number, lectureId?: string | number, lectureTitle?: string, cues: Array<{ id: number, start: number, end: number, en: string, vi?: string }>, createdAt?: number }} entry
 */
function sanitizeEntry(key, entry) {
  return {
    key,
    courseId: entry.courseId ?? null,
    lectureId: entry.lectureId ?? key.split(':')[0] ?? null,
    lectureTitle: entry.lectureTitle ?? '',
    cues: Array.isArray(entry.cues)
      ? entry.cues.map((cue) => ({
          id: cue.id,
          start: cue.start,
          end: cue.end,
          en: cue.en,
          vi: cue.vi ?? '',
        }))
      : [],
    createdAt: typeof entry.createdAt === 'number' ? entry.createdAt : Date.now(),
  };
}

/**
 * Chuyển IDBRequest thành Promise.
 * @template T
 * @param {IDBRequest<T>} request
 * @returns {Promise<T>}
 */
function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Lỗi thao tác IndexedDB.'));
  });
}

/**
 * Tạo đối tượng cache làm việc với IndexedDB (cho phép truyền `idbFactory` khi unit test).
 * @param {IDBFactory} [idbFactory]
 */
export function createTranslationCache(idbFactory) {
  /** @type {Promise<IDBDatabase> | null} */
  let dbPromise = null;

  function openDb() {
    const factory = idbFactory ?? globalThis.indexedDB;
    if (!factory) {
      return Promise.reject(new Error('Trình duyệt không hỗ trợ IndexedDB.'));
    }

    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const request = factory.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => {
          dbPromise = null;
          reject(request.error ?? new Error('Không mở được IndexedDB cache.'));
        };
      });
    }

    return dbPromise;
  }

  /**
   * Đọc bản dịch theo khóa cache.
   * @param {string} key
   * @returns {Promise<{ courseId: string | number | null, lectureId: string | number | null, lectureTitle: string, cues: Array<{ id: number, start: number, end: number, en: string, vi: string }>, createdAt: number } | null>}
   */
  async function get(key) {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const result = await requestToPromise(store.get(key));
    return result ?? null;
  }

  /**
   * Lưu bản dịch vào IndexedDB (tự loại bỏ mọi trường không cần thiết như URL `.vtt`).
   * @param {string} key
   * @param {{ courseId?: string | number, lectureId?: string | number, lectureTitle?: string, cues: Array<{ id: number, start: number, end: number, en: string, vi?: string }>, createdAt?: number }} value
   * @returns {Promise<void>}
   */
  async function put(key, value) {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    await requestToPromise(store.put(sanitizeEntry(key, value)));
  }

  /**
   * Xóa một bản ghi cache theo khóa.
   * @param {string} key
   * @returns {Promise<void>}
   */
  async function del(key) {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    await requestToPromise(store.delete(key));
  }

  /**
   * Xóa mọi bản dịch đã lưu của một `lectureId` (dùng cho nút "Dịch lại bài này").
   * @param {string | number} lectureId
   * @returns {Promise<number>} Số bản ghi đã xóa
   */
  async function deleteByLectureId(lectureId) {
    const prefix = `${String(lectureId)}:`;
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const keys = await requestToPromise(store.getAllKeys());
    const matching = keys.filter((k) => typeof k === 'string' && k.startsWith(prefix));

    for (const key of matching) {
      await requestToPromise(store.delete(key));
    }

    return matching.length;
  }

  /**
   * Xóa toàn bộ cache bản dịch.
   * @returns {Promise<void>}
   */
  async function clearAll() {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    await requestToPromise(store.clear());
  }

  /**
   * Ước lượng dung lượng cache đang lưu (số bài và tổng số byte UTF-8).
   * @returns {Promise<{ count: number, bytes: number }>}
   */
  async function sizeEstimate() {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const entries = await requestToPromise(store.getAll());
    const encoder = new TextEncoder();

    let bytes = 0;
    for (const entry of entries) {
      bytes += encoder.encode(JSON.stringify(entry)).byteLength;
    }

    return {
      count: entries.length,
      bytes,
    };
  }

  return {
    get,
    put,
    delete: del,
    deleteByLectureId,
    clearAll,
    sizeEstimate,
  };
}

export const translationCache = createTranslationCache();
export const get = (...args) => translationCache.get(...args);
export const put = (...args) => translationCache.put(...args);
export const remove = (...args) => translationCache.delete(...args);
export const deleteByLectureId = (...args) => translationCache.deleteByLectureId(...args);
export const clearAll = (...args) => translationCache.clearAll(...args);
export const sizeEstimate = (...args) => translationCache.sizeEstimate(...args);
