import {
  DEFAULT_SETTINGS,
  DISPLAY_MODES,
  DISPLAY_MODE_LABELS,
} from './settings.js';

/**
 * Tìm câu phụ đề tại thời điểm `currentTime` (giây) bằng tìm kiếm nhị phân O(log n).
 * Khớp khi `cue.start <= currentTime < cue.end`.
 * @param {Array<{ id: number, start: number, end: number, en: string, vi?: string }>} cues
 * @param {number} currentTime
 * @returns {{ id: number, start: number, end: number, en: string, vi?: string } | null}
 */
export function findCueAtTime(cues, currentTime) {
  if (!Array.isArray(cues) || cues.length === 0 || !Number.isFinite(currentTime)) {
    return null;
  }

  let low = 0;
  let high = cues.length - 1;

  while (low <= high) {
    const mid = (low + high) >>> 1;
    const cue = cues[mid];

    if (currentTime < cue.start) {
      high = mid - 1;
    } else if (currentTime >= cue.end) {
      low = mid + 1;
    } else {
      return cue;
    }
  }

  return null;
}

/**
 * Tạo lớp phủ phụ đề trong Shadow DOM gắn trực tiếp vào khung trình phát Udemy
 * (giữ hiển thị được cả khi bật toàn màn hình).
 * @param {{
 *   container: HTMLElement,
 *   cssUrl?: string,
 *   settings?: typeof DEFAULT_SETTINGS,
 *   onCycleMode?: () => void,
 *   onRetranslate?: () => void,
 *   onOpenOptions?: () => void
 * }} options
 */
export function createSubtitleOverlay({
  container,
  cssUrl,
  settings = DEFAULT_SETTINGS,
  onCycleMode,
  onRetranslate,
  onOpenOptions,
}) {
  const existing = container.querySelector('[data-udemy-vi-overlay="true"]');
  if (existing) {
    existing.remove();
  }

  const computedPos = globalThis.getComputedStyle?.(container)?.position;
  if (computedPos === 'static') {
    container.style.position = 'relative';
  }

  const host = document.createElement('div');
  host.setAttribute('data-udemy-vi-overlay', 'true');
  const shadow = host.attachShadow({ mode: 'open' });

  if (cssUrl) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = cssUrl;
    shadow.append(link);
  }

  const toolbar = document.createElement('div');
  toolbar.className = 'udemy-vi-toolbar';

  const modeBtn = document.createElement('button');
  modeBtn.type = 'button';
  modeBtn.className = 'udemy-vi-btn';
  modeBtn.title = 'Đổi chế độ phụ đề (Alt+V)';
  modeBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    onCycleMode?.();
  });

  const retranslateBtn = document.createElement('button');
  retranslateBtn.type = 'button';
  retranslateBtn.className = 'udemy-vi-btn';
  retranslateBtn.textContent = 'Dịch lại bài này';
  retranslateBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    onRetranslate?.();
  });

  const optionsBtn = document.createElement('button');
  optionsBtn.type = 'button';
  optionsBtn.className = 'udemy-vi-btn';
  optionsBtn.textContent = 'Cài đặt';
  optionsBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    onOpenOptions?.();
  });

  toolbar.append(modeBtn, retranslateBtn, optionsBtn);

  const statusBox = document.createElement('div');
  statusBox.className = 'udemy-vi-status';
  statusBox.setAttribute('role', 'status');

  const toastBox = document.createElement('div');
  toastBox.className = 'udemy-vi-toast';
  toastBox.setAttribute('role', 'status');

  const subtitleBox = document.createElement('div');
  subtitleBox.className = 'udemy-vi-subtitles';

  const enLine = document.createElement('div');
  enLine.className = 'udemy-vi-line udemy-vi-en';

  const viLine = document.createElement('div');
  viLine.className = 'udemy-vi-line udemy-vi-vi';

  subtitleBox.append(enLine, viLine);
  shadow.append(toolbar, toastBox, statusBox, subtitleBox);
  container.append(host);

  let currentSettings = { ...DEFAULT_SETTINGS, ...settings };
  let currentCue = null;
  let toastTimer = null;

  const applySettings = (nextSettings) => {
    currentSettings = { ...currentSettings, ...nextSettings };
    const fontSize = currentSettings.fontSize ?? DEFAULT_SETTINGS.fontSize;
    const enSize = Math.max(12, Math.round(fontSize * 0.72));
    const bottom = currentSettings.bottomOffset ?? DEFAULT_SETTINGS.bottomOffset;

    host.style.setProperty('--udemy-vi-font-size', `${fontSize}px`);
    host.style.setProperty('--udemy-vi-en-size', `${enSize}px`);
    host.style.setProperty('--udemy-vi-bottom', `${bottom}px`);

    modeBtn.textContent = DISPLAY_MODE_LABELS[currentSettings.displayMode] ?? 'Song ngữ';
    renderCue(currentCue);
  };

  const renderCue = (cue) => {
    currentCue = cue ?? null;
    if (!currentCue || currentSettings.displayMode === DISPLAY_MODES.OFF) {
      subtitleBox.classList.remove('visible');
      enLine.style.display = 'none';
      viLine.style.display = 'none';
      return;
    }

    const showEn = currentSettings.displayMode === DISPLAY_MODES.BILINGUAL && Boolean(currentCue.en);
    const showVi = Boolean(currentCue.vi);

    enLine.textContent = currentCue.en ?? '';
    viLine.textContent = currentCue.vi ?? '';
    enLine.style.display = showEn ? 'block' : 'none';
    viLine.style.display = showVi ? 'block' : 'none';

    if (showEn || showVi) {
      subtitleBox.classList.add('visible');
    } else {
      subtitleBox.classList.remove('visible');
    }
  };

  const setStatus = (message, { isError = false, loading = false } = {}) => {
    retranslateBtn.disabled = loading;
    if (!message) {
      statusBox.textContent = '';
      statusBox.classList.remove('visible', 'error');
      return;
    }

    subtitleBox.classList.remove('visible');
    statusBox.textContent = message;
    statusBox.classList.add('visible');
    statusBox.classList.toggle('error', isError);
  };

  const showToast = (message, durationMs = 3200) => {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (!message) {
      toastBox.classList.remove('visible');
      return;
    }
    toastBox.textContent = message;
    toastBox.classList.add('visible');
    toastTimer = setTimeout(() => {
      toastBox.classList.remove('visible');
      toastTimer = null;
    }, durationMs);
  };

  const destroy = () => {
    if (toastTimer) clearTimeout(toastTimer);
    host.remove();
  };

  applySettings(currentSettings);

  return {
    host,
    applySettings,
    renderCue,
    setStatus,
    showToast,
    destroy,
  };
}
