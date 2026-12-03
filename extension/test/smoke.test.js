import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MESSAGE_TYPES, handleMessage } from '../src/background.js';
import { initContent } from '../src/content.js';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const MANIFEST_PATH = resolve(TEST_DIR, '../manifest.json');

describe('Khung tiện ích MV3 (smoke test)', () => {
  it('manifest.json đúng phiên bản MV3, permissions và host_permissions theo spec', async () => {
    const raw = await readFile(MANIFEST_PATH, 'utf8');
    const manifest = JSON.parse(raw);

    assert.equal(manifest.manifest_version, 3);
    assert.deepEqual(manifest.permissions, ['storage', 'unlimitedStorage', 'sidePanel']);
    assert.deepEqual(manifest.host_permissions, [
      'https://www.udemy.com/*',
      'https://*.udemycdn.com/*',
      'https://generativelanguage.googleapis.com/*',
      'https://api.anthropic.com/*',
    ]);
    assert.equal(manifest.background?.service_worker, 'dist/background.js');
    assert.equal(manifest.content_scripts?.[0]?.matches?.[0], 'https://www.udemy.com/course/*/learn/*');
    assert.deepEqual(manifest.content_scripts?.[0]?.js, ['dist/content.js']);
  });

  it('background trả pong khi nhận message PING', () => {
    const response = handleMessage({ type: MESSAGE_TYPES.PING });
    assert.deepEqual(response, { ok: true, data: 'pong' });
  });

  it('background trả lỗi tiếng Việt với message không hợp lệ hoặc chưa hỗ trợ', () => {
    const invalid = handleMessage(null);
    assert.equal(invalid.ok, false);
    assert.equal(typeof invalid.error, 'string');
    assert.ok(invalid.error.length > 0);

    const unknown = handleMessage({ type: 'DOES_NOT_EXIST' });
    assert.equal(unknown.ok, false);
    assert.match(unknown.error, /DOES_NOT_EXIST/);
  });

  it('content script gửi PING tới background và nhận lại pong', async () => {
    const sentMessages = [];
    const mockRuntime = {
      async sendMessage(message) {
        sentMessages.push(message);
        return handleMessage(message);
      },
    };

    const response = await initContent(mockRuntime);
    assert.deepEqual(sentMessages, [{ type: 'PING' }]);
    assert.deepEqual(response, { ok: true, data: 'pong' });
  });
});
