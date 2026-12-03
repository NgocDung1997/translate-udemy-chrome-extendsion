export const PROVIDERS = Object.freeze({
  GEMINI: 'gemini',
  CLAUDE: 'claude',
});

export const DEFAULT_PROVIDER = PROVIDERS.GEMINI;

export const GEMINI_MODELS = Object.freeze([
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
]);

/**
 * Các model Gemini cũ đã bị Google ngừng cấp cho project mới → tự chuyển sang bản thay thế.
 */
const DEPRECATED_GEMINI_MODEL_MAP = Object.freeze({
  'gemini-2.5-pro': 'gemini-4-hydrogen',
  'gemini-2.5-flash': 'gemini-4-hydrogen',
  'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite',
});

export const CLAUDE_MODELS = Object.freeze([
  'claude-opus-5-5',
  'claude-sonnet-5-5',
  'claude-haiku-5-5',
]);

export const DEFAULT_MODEL_BY_PROVIDER = Object.freeze({
  [PROVIDERS.GEMINI]: 'gemini-4-hydrogen',
  [PROVIDERS.CLAUDE]: 'claude-opus-5-5',
});

export const DEFAULT_MODEL = DEFAULT_MODEL_BY_PROVIDER[DEFAULT_PROVIDER];

export const SUPPORTED_MODELS = Object.freeze([
  ...GEMINI_MODELS,
  ...CLAUDE_MODELS,
]);

export const GLOSSARY_TOPICS = Object.freeze([
  { id: 'common-it', label: 'IT chung (luôn bật)', alwaysOn: true },
  { id: 'power-bi', label: 'Power BI / DAX / Power Query', alwaysOn: false },
  { id: 'data-engineering', label: 'Data Engineering / ETL / Kafka / Airflow', alwaysOn: false },
  { id: 'aws', label: 'AWS (S3, Glue, Athena, Redshift…)', alwaysOn: false },
  { id: 'databricks', label: 'Databricks / Spark / Delta Lake', alwaysOn: false },
  { id: 'ibm', label: 'IBM Cloud / Db2 / watsonx', alwaysOn: false },
]);

export const SETTINGS_STORAGE_KEY = 'udemyViSettings';

export const DISPLAY_MODES = Object.freeze({
  BILINGUAL: 'bilingual',
  VI: 'vi',
  OFF: 'off',
});

export const DISPLAY_MODE_ORDER = Object.freeze([
  DISPLAY_MODES.BILINGUAL,
  DISPLAY_MODES.VI,
  DISPLAY_MODES.OFF,
]);

export const DISPLAY_MODE_LABELS = Object.freeze({
  [DISPLAY_MODES.BILINGUAL]: 'Song ngữ (EN + VI)',
  [DISPLAY_MODES.VI]: 'Chỉ tiếng Việt',
  [DISPLAY_MODES.OFF]: 'Tắt phụ đề',
});

const VALID_TOPICS = new Set(GLOSSARY_TOPICS.map((t) => t.id));
const VALID_PROVIDERS = new Set(Object.values(PROVIDERS));
const GEMINI_MODEL_ID_RE = /^gemini-[a-z0-9._-]+$/i;

export const DEFAULT_SETTINGS = Object.freeze({
  provider: DEFAULT_PROVIDER,
  geminiApiKey: '',
  claudeApiKey: '',
  apiKey: '',
  model: DEFAULT_MODEL,
  displayMode: DISPLAY_MODES.BILINGUAL,
  fontSize: 22,
  bottomOffset: 64,
  glossaryAutoDetect: true,
  enabledTopics: ['common-it', 'power-bi', 'data-engineering', 'aws', 'databricks', 'ibm'],
});

/**
 * Lấy danh sách model gợi ý mặc định theo nhà cung cấp AI.
 * @param {'gemini' | 'claude'} provider
 * @returns {readonly string[]}
 */
export function getModelsForProvider(provider) {
  return provider === PROVIDERS.CLAUDE ? CLAUDE_MODELS : GEMINI_MODELS;
}

/**
 * Chuẩn hóa model ID theo nhà cung cấp.
 * - Claude: chỉ chấp nhận 3 model quy định trong spec.
 * - Gemini: tự nâng cấp model 2.5 đã ngừng hỗ trợ và chấp nhận mọi model `gemini-*` hợp lệ tải từ API key.
 * @param {'gemini' | 'claude'} provider
 * @param {unknown} rawModel
 * @returns {string}
 */
