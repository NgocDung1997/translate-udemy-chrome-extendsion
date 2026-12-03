import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildCacheKey, createTranslationCache, hashCaption } from '../src/cache.js';

/**
 * Mock IndexedDB trong bộ nhớ (không cần thêm dependency npm ngoài ADR)
 * mô phỏng đúng luồng open / onupgradeneeded / transaction / objectStore.
 */
function createInMemoryIndexedDB() {
  const databases = new Map();

  function makeRequest(executor) {
    const req = {
      result: undefined,
      error: null,
      onsuccess: null,
      onerror: null,
    };
    queueMicrotask(() => {
      try {
        req.result = executor();
        req.onsuccess?.({ target: req });
      } catch (err) {
        req.error = err;
        req.onerror?.({ target: req });
      }
    });
    return req;
  }

  return {
    open(name, version = 1) {
      const req = {
        result: undefined,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };

      queueMicrotask(() => {
        let record = databases.get(name);
        const isUpgrade = !record || version > record.version;

        if (!record) {
          record = {
            version,
            stores: new Map(),
          };
          databases.set(name, record);
        }

        const db = {
          objectStoreNames: {
            contains(storeName) {
              return record.stores.has(storeName);
            },
          },
          createObjectStore(storeName, { keyPath } = {}) {
            const storeData = new Map();
            record.stores.set(storeName, { keyPath, data: storeData });
            return { name: storeName };
          },
          transaction(storeName) {
            const storeInfo = record.stores.get(storeName);
            if (!storeInfo) {
              throw new Error(`Không tìm thấy store: ${storeName}`);
            }
            return {
              objectStore() {
                return {
                  get(key) {
                    return makeRequest(() => storeInfo.data.get(key));
                  },
                  put(value) {
                    return makeRequest(() => {
                      const key = value[storeInfo.keyPath];
                      storeInfo.data.set(key, structuredClone(value));
                      return key;
                    });
                  },
                  delete(key) {
                    return makeRequest(() => {
                      storeInfo.data.delete(key);
                      return undefined;
                    });
                  },
                  clear() {
                    return makeRequest(() => {
                      storeInfo.data.clear();
                      return undefined;
                    });
                  },
                  getAll() {
                    return makeRequest(() =>
                      Array.from(storeInfo.data.values()).map((v) => structuredClone(v)),
                    );
                  },
                  getAllKeys() {
                    return makeRequest(() => Array.from(storeInfo.data.keys()));
                  },
                };
              },
            };
          },
        };

        req.result = db;
        if (isUpgrade) {
          record.version = version;
          req.onupgradeneeded?.({ target: req });
        }
        req.onsuccess?.({ target: req });
      });

      return req;
    },
  };
}

describe('cache.js — IndexedDB cache và băm SHA-256', () => {
  it('tạo khóa cache đúng định dạng lectureId:captionHash:glossaryVersion:model', () => {
    const key = buildCacheKey({
      lectureId: 28208130,
      captionHash: 'abc123',
      glossaryVersion: 'g-v7-deadbeef',
      model: 'claude-opus-5-5',
    });
    assert.equal(key, '28208130:abc123:g-v7-deadbeef:claude-opus-5-5');
  });

  it('băm phụ đề bằng SHA-256 ổn định và đổi khi nội dung đổi', async () => {
    const hash1 = await hashCaption('WEBVTT\n\n00:00.000 --> 00:02.000\nHello');
    const hash2 = await hashCaption('WEBVTT\n\n00:00.000 --> 00:02.000\nHello');
    const hash3 = await hashCaption('WEBVTT\n\n00:00.000 --> 00:02.000\nHello!');

    assert.equal(hash1.length, 64);
    assert.match(hash1, /^[0-9a-f]{64}$/);
    assert.equal(hash1, hash2);
    assert.notEqual(hash1, hash3);
  });

  it('put / get / delete / clearAll / sizeEstimate hoạt động đúng và không lưu URL .vtt', async () => {
    const cache = createTranslationCache(createInMemoryIndexedDB());
    const key = buildCacheKey({
      lectureId: '28208130',
      captionHash: 'hash1',
      glossaryVersion: 'g-v7-12345678',
      model: 'claude-opus-5-5',
    });

    assert.equal(await cache.get(key), null);

    await cache.put(key, {
      courseId: 2265622,
      lectureTitle: 'Sensitivity Labels',
      captionUrl: 'https://vtt-c.udemycdn.com/secret?Signature=SHOULD_NOT_BE_STORED',
      cues: [{ id: 1, start: 0, end: 3.5, en: 'Hello', vi: 'Xin chào' }],
      createdAt: 1700000000000,
    });

    const loaded = await cache.get(key);
    assert.ok(loaded);
    assert.equal(loaded.courseId, 2265622);
    assert.equal(loaded.lectureTitle, 'Sensitivity Labels');
    assert.equal('captionUrl' in loaded, false);
    assert.deepEqual(loaded.cues, [{ id: 1, start: 0, end: 3.5, en: 'Hello', vi: 'Xin chào' }]);

    const stats = await cache.sizeEstimate();
    assert.equal(stats.count, 1);
    assert.ok(stats.bytes > 50);

    await cache.delete(key);
    assert.equal(await cache.get(key), null);

    await cache.put('100:a:g1:m1', { cues: [] });
    await cache.put('100:b:g2:m2', { cues: [] });
    await cache.put('200:c:g1:m1', { cues: [] });

    const removed = await cache.deleteByLectureId('100');
    assert.equal(removed, 2);
    assert.equal((await cache.sizeEstimate()).count, 1);

    await cache.clearAll();
    assert.deepEqual(await cache.sizeEstimate(), { count: 0, bytes: 0 });
  });
});
