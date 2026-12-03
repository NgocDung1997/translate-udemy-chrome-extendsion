import { fetchLectureCaptionForUrl, parseLectureUrl } from './udemy-api.js';
import { createSubtitleOverlay, findCueAtTime } from './overlay.js';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  nextDisplayMode,
  saveSettings,
  subscribeSettings,
} from './settings.js';

/**
 * Khu vực selector DOM trình phát Udemy (ưu tiên data-purpose, có dự phòng video.parentElement).
 * Khi Udemy đổi giao diện trình phát, chỉ cần cập nhật tại đây.
 */
export const PLAYER_SELECTORS = Object.freeze({
  VIDEO: 'video',
  PLAYER_CONTAINER: '[data-purpose="shaka-video-player"], [data-purpose="video-player"]',
});

/**
 * Khởi chạy bước ping kiểm tra kết nối tới background (hàm tách để unit test smoke).
 * @param {{ sendMessage: (message: object) => Promise<{ ok: boolean, data?: unknown, error?: string }> }} runtime
 * @returns {Promise<{ ok: boolean, data?: unknown, error?: string }>}
 */
export async function initContent(runtime) {
  console.log('[UdemyVi] loaded');

  try {
    const response = await runtime.sendMessage({ type: 'PING' });
    if (response?.ok) {
      console.log('[UdemyVi]', response.data);
    } else {
      console.warn('[UdemyVi] Phản hồi ping không hợp lệ:', response?.error ?? 'không rõ lỗi');
    }
    return response;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.warn('[UdemyVi] Không kết nối được background:', errorMessage);
    return { ok: false, error: errorMessage };
  }
}

/**
 * Tìm cặp `<video>` và khung trình phát hiện có trong DOM.
 * @returns {{ video: HTMLVideoElement, container: HTMLElement } | null}
 */
function findPlayerPairNow() {
  const container = document.querySelector(PLAYER_SELECTORS.PLAYER_CONTAINER);
  const video =
    container?.querySelector(PLAYER_SELECTORS.VIDEO) ??
    document.querySelector(PLAYER_SELECTORS.VIDEO);

  if (video && container) {
    return { video, container };
  }
  if (video && video.parentElement) {
    return { video, container: video.parentElement };
  }
  return null;
}

/**
 * Chờ thẻ `<video>` và khung trình phát xuất hiện trên trang SPA.
 * @param {number} [timeoutMs=20000]
 * @returns {Promise<{ video: HTMLVideoElement, container: HTMLElement } | null>}
 */
function waitForPlayerElements(timeoutMs = 20000) {
  const immediate = findPlayerPairNow();
  if (immediate) {
    return Promise.resolve(immediate);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      clearTimeout(timer);
      resolve(result);
    };

    const observer = new MutationObserver(() => {
      const found = findPlayerPairNow();
      if (found) finish(found);
    });

    observer.observe(document.documentElement, { childList: true, subtree: true });
    const timer = setTimeout(() => finish(findPlayerPairNow()), timeoutMs);
  });
}

/**
 * Tạo khóa định danh bài học từ URL (bỏ qua thay đổi `#hash` như `#overview`, `#questions`, `#notes`).
 * @param {string} url
 * @returns {string}
 */
function getLectureKeyFromUrl(url) {
  const parsed = parseLectureUrl(url);
  return parsed ? `${parsed.courseSlug}:${parsed.lectureId}` : '';
}

/**
 * Theo dõi chuyển bài học thực sự trên Udemy SPA (bỏ qua đổi `#hash` tab bên dưới video).
 * @param {(nextUrl: string) => void} onLectureChange
 */
function watchSpaNavigation(onLectureChange) {
  let lastKey = getLectureKeyFromUrl(location.href);

  const check = () => {
    const nextKey = getLectureKeyFromUrl(location.href);
    if (nextKey !== lastKey) {
      lastKey = nextKey;
      onLectureChange(location.href);
    }
  };

  const wrapHistory = (methodName) => {
    const original = history[methodName];
    if (typeof original !== 'function') return;
    history[methodName] = function wrappedHistory(...args) {
      const result = original.apply(this, args);
      queueMicrotask(check);
      return result;
    };
  };

  wrapHistory('pushState');
  wrapHistory('replaceState');
  window.addEventListener('popstate', check);
  setInterval(check, 1000);
}

