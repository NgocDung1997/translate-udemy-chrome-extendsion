(() => {
  // src/udemy-api.js
  var UDEMY_ORIGIN = "https://www.udemy.com";
  var LECTURE_PATH_RE = /^\/course\/([^/?#]+)\/learn\/lecture\/(\d+)(?:\/|$)/;
  var courseCache = /* @__PURE__ */ new Map();
  function parseLectureUrl(urlOrPathname) {
    if (typeof urlOrPathname !== "string" || !urlOrPathname.trim()) {
      return null;
    }
    let pathname = urlOrPathname.trim();
    if (/^https?:\/\//i.test(pathname)) {
      try {
        pathname = new URL(pathname).pathname;
      } catch {
        return null;
      }
    } else {
      pathname = pathname.split("#")[0].split("?")[0];
    }
    const match = pathname.match(LECTURE_PATH_RE);
    if (!match) {
      return null;
    }
    return {
      courseSlug: decodeURIComponent(match[1]),
      lectureId: match[2]
    };
  }
  function selectEnglishCaption(captions) {
    if (!Array.isArray(captions) || captions.length === 0) {
      return null;
    }
    const eligible = captions.filter(
      (item) => item && item.status === 1 && typeof item.locale_id === "string" && item.locale_id.toLowerCase().startsWith("en") && typeof item.url === "string" && item.url.length > 0
    );
    if (eligible.length === 0) {
      return null;
    }
    const score = (caption) => {
      const isEnUs = caption.locale_id.toLowerCase() === "en_us";
      const isManual = caption.source === "manual";
      if (isManual && isEnUs) return 4;
      if (isManual) return 3;
      if (isEnUs) return 2;
      return 1;
    };
    eligible.sort((a, b) => score(b) - score(a));
    return eligible[0];
  }
  async function fetchCourseInfo(courseSlug, fetchImpl = fetch) {
    if (courseCache.has(courseSlug)) {
      return courseCache.get(courseSlug);
    }
    const endpoint = `${UDEMY_ORIGIN}/api-2.0/courses/${encodeURIComponent(courseSlug)}/?fields[course]=id,title,locale`;
    const response = await fetchImpl(endpoint, { credentials: "include" });
    if (!response.ok) {
      throw new Error(`Kh\xF4ng l\u1EA5y \u0111\u01B0\u1EE3c th\xF4ng tin kh\xF3a h\u1ECDc Udemy (HTTP ${response.status}).`);
    }
    const data = await response.json();
    if (!data || typeof data.id !== "number") {
      throw new Error("Ph\u1EA3n h\u1ED3i th\xF4ng tin kh\xF3a h\u1ECDc Udemy kh\xF4ng h\u1EE3p l\u1EC7.");
    }
    const info = {
      courseId: data.id,
      courseTitle: typeof data.title === "string" ? data.title : "",
      locale: typeof data.locale?.locale === "string" ? data.locale.locale : ""
    };
    courseCache.set(courseSlug, info);
    return info;
  }
  async function fetchLectureCaption(courseId, lectureId, fetchImpl = fetch) {
    const endpoint = `${UDEMY_ORIGIN}/api-2.0/users/me/subscribed-courses/${encodeURIComponent(String(courseId))}/lectures/${encodeURIComponent(String(lectureId))}/?fields[lecture]=title,asset&fields[asset]=captions,asset_type,time_estimation`;
    const response = await fetchImpl(endpoint, { credentials: "include" });
    if (!response.ok) {
      throw new Error(`Kh\xF4ng l\u1EA5y \u0111\u01B0\u1EE3c ph\u1EE5 \u0111\u1EC1 b\xE0i h\u1ECDc t\u1EEB Udemy (HTTP ${response.status}).`);
    }
    const data = await response.json();
    const lectureTitle = typeof data?.title === "string" ? data.title : "";
    const asset = data?.asset ?? null;
    const assetType = typeof asset?.asset_type === "string" ? asset.asset_type : "Unknown";
    const assetId = typeof asset?.id === "number" ? asset.id : null;
    if (assetType !== "Video") {
      return {
        status: "no_video",
        assetType,
        assetId,
        lectureTitle,
        caption: null
      };
    }
    const caption = selectEnglishCaption(asset?.captions ?? []);
    if (!caption) {
      return {
        status: "no_caption",
        assetType,
        assetId,
        lectureTitle,
        caption: null
      };
    }
    return {
      status: "ok",
      assetType,
      assetId,
      lectureTitle,
      caption
    };
  }
  async function fetchLectureCaptionForUrl(urlOrPathname, fetchImpl = fetch) {
    const parsed = parseLectureUrl(urlOrPathname);
    if (!parsed) {
      return { status: "not_lecture" };
    }
    const course = await fetchCourseInfo(parsed.courseSlug, fetchImpl);
    const lecture = await fetchLectureCaption(course.courseId, parsed.lectureId, fetchImpl);
    return {
      ...lecture,
      courseSlug: parsed.courseSlug,
      courseId: course.courseId,
      courseTitle: course.courseTitle,
      lectureId: parsed.lectureId
    };
  }

  // src/settings.js
  var PROVIDERS = Object.freeze({
    GEMINI: "gemini",
    CLAUDE: "claude"
  });
  var DEFAULT_PROVIDER = PROVIDERS.GEMINI;
  var GEMINI_MODELS = Object.freeze([
    "gemini-4-hydrogen",
    "gemini-4-neon",
    "gemini-4-carbon",
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite"
  ]);
  var DEPRECATED_GEMINI_MODEL_MAP = Object.freeze({
    "gemini-2.5-pro": "gemini-4-hydrogen",
    "gemini-2.5-flash": "gemini-4-hydrogen",
    "gemini-2.5-flash-lite": "gemini-3.5-flash-lite"
  });
  var CLAUDE_MODELS = Object.freeze([
    "claude-opus-5-5",
    "claude-sonnet-5-5",
    "claude-haiku-5-5"
  ]);
  var DEFAULT_MODEL_BY_PROVIDER = Object.freeze({
    [PROVIDERS.GEMINI]: "gemini-4-hydrogen",
    [PROVIDERS.CLAUDE]: "claude-opus-5-5"
  });
  var DEFAULT_MODEL = DEFAULT_MODEL_BY_PROVIDER[DEFAULT_PROVIDER];
  var SUPPORTED_MODELS = Object.freeze([
    ...GEMINI_MODELS,
    ...CLAUDE_MODELS
  ]);
  var GLOSSARY_TOPICS = Object.freeze([
    { id: "common-it", label: "IT chung (lu\xF4n b\u1EADt)", alwaysOn: true },
    { id: "power-bi", label: "Power BI / DAX / Power Query", alwaysOn: false },
    { id: "data-engineering", label: "Data Engineering / ETL / Kafka / Airflow", alwaysOn: false },
    { id: "aws", label: "AWS (S3, Glue, Athena, Redshift\u2026)", alwaysOn: false },
    { id: "databricks", label: "Databricks / Spark / Delta Lake", alwaysOn: false },
    { id: "ibm", label: "IBM Cloud / Db2 / watsonx", alwaysOn: false }
  ]);
  var SETTINGS_STORAGE_KEY = "udemyViSettings";
  var DISPLAY_MODES = Object.freeze({
    BILINGUAL: "bilingual",
    VI: "vi",
    OFF: "off"
  });
  var DISPLAY_MODE_ORDER = Object.freeze([
    DISPLAY_MODES.BILINGUAL,
    DISPLAY_MODES.VI,
    DISPLAY_MODES.OFF
  ]);
  var DISPLAY_MODE_LABELS = Object.freeze({
    [DISPLAY_MODES.BILINGUAL]: "Song ng\u1EEF (EN + VI)",
    [DISPLAY_MODES.VI]: "Ch\u1EC9 ti\u1EBFng Vi\u1EC7t",
    [DISPLAY_MODES.OFF]: "T\u1EAFt ph\u1EE5 \u0111\u1EC1"
  });
  var VALID_TOPICS = new Set(GLOSSARY_TOPICS.map((t) => t.id));
  var VALID_PROVIDERS = new Set(Object.values(PROVIDERS));
  var GEMINI_MODEL_ID_RE = /^gemini-[a-z0-9._-]+$/i;
  var DEFAULT_SETTINGS = Object.freeze({
    provider: DEFAULT_PROVIDER,
    geminiApiKey: "",
    claudeApiKey: "",
    apiKey: "",
    model: DEFAULT_MODEL,
    displayMode: DISPLAY_MODES.BILINGUAL,
    fontSize: 22,
    bottomOffset: 64,
    glossaryAutoDetect: true,
    enabledTopics: ["common-it", "power-bi", "data-engineering", "aws", "databricks", "ibm"]
  });
  function normalizeModelForProvider(provider, rawModel) {
    const candidate = typeof rawModel === "string" ? rawModel.trim().replace(/^models\//, "") : "";
    if (provider === PROVIDERS.CLAUDE) {
      return CLAUDE_MODELS.includes(candidate) ? candidate : DEFAULT_MODEL_BY_PROVIDER[PROVIDERS.CLAUDE];
    }
    if (DEPRECATED_GEMINI_MODEL_MAP[candidate]) {
      return DEPRECATED_GEMINI_MODEL_MAP[candidate];
    }
    if (GEMINI_MODEL_ID_RE.test(candidate)) {
      return candidate;
    }
    return DEFAULT_MODEL_BY_PROVIDER[PROVIDERS.GEMINI];
  }
  function normalizeSettings(raw) {
    const input = raw && typeof raw === "object" ? raw : {};
    const provider = VALID_PROVIDERS.has(input.provider) ? input.provider : DEFAULT_SETTINGS.provider;
    const legacyKey = typeof input.apiKey === "string" ? input.apiKey.trim() : "";
    const geminiApiKey = typeof input.geminiApiKey === "string" ? input.geminiApiKey.trim() : DEFAULT_SETTINGS.geminiApiKey;
    const claudeApiKey = typeof input.claudeApiKey === "string" ? input.claudeApiKey.trim() : legacyKey || DEFAULT_SETTINGS.claudeApiKey;
    const model = normalizeModelForProvider(provider, input.model);
    const displayMode = DISPLAY_MODE_ORDER.includes(input.displayMode) ? input.displayMode : DEFAULT_SETTINGS.displayMode;
    const fontSizeRaw = Number(input.fontSize);
    const fontSize = Number.isFinite(fontSizeRaw) ? Math.min(36, Math.max(14, Math.round(fontSizeRaw))) : DEFAULT_SETTINGS.fontSize;
    const bottomOffsetRaw = Number(input.bottomOffset);
    const bottomOffset = Number.isFinite(bottomOffsetRaw) ? Math.min(220, Math.max(20, Math.round(bottomOffsetRaw))) : DEFAULT_SETTINGS.bottomOffset;
    const glossaryAutoDetect = typeof input.glossaryAutoDetect === "boolean" ? input.glossaryAutoDetect : DEFAULT_SETTINGS.glossaryAutoDetect;
    let enabledTopics = [...DEFAULT_SETTINGS.enabledTopics];
    if (Array.isArray(input.enabledTopics)) {
      const filtered = input.enabledTopics.filter((t) => typeof t === "string" && VALID_TOPICS.has(t));
      if (!filtered.includes("common-it")) {
        filtered.unshift("common-it");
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
      enabledTopics
    };
  }
  function nextDisplayMode(currentMode) {
    const index = DISPLAY_MODE_ORDER.indexOf(currentMode);
    const nextIndex = index === -1 ? 0 : (index + 1) % DISPLAY_MODE_ORDER.length;
    return DISPLAY_MODE_ORDER[nextIndex];
  }
  async function loadSettings(storage = globalThis.chrome?.storage?.local) {
    if (!storage) {
      return normalizeSettings(DEFAULT_SETTINGS);
    }
    const result = await storage.get(SETTINGS_STORAGE_KEY);
    return normalizeSettings(result?.[SETTINGS_STORAGE_KEY]);
  }
  async function saveSettings(partial, storage = globalThis.chrome?.storage?.local) {
    const current = await loadSettings(storage);
    const next = normalizeSettings({ ...current, ...partial });
    if (storage) {
      await storage.set({ [SETTINGS_STORAGE_KEY]: next });
    }
    return next;
  }
  function subscribeSettings(callback, storageApi = globalThis.chrome?.storage) {
    if (!storageApi?.onChanged) {
      return () => {
      };
    }
    const listener = (changes, areaName) => {
      if (areaName !== "local") return;
      const change = changes[SETTINGS_STORAGE_KEY];
      if (!change) return;
      callback(normalizeSettings(change.newValue));
    };
    storageApi.onChanged.addListener(listener);
    return () => {
      storageApi.onChanged.removeListener(listener);
    };
  }

  // src/overlay.js
  function findCueAtTime(cues, currentTime) {
    if (!Array.isArray(cues) || cues.length === 0 || !Number.isFinite(currentTime)) {
      return null;
    }
    let low = 0;
    let high = cues.length - 1;
    while (low <= high) {
      const mid = low + high >>> 1;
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
  function createSubtitleOverlay({
    container,
    cssUrl,
    settings = DEFAULT_SETTINGS,
    onCycleMode,
    onRetranslate,
    onOpenOptions
  }) {
    const existing = container.querySelector('[data-udemy-vi-overlay="true"]');
    if (existing) {
      existing.remove();
    }
    const computedPos = globalThis.getComputedStyle?.(container)?.position;
    if (computedPos === "static") {
      container.style.position = "relative";
    }
    const host = document.createElement("div");
    host.setAttribute("data-udemy-vi-overlay", "true");
    const shadow = host.attachShadow({ mode: "open" });
    if (cssUrl) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = cssUrl;
      shadow.append(link);
    }
    const toolbar = document.createElement("div");
    toolbar.className = "udemy-vi-toolbar";
    const modeBtn = document.createElement("button");
    modeBtn.type = "button";
    modeBtn.className = "udemy-vi-btn";
    modeBtn.title = "\u0110\u1ED5i ch\u1EBF \u0111\u1ED9 ph\u1EE5 \u0111\u1EC1 (Alt+V)";
    modeBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      onCycleMode?.();
    });
    const retranslateBtn = document.createElement("button");
    retranslateBtn.type = "button";
    retranslateBtn.className = "udemy-vi-btn";
    retranslateBtn.textContent = "D\u1ECBch l\u1EA1i b\xE0i n\xE0y";
    retranslateBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      onRetranslate?.();
    });
    const optionsBtn = document.createElement("button");
    optionsBtn.type = "button";
    optionsBtn.className = "udemy-vi-btn";
    optionsBtn.textContent = "C\xE0i \u0111\u1EB7t";
    optionsBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      onOpenOptions?.();
    });
    toolbar.append(modeBtn, retranslateBtn, optionsBtn);
    const statusBox = document.createElement("div");
    statusBox.className = "udemy-vi-status";
    statusBox.setAttribute("role", "status");
    const toastBox = document.createElement("div");
    toastBox.className = "udemy-vi-toast";
    toastBox.setAttribute("role", "status");
    const subtitleBox = document.createElement("div");
    subtitleBox.className = "udemy-vi-subtitles";
    const enLine = document.createElement("div");
    enLine.className = "udemy-vi-line udemy-vi-en";
    const viLine = document.createElement("div");
    viLine.className = "udemy-vi-line udemy-vi-vi";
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
      host.style.setProperty("--udemy-vi-font-size", `${fontSize}px`);
      host.style.setProperty("--udemy-vi-en-size", `${enSize}px`);
      host.style.setProperty("--udemy-vi-bottom", `${bottom}px`);
      modeBtn.textContent = DISPLAY_MODE_LABELS[currentSettings.displayMode] ?? "Song ng\u1EEF";
      renderCue(currentCue);
    };
    const renderCue = (cue) => {
      currentCue = cue ?? null;
      if (!currentCue || currentSettings.displayMode === DISPLAY_MODES.OFF) {
        subtitleBox.classList.remove("visible");
        enLine.style.display = "none";
        viLine.style.display = "none";
        return;
      }
      const showEn = currentSettings.displayMode === DISPLAY_MODES.BILINGUAL && Boolean(currentCue.en);
      const showVi = Boolean(currentCue.vi);
      enLine.textContent = currentCue.en ?? "";
      viLine.textContent = currentCue.vi ?? "";
      enLine.style.display = showEn ? "block" : "none";
      viLine.style.display = showVi ? "block" : "none";
      if (showEn || showVi) {
        subtitleBox.classList.add("visible");
      } else {
        subtitleBox.classList.remove("visible");
      }
    };
    const setStatus = (message, { isError = false, loading = false } = {}) => {
      retranslateBtn.disabled = loading;
      if (!message) {
        statusBox.textContent = "";
        statusBox.classList.remove("visible", "error");
        return;
      }
      subtitleBox.classList.remove("visible");
      statusBox.textContent = message;
      statusBox.classList.add("visible");
      statusBox.classList.toggle("error", isError);
    };
    const showToast = (message, durationMs = 3200) => {
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
      if (!message) {
        toastBox.classList.remove("visible");
        return;
      }
      toastBox.textContent = message;
      toastBox.classList.add("visible");
      toastTimer = setTimeout(() => {
        toastBox.classList.remove("visible");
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
      destroy
    };
  }

  // src/content.js
  var PLAYER_SELECTORS = Object.freeze({
    VIDEO: "video",
    PLAYER_CONTAINER: '[data-purpose="shaka-video-player"], [data-purpose="video-player"]'
  });
  async function initContent(runtime) {
    console.log("[UdemyVi] loaded");
    try {
      const response = await runtime.sendMessage({ type: "PING" });
      if (response?.ok) {
        console.log("[UdemyVi]", response.data);
      } else {
        console.warn("[UdemyVi] Ph\u1EA3n h\u1ED3i ping kh\xF4ng h\u1EE3p l\u1EC7:", response?.error ?? "kh\xF4ng r\xF5 l\u1ED7i");
      }
      return response;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.warn("[UdemyVi] Kh\xF4ng k\u1EBFt n\u1ED1i \u0111\u01B0\u1EE3c background:", errorMessage);
      return { ok: false, error: errorMessage };
    }
  }
  function findPlayerPairNow() {
    const container = document.querySelector(PLAYER_SELECTORS.PLAYER_CONTAINER);
    const video = container?.querySelector(PLAYER_SELECTORS.VIDEO) ?? document.querySelector(PLAYER_SELECTORS.VIDEO);
    if (video && container) {
      return { video, container };
    }
    if (video && video.parentElement) {
      return { video, container: video.parentElement };
    }
    return null;
  }
  function waitForPlayerElements(timeoutMs = 2e4) {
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
  function getLectureKeyFromUrl(url) {
    const parsed = parseLectureUrl(url);
    return parsed ? `${parsed.courseSlug}:${parsed.lectureId}` : "";
  }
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
      if (typeof original !== "function") return;
      history[methodName] = function wrappedHistory(...args) {
        const result = original.apply(this, args);
        queueMicrotask(check);
        return result;
      };
    };
    wrapHistory("pushState");
    wrapHistory("replaceState");
    window.addEventListener("popstate", check);
    setInterval(check, 1e3);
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
      if (!Number.isFinite(sec) || sec <= 0) return "v\xE0i gi\xE2y n\u1EEFa";
      const rounded = Math.max(1, Math.round(sec));
      if (rounded < 60) return `~${rounded} gi\xE2y`;
      const mins = Math.floor(rounded / 60);
      const rem = rounded % 60;
      return rem > 0 ? `~${mins} ph\xFAt ${rem} gi\xE2y` : `~${mins} ph\xFAt`;
    };
    const renderLoadingEta = () => {
      const pct = etaState.percent > 0 ? ` ${etaState.percent}%` : "";
      const etaLabel = etaState.initialized ? etaState.remainingSec > 0 ? ` (c\xF2n ${formatEta(etaState.remainingSec)})` : " (s\u1EAFp ho\xE0n th\xE0nh\u2026)" : "";
      activeOverlay?.setStatus(`\u0110ang t\u1EA3i d\u1EEF li\u1EC7u\u2026${pct}${etaLabel}`, { loading: true });
    };
    const stopEtaTimer = () => {
      if (etaTimer) {
        clearInterval(etaTimer);
        etaTimer = null;
      }
      etaState = { percent: 0, remainingSec: 0, initialized: false };
    };
    const updateEta = (percent, etaSeconds) => {
      const nextPercent = typeof percent === "number" ? percent : 0;
      const nextSec = typeof etaSeconds === "number" && Number.isFinite(etaSeconds) ? etaSeconds : 0;
      if (etaState.initialized && nextPercent === 0 && etaState.percent === 0) {
        return;
      }
      const adjustedSec = etaState.initialized && nextSec > etaState.remainingSec && nextPercent < 100 ? Math.round((etaState.remainingSec + nextSec) / 2) : nextSec;
      etaState = {
        percent: nextPercent,
        remainingSec: nextPercent >= 100 ? 0 : adjustedSec,
        initialized: true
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
        }, 1e3);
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
        activeVideo.removeEventListener("timeupdate", syncSubtitleToVideo);
        activeVideo.removeEventListener("seeked", syncSubtitleToVideo);
      }
      activeVideo = video;
      activeVideo.addEventListener("timeupdate", syncSubtitleToVideo);
      activeVideo.addEventListener("seeked", syncSubtitleToVideo);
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
          cssUrl: chrome.runtime.getURL("dist/overlay.css"),
          settings,
          onCycleMode: () => void cycleDisplayMode(),
          onRetranslate: () => void loadLecture(location.href, true),
          onOpenOptions: () => void chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" })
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
        activeOverlay?.setStatus("");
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
        console.warn("[UdemyVi] L\u1ED7i l\u1EA5y ph\u1EE5 \u0111\u1EC1 Udemy:", msg);
        const fallbackPlayer = findPlayerPairNow();
        if (fallbackPlayer) {
          ensureOverlayMounted(fallbackPlayer);
          activeOverlay?.setStatus(msg, { isError: true });
        }
        return;
      }
      if (currentRun !== loadCounter) return;
      if (lectureInfo.status === "no_video" || lectureInfo.status === "not_lecture") {
        activeOverlay?.setStatus("");
        activeOverlay?.renderCue(null);
        return;
      }
      const player = await waitForPlayerElements();
      if (currentRun !== loadCounter) return;
      if (!player) {
        console.warn("[UdemyVi] Kh\xF4ng t\xECm th\u1EA5y khung tr\xECnh ph\xE1t video Udemy.");
        return;
      }
      ensureOverlayMounted(player);
      if (lectureInfo.status === "no_caption" || !lectureInfo.caption) {
        activeOverlay.setStatus("B\xE0i n\xE0y kh\xF4ng c\xF3 ph\u1EE5 \u0111\u1EC1 ti\u1EBFng Anh g\u1ED1c.");
        return;
      }
      activeOverlay.setStatus("\u0110ang t\u1EA3i d\u1EEF li\u1EC7u\u2026", { loading: true });
      let response;
      try {
        response = await chrome.runtime.sendMessage({
          type: forceRetranslate ? "RETRANSLATE_LECTURE" : "LOAD_LECTURE",
          captionUrl: lectureInfo.caption.url,
          courseId: lectureInfo.courseId,
          courseTitle: lectureInfo.courseTitle,
          lectureId: lectureInfo.lectureId,
          lectureTitle: lectureInfo.lectureTitle
        });
      } catch (error) {
        if (currentRun !== loadCounter) return;
        stopEtaTimer();
        const raw = error instanceof Error ? error.message : String(error);
        console.warn("[UdemyVi] L\u1ED7i k\u1EBFt n\u1ED1i service worker:", raw);
        const friendly = raw.includes("Extension context invalidated") ? "Ti\u1EC7n \xEDch v\u1EEBa \u0111\u01B0\u1EE3c t\u1EA3i l\u1EA1i \u2014 vui l\xF2ng b\u1EA5m F5 tr\xEAn trang Udemy." : 'M\u1EA5t k\u1EBFt n\u1ED1i t\u1EDBi n\u1EC1n ti\u1EC7n \xEDch \u2014 vui l\xF2ng b\u1EA5m "D\u1ECBch l\u1EA1i b\xE0i n\xE0y" ho\u1EB7c F5.';
        activeOverlay?.setStatus(friendly, { isError: true });
        return;
      }
      if (currentRun !== loadCounter) return;
      stopEtaTimer();
      const latestPlayer = findPlayerPairNow() ?? player;
      ensureOverlayMounted(latestPlayer);
      if (!response?.ok) {
        console.warn("[UdemyVi] L\u1ED7i d\u1ECBch b\xE0i h\u1ECDc:", response?.error);
        activeOverlay.setStatus(response?.error ?? "Kh\xF4ng d\u1ECBch \u0111\u01B0\u1EE3c ph\u1EE5 \u0111\u1EC1 b\xE0i n\xE0y.", {
          isError: true
        });
        return;
      }
      activeCues = response.data.cues ?? [];
      activeOverlay.setStatus("");
      activeOverlay.showToast(
        response.data.fromCache ? "\u2713 Ho\xE0n th\xE0nh! (\u0111\xE3 t\u1EA3i t\u1EEB b\u1ED9 nh\u1EDB \u0111\u1EC7m)" : "\u2713 Ho\xE0n th\xE0nh! Ph\u1EE5 \u0111\u1EC1 \u0111\xE3 s\u1EB5n s\xE0ng."
      );
      console.log(
        `[UdemyVi] S\u1EB5n s\xE0ng ${activeCues.length} c\xE2u ph\u1EE5 \u0111\u1EC1 (b\xE0i ${lectureInfo.lectureId}, cache=${response.data.fromCache}).`
      );
      syncSubtitleToVideo();
    };
    chrome.runtime.onMessage.addListener((message) => {
      if (message?.type === "TRANSLATION_PROGRESS" && String(message.lectureId) === String(activeLectureId)) {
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
    window.addEventListener("keydown", (event) => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "v") {
        const target = event.target;
        const isEditable = target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
        if (isEditable) return;
        event.preventDefault();
        void cycleDisplayMode();
      }
    });
    watchSpaNavigation((nextUrl) => {
      console.log("[UdemyVi] Ph\xE1t hi\u1EC7n chuy\u1EC3n b\xE0i tr\xEAn Udemy.");
      void loadLecture(nextUrl, false);
    });
    void loadLecture(location.href, false);
  }
  if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage && typeof window !== "undefined") {
    void bootstrapUdemyPlayer();
  }
})();
//# sourceMappingURL=content.js.map
