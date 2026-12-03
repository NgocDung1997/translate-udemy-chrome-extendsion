import {
  DEFAULT_MODEL_BY_PROVIDER,
  DISPLAY_MODES,
  GLOSSARY_TOPICS,
  PROVIDERS,
  loadSettings,
  saveSettings,
} from './settings.js';

const MODEL_OPTIONS_BY_PROVIDER = Object.freeze({
  [PROVIDERS.GEMINI]: [
    {
      value: 'gemini-4-hydrogen',
      label: 'gemini-4-hydrogen — Nhanh, ổn định, dịch kỹ thuật mượt (Mặc định)',
    },
    {
      value: 'gemini-4-neon',
      label: 'gemini-4-neon — Thông minh cao hơn cho bài giảng chuyên sâu',
    },
    {
      value: 'gemini-4-carbon',
      label: 'gemini-4-carbon — Suy luận sâu nhất của dòng Gemini 4',
    },
    {
      value: 'gemini-3.8-flash',
      label: 'gemini-3.8-flash — Cân bằng tốc độ & chất lượng (Gemini 3)',
    },
    {
      value: 'gemini-3.5-flash-lite',
      label: 'gemini-3.5-flash-lite — Tiết kiệm chi phí / hạn mức nhất',
    },
  ],
  [PROVIDERS.CLAUDE]: [
    {
      value: 'claude-opus-5-5',
      label: 'claude-opus-5-5 — Chất lượng cao nhất (~2.000đ/bài 10 phút)',
    },
    {
      value: 'claude-sonnet-5-5',
      label: 'claude-sonnet-5-5 — Cân bằng (~1.000đ/bài 10 phút)',
    },
    {
      value: 'claude-haiku-5-5',
      label: 'claude-haiku-5-5 — Nhanh & tiết kiệm (~50đ/bài 10 phút)',
    },
  ],
});

/**
 * Định dạng số byte sang đơn vị dễ đọc (B, KB, MB).
 * @param {number} bytes
 * @returns {string}
 */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function sendBackgroundMessage(message) {
  return chrome.runtime.sendMessage(message);
}

function setStatus(element, text, type = '') {
  element.textContent = text;
  element.classList.remove('status-ok', 'status-err');
  if (type === 'ok') element.classList.add('status-ok');
  if (type === 'err') element.classList.add('status-err');
}