export function normalizeModelForProvider(provider, rawModel) {
  const candidate = typeof rawModel === 'string' ? rawModel.trim().replace(/^models\//, '') : '';

  if (provider === PROVIDERS.CLAUDE) {
    return CLAUDE_MODELS.includes(candidate)
      ? candidate
      : DEFAULT_MODEL_BY_PROVIDER[PROVIDERS.CLAUDE];
  }

  if (DEPRECATED_GEMINI_MODEL_MAP[candidate]) {
    return DEPRECATED_GEMINI_MODEL_MAP[candidate];
  }

  if (GEMINI_MODEL_ID_RE.test(candidate)) {
    return candidate;
  }

  return DEFAULT_MODEL_BY_PROVIDER[PROVIDERS.GEMINI];
}

/**
 * Lấy API key đang hoạt động theo nhà cung cấp hiện tại.
 * @param {{ provider?: string, geminiApiKey?: string, claudeApiKey?: string, apiKey?: string }} settings
 * @returns {string}
 */
export function getActiveApiKey(settings) {
  if (!settings || typeof settings !== 'object') return '';
  if (settings.provider === PROVIDERS.CLAUDE) {
    return (settings.claudeApiKey || settings.apiKey || '').trim();
  }
  return (settings.geminiApiKey || '').trim();
}

/**
 * Chuẩn hóa đối tượng cài đặt về phạm vi hợp lệ.
 * Hỗ trợ tương thích ngược với trường `apiKey` cũ của Claude và tự nâng cấp model Gemini cũ.
 * @param {unknown} raw
 */
export function normalizeSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};

  const provider = VALID_PROVIDERS.has(input.provider) ? input.provider : DEFAULT_SETTINGS.provider;
  const legacyKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : '';

  const geminiApiKey =
    typeof input.geminiApiKey === 'string' ? input.geminiApiKey.trim() : DEFAULT_SETTINGS.geminiApiKey;
  const claudeApiKey =
    typeof input.claudeApiKey === 'string'
      ? input.claudeApiKey.trim()
      : legacyKey || DEFAULT_SETTINGS.claudeApiKey;

  const model = normalizeModelForProvider(provider, input.model);

  const displayMode = DISPLAY_MODE_ORDER.includes(input.displayMode)
    ? input.displayMode
    : DEFAULT_SETTINGS.displayMode;

  const fontSizeRaw = Number(input.fontSize);
  const fontSize = Number.isFinite(fontSizeRaw)
    ? Math.min(36, Math.max(14, Math.round(fontSizeRaw)))
    : DEFAULT_SETTINGS.fontSize;

  const bottomOffsetRaw = Number(input.bottomOffset);
  const bottomOffset = Number.isFinite(bottomOffsetRaw)
    ? Math.min(220, Math.max(20, Math.round(bottomOffsetRaw)))
    : DEFAULT_SETTINGS.bottomOffset;

  const glossaryAutoDetect =
    typeof input.glossaryAutoDetect === 'boolean'
      ? input.glossaryAutoDetect
      : DEFAULT_SETTINGS.glossaryAutoDetect;

  let enabledTopics = [...DEFAULT_SETTINGS.enabledTopics];
  if (Array.isArray(input.enabledTopics)) {
    const filtered = input.enabledTopics.filter((t) => typeof t === 'string' && VALID_TOPICS.has(t));
    if (!filtered.includes('common-it')) {
      filtered.unshift('common-it');
    }
    enabledTopics = Array.from(new Set(filtered));
  }

  return {
    provider,
    geminiApiKey,
    claudeApiKey,
    apiKey: provider === PROVIDERS.CLAUDE ? claudeApiKey : geminiApiKey,
    model,
    displayMode,
    fontSize,
    bottomOffset,
    glossaryAutoDetect,
    enabledTopics,
  };
}

/**
 * Chuyển sang chế độ hiển thị kế tiếp (Song ngữ → Chỉ VI → Tắt → Song ngữ).
 * @param {'bilingual' | 'vi' | 'off'} currentMode
 * @returns {'bilingual' | 'vi' | 'off'}
 */
export function nextDisplayMode(currentMode) {
  const index = DISPLAY_MODE_ORDER.indexOf(currentMode);
  const nextIndex = index === -1 ? 0 : (index + 1) % DISPLAY_MODE_ORDER.length;
  return DISPLAY_MODE_ORDER[nextIndex];
}

/**
 * Đọc cài đặt từ `chrome.storage.local`.
 * @param {{ get: (key: string) => Promise<Record<string, unknown>> }} [storage]
 */
export async function loadSettings(storage = globalThis.chrome?.storage?.local) {
  if (!storage) {
    return normalizeSettings(DEFAULT_SETTINGS);
  }
  const result = await storage.get(SETTINGS_STORAGE_KEY);
  return normalizeSettings(result?.[SETTINGS_STORAGE_KEY]);
}

/**
 * Lưu một phần hoặc toàn bộ cài đặt vào `chrome.storage.local`.
 * @param {Partial<typeof DEFAULT_SETTINGS>} partial
 * @param {{ get: (key: string) => Promise<Record<string, unknown>>, set: (items: Record<string, unknown>) => Promise<void> }} [storage]
 */
export async function saveSettings(partial, storage = globalThis.chrome?.storage?.local) {
  const current = await loadSettings(storage);
  const next = normalizeSettings({ ...current, ...partial });
  if (storage) {
    await storage.set({ [SETTINGS_STORAGE_KEY]: next });
  }
  return next;
}

/**
 * Đăng ký nhận cập nhật tức thì khi người dùng đổi cài đặt trong trang Options.
 * @param {(settings: ReturnType<typeof normalizeSettings>) => void} callback
 * @param {typeof chrome.storage} [storageApi]
 * @returns {() => void} Hàm hủy đăng ký
 */
export function subscribeSettings(callback, storageApi = globalThis.chrome?.storage) {
  if (!storageApi?.onChanged) {
    return () => {};
  }

  const listener = (changes, areaName) => {
    if (areaName !== 'local') return;
    const change = changes[SETTINGS_STORAGE_KEY];
    if (!change) return;
    callback(normalizeSettings(change.newValue));
  };

  storageApi.onChanged.addListener(listener);
  return () => {
    storageApi.onChanged.removeListener(listener);
  };
}
