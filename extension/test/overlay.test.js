import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { findCueAtTime } from '../src/overlay.js';
import {
  DEFAULT_SETTINGS,
  DISPLAY_MODES,
  SETTINGS_STORAGE_KEY,
  loadSettings,
  nextDisplayMode,
  normalizeSettings,
  saveSettings,
  subscribeSettings,
} from '../src/settings.js';
import { formatBytes } from '../src/options.js';

describe('overlay.js — tìm câu phụ đề theo thời gian bằng tìm kiếm nhị phân', () => {
  const cues = [
    { id: 1, start: 0.5, end: 3.0, en: 'First', vi: 'Đầu tiên' },
    { id: 2, start: 3.0, end: 6.5, en: 'Second', vi: 'Thứ hai' },
    { id: 3, start: 8.0, end: 11.2, en: 'Third', vi: 'Thứ ba' },
    { id: 4, start: 12.0, end: 15.0, en: 'Fourth', vi: 'Thứ tư' },
  ];

  it('tìm chính xác câu nằm trong khoảng [start, end)', () => {
    assert.equal(findCueAtTime(cues, 0.5)?.id, 1);
    assert.equal(findCueAtTime(cues, 2.99)?.id, 1);
    assert.equal(findCueAtTime(cues, 3.0)?.id, 2);
    assert.equal(findCueAtTime(cues, 9.5)?.id, 3);
    assert.equal(findCueAtTime(cues, 14.9)?.id, 4);
  });

  it('trả null khi nằm ngoài khoảng hoặc rơi vào khoảng lặng giữa hai câu', () => {
    assert.equal(findCueAtTime(cues, 0.1), null);
    assert.equal(findCueAtTime(cues, 7.2), null);
    assert.equal(findCueAtTime(cues, 15.0), null);
    assert.equal(findCueAtTime([], 5), null);
    assert.equal(findCueAtTime(cues, Number.NaN), null);
  });
});

describe('settings.js & options.js — lưu/đọc và lắng nghe thay đổi cài đặt', () => {
  it('chuẩn hóa cài đặt hợp lệ, hỗ trợ cả Gemini (mặc định) và Claude, giới hạn cỡ chữ / vị trí', () => {
    const normalizedGemini = normalizeSettings({
      geminiApiKey: '  AIza-demo  ',
      claudeApiKey: '  sk-ant-demo  ',
      model: 'invalid-model',
      displayMode: 'vi',
      fontSize: 99,
      bottomOffset: 5,
      enabledTopics: ['power-bi'],
    });

    assert.equal(normalizedGemini.provider, 'gemini');
    assert.equal(normalizedGemini.geminiApiKey, 'AIza-demo');
    assert.equal(normalizedGemini.claudeApiKey, 'sk-ant-demo');
    assert.equal(normalizedGemini.apiKey, 'AIza-demo');
    assert.equal(normalizedGemini.model, DEFAULT_SETTINGS.model);
    assert.equal(normalizedGemini.displayMode, DISPLAY_MODES.VI);
    assert.equal(normalizedGemini.fontSize, 36);
    assert.equal(normalizedGemini.bottomOffset, 20);
    assert.deepEqual(normalizedGemini.enabledTopics, ['common-it', 'power-bi']);

    const migratedOldGemini = normalizeSettings({
      provider: 'gemini',
      geminiApiKey: 'AIza-old',
      model: 'gemini-2.5-pro',
    });
    assert.equal(migratedOldGemini.model, 'gemini-4-hydrogen');

    const dynamicLiveGemini = normalizeSettings({
      provider: 'gemini',
      geminiApiKey: 'AIza-live',
      model: 'models/gemini-4-neon',
    });
    assert.equal(dynamicLiveGemini.model, 'gemini-4-neon');

    const normalizedClaude = normalizeSettings({
      provider: 'claude',
      claudeApiKey: 'sk-ant-123',
      model: 'gemini-3.8-flash',
    });
    assert.equal(normalizedClaude.provider, 'claude');
    assert.equal(normalizedClaude.model, 'claude-opus-5-5');
    assert.equal(normalizedClaude.apiKey, 'sk-ant-123');
  });

  it('xoay vòng 3 chế độ hiển thị đúng thứ tự Alt+V', () => {
    assert.equal(nextDisplayMode(DISPLAY_MODES.BILINGUAL), DISPLAY_MODES.VI);
    assert.equal(nextDisplayMode(DISPLAY_MODES.VI), DISPLAY_MODES.OFF);
    assert.equal(nextDisplayMode(DISPLAY_MODES.OFF), DISPLAY_MODES.BILINGUAL);
  });

  it('loadSettings, saveSettings và subscribeSettings hoạt động qua chrome.storage.local', async () => {
    const store = {};
    const listeners = [];
    const mockStorage = {
      async get(key) {
        return { [key]: store[key] };
      },
      async set(items) {
        const prev = store[SETTINGS_STORAGE_KEY];
        Object.assign(store, items);
        for (const fn of listeners) {
          fn({ [SETTINGS_STORAGE_KEY]: { oldValue: prev, newValue: store[SETTINGS_STORAGE_KEY] } }, 'local');
        }
      },
    };
    const mockStorageApi = {
      onChanged: {
        addListener: (fn) => listeners.push(fn),
        removeListener: (fn) => {
          const idx = listeners.indexOf(fn);
          if (idx >= 0) listeners.splice(idx, 1);
        },
      },
    };

    const received = [];
    const unsubscribe = subscribeSettings((s) => received.push(s), mockStorageApi);

    const saved = await saveSettings({ fontSize: 28, displayMode: DISPLAY_MODES.VI }, mockStorage);
    assert.equal(saved.fontSize, 28);
    assert.equal(received.length, 1);
    assert.equal(received[0].fontSize, 28);

    const loaded = await loadSettings(mockStorage);
    assert.equal(loaded.displayMode, DISPLAY_MODES.VI);
    unsubscribe();
  });

  it('formatBytes hiển thị dung lượng dễ đọc', () => {
    assert.equal(formatBytes(0), '0 B');
    assert.equal(formatBytes(512), '512 B');
    assert.equal(formatBytes(2048), '2.0 KB');
    assert.equal(formatBytes(1024 * 1024 * 1.5), '1.50 MB');
  });
});