async function initOptionsPage() {
  const providerSelect = document.getElementById('provider');
  const apiKeyLabel = document.getElementById('apiKeyLabel');
  const apiKeyHint = document.getElementById('apiKeyHint');
  const apiKeyInput = document.getElementById('apiKey');
  const toggleKeyBtn = document.getElementById('toggleKeyBtn');
  const testKeyBtn = document.getElementById('testKeyBtn');
  const testKeyStatus = document.getElementById('testKeyStatus');
  const modelSelect = document.getElementById('model');
  const loadModelsBtn = document.getElementById('loadModelsBtn');
  const loadModelsStatus = document.getElementById('loadModelsStatus');
  const displayModeSelect = document.getElementById('displayMode');
  const fontSizeInput = document.getElementById('fontSize');
  const fontSizeValue = document.getElementById('fontSizeValue');
  const bottomOffsetInput = document.getElementById('bottomOffset');
  const bottomOffsetValue = document.getElementById('bottomOffsetValue');
  const previewEn = document.getElementById('previewEn');
  const previewVi = document.getElementById('previewVi');
  const glossaryAutoDetectInput = document.getElementById('glossaryAutoDetect');
  const topicsContainer = document.getElementById('topicsContainer');
  const cacheStatsEl = document.getElementById('cacheStats');
  const refreshCacheBtn = document.getElementById('refreshCacheBtn');
  const clearCacheBtn = document.getElementById('clearCacheBtn');
  const cacheStatus = document.getElementById('cacheStatus');
  const saveBtn = document.getElementById('saveBtn');
  const saveStatus = document.getElementById('saveStatus');

  const keyDrafts = {
    [PROVIDERS.GEMINI]: '',
    [PROVIDERS.CLAUDE]: '',
  };
  let activeProvider = PROVIDERS.GEMINI;
  let fetchedGeminiOptions = null;

  const populateModels = (options, selectedModel, fallbackModel) => {
    const list = [...options];
    if (selectedModel && !list.some((o) => o.value === selectedModel)) {
      list.unshift({
        value: selectedModel,
        label: `${selectedModel} (đã lưu)`,
      });
    }

    modelSelect.innerHTML = '';
    for (const opt of list) {
      const optionEl = document.createElement('option');
      optionEl.value = opt.value;
      optionEl.textContent = opt.label;
      modelSelect.append(optionEl);
    }

    const validModel = list.some((o) => o.value === selectedModel)
      ? selectedModel
      : list[0]?.value ?? fallbackModel;
    modelSelect.value = validModel;
  };

  const renderProviderFields = (provider, selectedModel) => {
    const isClaude = provider === PROVIDERS.CLAUDE;
    apiKeyLabel.textContent = isClaude ? 'Anthropic API Key' : 'Gemini API Key';
    apiKeyInput.placeholder = isClaude ? 'sk-ant-...' : 'AIza...';
    apiKeyInput.value = keyDrafts[provider] ?? '';
    apiKeyHint.textContent = isClaude
      ? 'Lấy API key tại console.anthropic.com. Key của Gemini và Claude được lưu riêng, chuyển qua lại không bị mất.'
      : 'Lấy key miễn phí tại Google AI Studio: aistudio.google.com/apikey. Key của Gemini và Claude được lưu riêng, chuyển qua lại không bị mất.';

    loadModelsBtn.style.display = isClaude ? 'none' : 'inline-block';
    setStatus(loadModelsStatus, '');

    const options =
      !isClaude && Array.isArray(fetchedGeminiOptions) && fetchedGeminiOptions.length > 0
        ? fetchedGeminiOptions
        : MODEL_OPTIONS_BY_PROVIDER[provider] ?? MODEL_OPTIONS_BY_PROVIDER[PROVIDERS.GEMINI];

    populateModels(options, selectedModel, DEFAULT_MODEL_BY_PROVIDER[provider]);
  };

  const fetchLiveGeminiModels = async (silent = false) => {
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
      if (!silent) {
        setStatus(loadModelsStatus, 'Vui lòng nhập Gemini API key trước.', 'err');
      }
      return false;
    }

    loadModelsBtn.disabled = true;
    if (!silent) {
      setStatus(loadModelsStatus, 'Đang tải danh sách model khả dụng từ Google…');
    }

    try {
      const res = await sendBackgroundMessage({
        type: 'LIST_GEMINI_MODELS',
        apiKey,
      });

      if (res?.ok && Array.isArray(res.data?.models) && res.data.models.length > 0) {
        const liveOptions = res.data.models.map((m) => ({
          value: m.id,
          label: m.displayName && m.displayName !== m.id ? `${m.id} — ${m.displayName}` : m.id,
        }));
        fetchedGeminiOptions = liveOptions;
        const currentSelected = modelSelect.value;
        const nextSelected = liveOptions.some((o) => o.value === currentSelected)
          ? currentSelected
          : liveOptions[0].value;
        populateModels(liveOptions, nextSelected, liveOptions[0].value);
        setStatus(
          loadModelsStatus,
          `Đã tải ${liveOptions.length} model Gemini khả dụng cho key của bạn.`,
          'ok',
        );
        return true;
      }

      if (!silent) {
        setStatus(
          loadModelsStatus,
          res?.error ?? 'Không tải được danh sách model Gemini từ key này.',
          'err',
        );
      }
      return false;
    } catch {
      if (!silent) {
        setStatus(loadModelsStatus, 'Không kết nối được service worker.', 'err');
      }
      return false;
    } finally {
      loadModelsBtn.disabled = false;
    }
  };

  const renderTopicCheckboxes = (enabledTopics, autoDetect) => {
    topicsContainer.innerHTML = '';
    for (const topic of GLOSSARY_TOPICS) {
      const label = document.createElement('label');
      label.className = 'checkbox-item';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = topic.id;
      checkbox.checked = topic.alwaysOn || enabledTopics.includes(topic.id);
      checkbox.disabled = topic.alwaysOn || autoDetect;

      const span = document.createElement('span');
      span.textContent = topic.label;

      label.append(checkbox, span);
      topicsContainer.append(label);
    }
  };

  const updatePreview = () => {
    const size = Number(fontSizeInput.value);
    const offset = Number(bottomOffsetInput.value);
    const mode = displayModeSelect.value;

    fontSizeValue.textContent = `${size}px`;
    bottomOffsetValue.textContent = `${offset}px`;
    previewVi.style.fontSize = `${size}px`;
    previewEn.style.fontSize = `${Math.max(12, Math.round(size * 0.72))}px`;

    previewEn.style.display = mode === DISPLAY_MODES.BILINGUAL ? 'block' : 'none';
    previewVi.style.display = mode === DISPLAY_MODES.OFF ? 'none' : 'block';
  };

  const collectFormSettings = () => {
    keyDrafts[activeProvider] = apiKeyInput.value.trim();

    const selectedTopics = Array.from(
      topicsContainer.querySelectorAll('input[type="checkbox"]:checked'),
    ).map((el) => el.value);

    return {
      provider: activeProvider,
      geminiApiKey: keyDrafts[PROVIDERS.GEMINI],
      claudeApiKey: keyDrafts[PROVIDERS.CLAUDE],
      model: modelSelect.value,
      displayMode: displayModeSelect.value,
      fontSize: Number(fontSizeInput.value),
      bottomOffset: Number(bottomOffsetInput.value),
      glossaryAutoDetect: glossaryAutoDetectInput.checked,
      enabledTopics: selectedTopics,
    };
  };

  const persistCurrentSettings = async (silent = false) => {
    await saveSettings(collectFormSettings());
    if (!silent) {
      setStatus(saveStatus, 'Đã lưu cài đặt.', 'ok');
    }
  };

  const refreshCacheStats = async () => {
    cacheStatsEl.textContent = 'Đang kiểm tra dung lượng cache…';
    try {
      const res = await sendBackgroundMessage({ type: 'GET_CACHE_STATS' });
      if (res?.ok) {
        const { count, bytes } = res.data;
        cacheStatsEl.textContent = `Đang lưu ${count} bài dịch (${formatBytes(bytes)}).`;
      } else {
        cacheStatsEl.textContent = res?.error ?? 'Không đọc được dung lượng cache.';
      }
    } catch {
      cacheStatsEl.textContent = 'Không kết nối được service worker.';
    }
  };

  const settings = await loadSettings();
  activeProvider = settings.provider;
  keyDrafts[PROVIDERS.GEMINI] = settings.geminiApiKey;
  keyDrafts[PROVIDERS.CLAUDE] = settings.claudeApiKey;

  providerSelect.value = activeProvider;
  renderProviderFields(activeProvider, settings.model);
  displayModeSelect.value = settings.displayMode;
  fontSizeInput.value = String(settings.fontSize);
  bottomOffsetInput.value = String(settings.bottomOffset);
  glossaryAutoDetectInput.checked = settings.glossaryAutoDetect;

  renderTopicCheckboxes(settings.enabledTopics, settings.glossaryAutoDetect);
  updatePreview();
  await refreshCacheStats();

  providerSelect.addEventListener('change', () => {
    keyDrafts[activeProvider] = apiKeyInput.value.trim();
    activeProvider = providerSelect.value;
    setStatus(testKeyStatus, '');
    renderProviderFields(activeProvider, DEFAULT_MODEL_BY_PROVIDER[activeProvider]);
  });

  apiKeyInput.addEventListener('input', () => {
    keyDrafts[activeProvider] = apiKeyInput.value.trim();
  });

  toggleKeyBtn.addEventListener('click', () => {
    const isPassword = apiKeyInput.type === 'password';
    apiKeyInput.type = isPassword ? 'text' : 'password';
    toggleKeyBtn.textContent = isPassword ? 'Ẩn' : 'Hiện';
  });

  loadModelsBtn.addEventListener('click', () => {
    void fetchLiveGeminiModels(false);
  });

  testKeyBtn.addEventListener('click', async () => {
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
      setStatus(testKeyStatus, 'Vui lòng nhập API key trước khi kiểm tra.', 'err');
      return;
    }

    const providerName = activeProvider === PROVIDERS.CLAUDE ? 'Claude' : 'Gemini';
    testKeyBtn.disabled = true;
    setStatus(testKeyStatus, `Đang gửi yêu cầu kiểm tra tới ${providerName}…`);
    try {
      const res = await sendBackgroundMessage({
        type: 'TEST_API_KEY',
        provider: activeProvider,
        apiKey,
        model: modelSelect.value,
      });
      if (res?.ok) {
        setStatus(
          testKeyStatus,
          `Kết nối thành công tới ${providerName} (${res.data.model})!`,
          'ok',
        );
      } else {
        setStatus(testKeyStatus, res?.error ?? 'Kiểm tra API key thất bại.', 'err');
        if (activeProvider === PROVIDERS.GEMINI && String(res?.error).includes('404')) {
          await fetchLiveGeminiModels(false);
        }
      }
    } catch {
      setStatus(testKeyStatus, 'Không gửi được yêu cầu kiểm tra tới background.', 'err');
    } finally {
      testKeyBtn.disabled = false;
    }
  });

  const handleVisualChange = () => {
    updatePreview();
    void persistCurrentSettings(true);
  };

  displayModeSelect.addEventListener('change', handleVisualChange);
  fontSizeInput.addEventListener('input', handleVisualChange);
  bottomOffsetInput.addEventListener('input', handleVisualChange);

  glossaryAutoDetectInput.addEventListener('change', () => {
    const auto = glossaryAutoDetectInput.checked;
    const boxes = topicsContainer.querySelectorAll('input[type="checkbox"]');
    for (const box of boxes) {
      box.disabled = box.value === 'common-it' || auto;
    }
  });

  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    try {
      await persistCurrentSettings(false);
    } finally {
      saveBtn.disabled = false;
    }
  });

  refreshCacheBtn.addEventListener('click', () => {
    setStatus(cacheStatus, '');
    void refreshCacheStats();
  });

  clearCacheBtn.addEventListener('click', async () => {
    const confirmed = window.confirm('Bạn có chắc muốn xóa toàn bộ bản dịch đã lưu trong cache không?');
    if (!confirmed) return;

    clearCacheBtn.disabled = true;
    try {
      const res = await sendBackgroundMessage({ type: 'CLEAR_CACHE' });
      if (res?.ok) {
        setStatus(cacheStatus, 'Đã xóa toàn bộ cache bản dịch.', 'ok');
        await refreshCacheStats();
      } else {
        setStatus(cacheStatus, res?.error ?? 'Không xóa được cache.', 'err');
      }
    } finally {
      clearCacheBtn.disabled = false;
    }
  });
}

if (typeof document !== 'undefined' && typeof chrome !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    void initOptionsPage();
  });
}