async function bootstrapUdemyPlayer() {
  await initContent(chrome.runtime);

  let settings = await loadSettings().catch(() => ({ ...DEFAULT_SETTINGS }));
  let activeOverlay = null;
  let activeVideo = null;
  let activeCues = [];
  let activeLectureId = null;
  let loadCounter = 0;
  let etaTimer = null;
  let etaState = { percent: 0, remainingSec: 0, initialized: false };

  const formatEta = (sec) => {
    if (!Number.isFinite(sec) || sec <= 0) return 'vài giây nữa';
    const rounded = Math.max(1, Math.round(sec));
    if (rounded < 60) return `~${rounded} giây`;
    const mins = Math.floor(rounded / 60);
    const rem = rounded % 60;
    return rem > 0 ? `~${mins} phút ${rem} giây` : `~${mins} phút`;
  };

  const renderLoadingEta = () => {
    const pct = etaState.percent > 0 ? ` ${etaState.percent}%` : '';
    const etaLabel = etaState.initialized
      ? etaState.remainingSec > 0
        ? ` (còn ${formatEta(etaState.remainingSec)})`
        : ' (sắp hoàn thành…)'
      : '';
    activeOverlay?.setStatus(`Đang tải dữ liệu…${pct}${etaLabel}`, { loading: true });
  };

  const stopEtaTimer = () => {
    if (etaTimer) {
      clearInterval(etaTimer);
      etaTimer = null;
    }
    etaState = { percent: 0, remainingSec: 0, initialized: false };
  };

  const updateEta = (percent, etaSeconds) => {
    const nextPercent = typeof percent === 'number' ? percent : 0;
    const nextSec = typeof etaSeconds === 'number' && Number.isFinite(etaSeconds) ? etaSeconds : 0;

    if (etaState.initialized && nextPercent === 0 && etaState.percent === 0) {
      return;
    }

    const adjustedSec =
      etaState.initialized && nextSec > etaState.remainingSec && nextPercent < 100
        ? Math.round((etaState.remainingSec + nextSec) / 2)
        : nextSec;

    etaState = {
      percent: nextPercent,
      remainingSec: nextPercent >= 100 ? 0 : adjustedSec,
      initialized: true,
    };
    renderLoadingEta();

    if (etaTimer) {
      clearInterval(etaTimer);
      etaTimer = null;
    }

    if (etaState.remainingSec > 0) {
      etaTimer = setInterval(() => {
        if (etaState.remainingSec > 1) {
          etaState.remainingSec -= 1;
        } else {
          etaState.remainingSec = 0;
          clearInterval(etaTimer);
          etaTimer = null;
        }
        renderLoadingEta();
      }, 1000);
    }
  };

  const syncSubtitleToVideo = () => {
    if (!activeOverlay || !activeVideo) return;
    const cue = findCueAtTime(activeCues, activeVideo.currentTime);
    activeOverlay.renderCue(cue);
  };

  const bindVideo = (video) => {
    if (activeVideo === video) return;
    if (activeVideo) {
      activeVideo.removeEventListener('timeupdate', syncSubtitleToVideo);
      activeVideo.removeEventListener('seeked', syncSubtitleToVideo);
    }
    activeVideo = video;
    activeVideo.addEventListener('timeupdate', syncSubtitleToVideo);
    activeVideo.addEventListener('seeked', syncSubtitleToVideo);
  };

  const cycleDisplayMode = async () => {
    const nextMode = nextDisplayMode(settings.displayMode);
    settings = await saveSettings({ displayMode: nextMode });
    activeOverlay?.applySettings(settings);
    syncSubtitleToVideo();
  };

  const ensureOverlayMounted = (player) => {
    if (!player) return false;
    bindVideo(player.video);
    if (!activeOverlay || !document.contains(activeOverlay.host) || !player.container.contains(activeOverlay.host)) {
      activeOverlay?.destroy();
      activeOverlay = createSubtitleOverlay({
        container: player.container,
        cssUrl: chrome.runtime.getURL('dist/overlay.css'),
        settings,
        onCycleMode: () => void cycleDisplayMode(),
        onRetranslate: () => void loadLecture(location.href, true),
        onOpenOptions: () => void chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS' }),
      });
    }
    return true;
  };

  const loadLecture = async (url, forceRetranslate = false) => {
    const currentRun = ++loadCounter;
    stopEtaTimer();

    const parsed = parseLectureUrl(url);
    if (!parsed) {
      activeLectureId = null;
      activeCues = [];
      activeOverlay?.setStatus('');
      activeOverlay?.renderCue(null);
      return;
    }

    activeLectureId = parsed.lectureId;
    activeCues = [];

    let lectureInfo;
    try {
      lectureInfo = await fetchLectureCaptionForUrl(url);
    } catch (error) {
      if (currentRun !== loadCounter) return;
      const msg = error instanceof Error ? error.message : String(error);
      console.warn('[UdemyVi] Lỗi lấy phụ đề Udemy:', msg);
      const fallbackPlayer = findPlayerPairNow();
      if (fallbackPlayer) {
        ensureOverlayMounted(fallbackPlayer);
        activeOverlay?.setStatus(msg, { isError: true });
      }
      return;
    }

    if (currentRun !== loadCounter) return;

    if (lectureInfo.status === 'no_video' || lectureInfo.status === 'not_lecture') {
      activeOverlay?.setStatus('');
      activeOverlay?.renderCue(null);
      return;
    }

    const player = await waitForPlayerElements();
    if (currentRun !== loadCounter) return;

    if (!player) {
      console.warn('[UdemyVi] Không tìm thấy khung trình phát video Udemy.');
      return;
    }

    ensureOverlayMounted(player);

    if (lectureInfo.status === 'no_caption' || !lectureInfo.caption) {
      activeOverlay.setStatus('Bài này không có phụ đề tiếng Anh gốc.');
      return;
    }

    activeOverlay.setStatus('Đang tải dữ liệu…', { loading: true });

    let response;
    try {
      response = await chrome.runtime.sendMessage({
        type: forceRetranslate ? 'RETRANSLATE_LECTURE' : 'LOAD_LECTURE',
        captionUrl: lectureInfo.caption.url,
        courseId: lectureInfo.courseId,
        courseTitle: lectureInfo.courseTitle,
        lectureId: lectureInfo.lectureId,
        lectureTitle: lectureInfo.lectureTitle,
      });
    } catch (error) {
      if (currentRun !== loadCounter) return;
      stopEtaTimer();
      const raw = error instanceof Error ? error.message : String(error);
      console.warn('[UdemyVi] Lỗi kết nối service worker:', raw);
      const friendly = raw.includes('Extension context invalidated')
        ? 'Tiện ích vừa được tải lại — vui lòng bấm F5 trên trang Udemy.'
        : 'Mất kết nối tới nền tiện ích — vui lòng bấm "Dịch lại bài này" hoặc F5.';
      activeOverlay?.setStatus(friendly, { isError: true });
      return;
    }

    if (currentRun !== loadCounter) return;

    stopEtaTimer();

    // Kiểm tra lại DOM vì trình phát Shaka của Udemy có thể tự re-mount trong lúc đang dịch
    const latestPlayer = findPlayerPairNow() ?? player;
    ensureOverlayMounted(latestPlayer);

    if (!response?.ok) {
      console.warn('[UdemyVi] Lỗi dịch bài học:', response?.error);
      activeOverlay.setStatus(response?.error ?? 'Không dịch được phụ đề bài này.', {
        isError: true,
      });
      return;
    }

    activeCues = response.data.cues ?? [];
    activeOverlay.setStatus('');
    activeOverlay.showToast(
      response.data.fromCache
        ? '✓ Hoàn thành! (đã tải từ bộ nhớ đệm)'
        : '✓ Hoàn thành! Phụ đề đã sẵn sàng.',
    );
    console.log(
      `[UdemyVi] Sẵn sàng ${activeCues.length} câu phụ đề (bài ${lectureInfo.lectureId}, cache=${response.data.fromCache}).`,
    );
    syncSubtitleToVideo();
  };

  chrome.runtime.onMessage.addListener((message) => {
    if (
      message?.type === 'TRANSLATION_PROGRESS' &&
      String(message.lectureId) === String(activeLectureId)
    ) {
      const latestPlayer = findPlayerPairNow();
      if (latestPlayer) ensureOverlayMounted(latestPlayer);
      updateEta(message.percent, message.etaSeconds);
    }
  });

  subscribeSettings((nextSettings) => {
    settings = nextSettings;
    activeOverlay?.applySettings(settings);
    syncSubtitleToVideo();
  });

  window.addEventListener('keydown', (event) => {
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'v') {
      const target = event.target;
      const isEditable =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isEditable) return;

      event.preventDefault();
      void cycleDisplayMode();
    }
  });

  watchSpaNavigation((nextUrl) => {
    console.log('[UdemyVi] Phát hiện chuyển bài trên Udemy.');
    void loadLecture(nextUrl, false);
  });

  void loadLecture(location.href, false);
}

if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage && typeof window !== 'undefined') {
  void bootstrapUdemyPlayer();
}
