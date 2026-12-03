import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_MODEL,
  DEFAULT_PROVIDER,
  PROVIDERS,
  estimateRemainingSeconds,
  extractGeminiTranslationItems,
  formatEtaVietnamese,
  formatTranslatorError,
  listGeminiModels,
  splitBatches,
  testApiKey,
  translateCues,
} from '../src/translator.js';
import { buildSystemPrompt } from '../src/prompts.js';

function createMockClaudeClient(handler) {
  const calls = [];
  return {
    calls,
    messages: {
      stream(params) {
        calls.push(params);
        return {
          async finalMessage() {
            return handler(params, calls.length);
          },
        };
      },
    },
  };
}

describe('translator.js — dịch danh sách câu bằng Gemini (mặc định) và Claude (mock)', () => {
  it('mặc định chọn provider Gemini và model gemini-4-hydrogen', () => {
    assert.equal(DEFAULT_PROVIDER, PROVIDERS.GEMINI);
    assert.equal(DEFAULT_MODEL, 'gemini-4-hydrogen');
  });

  it('ước tính thời gian dịch còn lại ổn định, tự trừ elapsedMs khi retry và định dạng tiếng Việt', () => {
    const init = estimateRemainingSeconds({ completed: 0, total: 100, elapsedMs: 0, batchCount: 3 });
    assert.equal(init, 47);

    // Khi retry ở completed=0 sau 10 giây, ETA phải giảm xuống thay vì reset về 47
    const after10s = estimateRemainingSeconds({ completed: 0, total: 100, elapsedMs: 10000, batchCount: 3 });
    assert.equal(after10s, 37);

    // Khi có secPerCueHint đã học từ lần chạy thật trước đó
    const withHint = estimateRemainingSeconds({
      completed: 0,
      total: 100,
      elapsedMs: 0,
      batchCount: 3,
      secPerCueHint: 0.25,
    });
    assert.equal(withHint, 34);

    assert.equal(estimateRemainingSeconds({ completed: 120, total: 120, elapsedMs: 24000 }), 0);
    assert.equal(formatEtaVietnamese(15), '~15 giây');
    assert.equal(formatEtaVietnamese(75), '~1 phút 15 giây');
    assert.equal(formatEtaVietnamese(120), '~2 phút');
  });

  it('chia nhóm ~120 câu và đính kèm 5 câu cuối nhóm trước làm ngữ cảnh', () => {
    const cues = Array.from({ length: 250 }, (_, idx) => ({
      id: idx + 1,
      en: `Sentence ${idx + 1}`,
    }));

    const batches = splitBatches(cues, 120, 5);
    assert.equal(batches.length, 3);
    assert.equal(batches[0].cues.length, 120);
    assert.equal(batches[0].contextCues.length, 0);

    assert.equal(batches[1].cues.length, 120);
    assert.deepEqual(
      batches[1].contextCues.map((c) => c.id),
      [116, 117, 118, 119, 120],
    );

    assert.equal(batches[2].cues.length, 10);
    assert.deepEqual(
      batches[2].contextCues.map((c) => c.id),
      [236, 237, 238, 239, 240],
    );
  });

  it('system prompt giữ đúng hướng dẫn thuật ngữ keep:true và keep:false', () => {
    const prompt = buildSystemPrompt([
      { en: 'measure', keep: true, vi_note: 'phép tính tổng hợp viết bằng DAX' },
      { en: 'best practice', keep: false, vi: 'cách làm tốt nhất' },
    ]);
    assert.match(prompt, /measure => GIỮ NGUYÊN/);
    assert.match(prompt, /phép tính tổng hợp viết bằng DAX/);
    assert.match(prompt, /best practice => dịch là "cách làm tốt nhất"/);
  });

  it('Gemini: gửi header x-goog-api-key, responseSchema OpenAPI, bỏ qua phần thought và ghép đủ câu', async () => {
    const cues = [
      { id: 1, en: 'First Power BI measure.' },
      { id: 2, en: 'Open Admin portal.' },
      { id: 3, en: 'Apply sensitivity label.' },
    ];
    const requests = [];
    const progressEvents = [];

    const mockFetch = async (url, options) => {
      const payload = JSON.parse(options.body);
      requests.push({ url, headers: options.headers, payload });

      assert.match(url, /\/models\/gemini-4-hydrogen:generateContent$/);
      assert.equal(options.headers['x-goog-api-key'], 'AIza-mock-key');
      assert.equal(payload.generationConfig.responseMimeType, 'application/json');
      assert.equal(payload.generationConfig.responseSchema.type, 'OBJECT');
      assert.deepEqual(payload.generationConfig.thinkingConfig, { thinkingLevel: 'low' });
      assert.equal('additionalProperties' in payload.generationConfig.responseSchema, false);

      const userText = payload.contents[0].parts[0].text;
      const targetJson = userText.split('trả về đủ mọi `id`:\n')[1];
      const targetCues = JSON.parse(targetJson);

      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              {
                content: {
                  parts: [
                    { text: 'internal thinking...', thought: true },
                    {
                      text: JSON.stringify({
                        items: targetCues.map((c) => ({ id: c.id, vi: `Gemini VI ${c.id}` })),
                      }),
                    },
                  ],
                },
              },
            ],
          };
        },
      };
    };

    const result = await translateCues({
      cues,
      glossary: [{ en: 'measure', keep: true, vi_note: 'phép tính DAX' }],
      courseTitle: 'Power BI',
      lectureTitle: 'Lesson 1',
      apiKey: 'AIza-mock-key',
      fetchImpl: mockFetch,
      batchSize: 2,
      contextSize: 1,
      onProgress: (p) => progressEvents.push(p),
    });

    assert.equal(requests.length, 2);
    assert.deepEqual(result, [
      { id: 1, vi: 'Gemini VI 1' },
      { id: 2, vi: 'Gemini VI 2' },
      { id: 3, vi: 'Gemini VI 3' },
    ]);
    assert.equal(progressEvents.at(-1)?.percent, 100);
  });

  it('Gemini: testApiKey, listGeminiModels và định dạng lỗi 403 / 429 quota tiếng Việt rõ ràng', async () => {
    const okFetch = async (url, options) => {
      assert.match(url, /\/models\/gemini-3\.5-flash-lite:generateContent$/);
      assert.equal(options.headers['x-goog-api-key'], 'AIza-ok');
      return {
        ok: true,
        status: 200,
        async json() {
          return { candidates: [{ content: { parts: [{ text: 'OK' }] } }] };
        },
      };
    };

    const check = await testApiKey({
      provider: PROVIDERS.GEMINI,
      model: 'gemini-3.5-flash-lite',
      apiKey: 'AIza-ok',
      fetchImpl: okFetch,
    });
    assert.deepEqual(check, {
      ok: true,
      provider: PROVIDERS.GEMINI,
      model: 'gemini-3.5-flash-lite',
    });

    const listFetch = async (url, options) => {
      assert.match(url, /\/v1beta\/models\?pageSize=100$/);
      assert.equal(options.headers['x-goog-api-key'], 'AIza-ok');
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            models: [
              {
                name: 'models/gemini-3.8-flash',
                displayName: 'Gemini 3.8 Flash',
                supportedGenerationMethods: ['generateContent'],
              },
              {
                name: 'models/gemini-2.5-flash-image',
                displayName: 'Image Gen',
                supportedGenerationMethods: ['generateContent'],
              },
              {
                name: 'models/text-embedding-004',
                displayName: 'Embedding',
                supportedGenerationMethods: ['embedContent'],
              },
              {
                name: 'models/gemini-3.5-flash-lite',
                displayName: 'Gemini 3.5 Flash-Lite',
                supportedGenerationMethods: ['generateContent'],
              },
            ],
          };
        },
      };
    };

    const liveModels = await listGeminiModels({ apiKey: 'AIza-ok', fetchImpl: listFetch });
    assert.deepEqual(liveModels, [
      { id: 'gemini-3.8-flash', displayName: 'Gemini 3.8 Flash' },
      { id: 'gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash-Lite' },
    ]);

    const badKeyFetch = async () => ({
      ok: false,
      status: 400,
      async json() {
        return { error: { message: 'API key not valid. Please pass a valid API key.' } };
      },
    });

    await assert.rejects(
      () =>
        translateCues({
          cues: [{ id: 1, en: 'Hi' }],
          provider: PROVIDERS.GEMINI,
          apiKey: 'bad-key',
          fetchImpl: badKeyFetch,
        }),
      /API key Gemini không hợp lệ/,
    );

    assert.match(
      formatTranslatorError({ status: 429, message: 'RESOURCE_EXHAUSTED' }, PROVIDERS.GEMINI),
      /hạn mức miễn phí \(lỗi 429\)/,
    );

    assert.deepEqual(
      extractGeminiTranslationItems({
        candidates: [
          { content: { parts: [{ text: '{"items":[{"id":1,"vi":"Xin chào"}]}' }] } },
        ],
      }),
      [{ id: 1, vi: 'Xin chào' }],
    );
  });

  it('Gemini: tự thử lại khi gặp HTTP 503 tạm thời và tự chuyển model dự phòng nếu vẫn 503', async () => {
    const cues = [{ id: 1, en: 'Hello Power BI' }];
    const noSleep = async () => {};

    // Case 1: 503 lần đầu, lần 2 thành công trên cùng model
    let attempts = 0;
    const transient503Fetch = async (url) => {
      attempts += 1;
      assert.match(url, /\/models\/gemini-4-hydrogen:generateContent$/);
      if (attempts === 1) {
        return {
          ok: false,
          status: 503,
          async json() {
            return { error: { message: 'The model is currently experiencing high demand.' } };
          },
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              { content: { parts: [{ text: '{"items":[{"id":1,"vi":"Xin chào Power BI"}]}' }] } },
            ],
          };
        },
      };
    };

    const retried = await translateCues({
      cues,
      apiKey: 'AIza-retry',
      fetchImpl: transient503Fetch,
      sleepImpl: noSleep,
    });
    assert.equal(attempts, 2);
    assert.deepEqual(retried, [{ id: 1, vi: 'Xin chào Power BI' }]);

    // Case 2: gemini-4-hydrogen luôn 503 → tự dò listGeminiModels và chuyển dự phòng sang model thật khả dụng
    const calledModels = [];
    const fallbackFetch = async (url) => {
      if (url.includes('/v1beta/models?pageSize=')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              models: [
                {
                  name: 'models/gemini-3.8-flash',
                  displayName: 'Gemini 3.8 Flash',
                  supportedGenerationMethods: ['generateContent'],
                },
              ],
            };
          },
        };
      }

      const match = url.match(/\/models\/([^:]+):generateContent$/);
      const calledModel = match?.[1];
      calledModels.push(calledModel);

      if (calledModel === 'gemini-4-hydrogen') {
        return {
          ok: false,
          status: 503,
          async json() {
            return { error: { message: 'Overloaded' } };
          },
        };
      }

      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              { content: { parts: [{ text: '{"items":[{"id":1,"vi":"Dự phòng thành công"}]}' }] } },
            ],
          };
        },
      };
    };

    const progressMessages = [];
    const fallbackResult = await translateCues({
      cues,
      model: 'gemini-4-hydrogen',
      apiKey: 'AIza-fallback',
      fetchImpl: fallbackFetch,
      sleepImpl: noSleep,
      maxTransientRetries: 1,
      onProgress: (p) => {
        if (p.message) progressMessages.push(p.message);
      },
    });

    assert.deepEqual(calledModels, [
      'gemini-4-hydrogen',
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
    ]);
    assert.deepEqual(fallbackResult, [{ id: 1, vi: 'Dự phòng thành công' }]);
    assert.ok(progressMessages.some((m) => m.includes('Đang tải dữ liệu')));
  });

  it('Claude (tùy chọn): gửi structured outputs (output_config.format), ghép nhiều nhóm và báo tiến độ', async () => {
    const cues = Array.from({ length: 5 }, (_, i) => ({
      id: i + 1,
      en: `English sentence ${i + 1}`,
    }));
    const progressEvents = [];

    const mockClient = createMockClaudeClient((params) => {
      assert.equal(params.model, 'claude-opus-5-5');
      assert.equal(params.output_config?.format?.type, 'json_schema');
      assert.equal(params.system?.[0]?.cache_control?.type, 'ephemeral');

      const userText = params.messages[0].content;
      const targetJson = userText.split('trả về đủ mọi `id`:\n')[1];
      const targetCues = JSON.parse(targetJson);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              items: targetCues.map((c) => ({ id: c.id, vi: `Tiếng Việt ${c.id}` })),
            }),
          },
        ],
      };
    });

    const result = await translateCues({
      cues,
      glossary: [{ en: 'DAX', keep: true }],
      courseTitle: 'Power BI',
      lectureTitle: 'Intro',
      provider: PROVIDERS.CLAUDE,
      client: mockClient,
      batchSize: 2,
      contextSize: 1,
      onProgress: (p) => progressEvents.push(p),
    });

    assert.equal(mockClient.calls.length, 3);
    assert.deepEqual(result, [
      { id: 1, vi: 'Tiếng Việt 1' },
      { id: 2, vi: 'Tiếng Việt 2' },
      { id: 3, vi: 'Tiếng Việt 3' },
      { id: 4, vi: 'Tiếng Việt 4' },
      { id: 5, vi: 'Tiếng Việt 5' },
    ]);
    assert.equal(progressEvents.at(-1)?.percent, 100);
  });

  it('tự gọi dịch bù khi thiếu id (tối đa 2 lần) và báo lỗi nếu vẫn thiếu', async () => {
    const cues = [
      { id: 1, en: 'One' },
      { id: 2, en: 'Two' },
      { id: 3, en: 'Three' },
    ];

    const mockClient = createMockClaudeClient((_params, callIndex) => {
      if (callIndex === 1) {
        return {
          parsed_output: {
            items: [
              { id: 1, vi: 'Một' },
              { id: 3, vi: 'Ba' },
            ],
          },
        };
      }
      return {
        parsed_output: {
          items: [{ id: 2, vi: 'Hai' }],
        },
      };
    });

    const result = await translateCues({
      cues,
      provider: PROVIDERS.CLAUDE,
      client: mockClient,
    });

    assert.equal(mockClient.calls.length, 2);
    assert.deepEqual(result, [
      { id: 1, vi: 'Một' },
      { id: 2, vi: 'Hai' },
      { id: 3, vi: 'Ba' },
    ]);

    const alwaysMissingClient = createMockClaudeClient(() => ({
      parsed_output: {
        items: [{ id: 1, vi: 'Một' }],
      },
    }));

    await assert.rejects(
      () =>
        translateCues({
          cues: [
            { id: 1, en: 'One' },
            { id: 2, en: 'Two' },
          ],
          provider: PROVIDERS.CLAUDE,
          client: alwaysMissingClient,
          maxMissingRetries: 2,
        }),
      /thiếu 1 câu sau 2 lần thử lại/,
    );
    assert.equal(alwaysMissingClient.calls.length, 3);
  });

  it('Claude: trả thông báo tiếng Việt rõ ràng cho lỗi 401, hết credit và lỗi mạng', async () => {
    const authError = Object.assign(new Error('invalid x-api-key'), { status: 401 });
    const mock401 = createMockClaudeClient(() => {
      throw authError;
    });

    await assert.rejects(
      () => translateCues({ cues: [{ id: 1, en: 'Hi' }], provider: PROVIDERS.CLAUDE, client: mock401 }),
      /API key Claude không hợp lệ \(lỗi 401\)/,
    );

    assert.match(
      formatTranslatorError({ status: 402, message: 'Your credit balance is too low' }, PROVIDERS.CLAUDE),
      /hết credit/,
    );
    assert.match(
      formatTranslatorError(new TypeError('Failed to fetch'), PROVIDERS.CLAUDE),
      /Lỗi kết nối mạng/,
    );

    const okClient = createMockClaudeClient(() => ({ content: [{ type: 'text', text: 'OK' }] }));
    const check = await testApiKey({
      provider: PROVIDERS.CLAUDE,
      apiKey: 'sk-test-only',
      client: okClient,
    });
    assert.deepEqual(check, {
      ok: true,
      provider: PROVIDERS.CLAUDE,
      model: 'claude-opus-5-5',
    });
  });
});
