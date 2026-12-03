const UDEMY_ORIGIN = 'https://www.udemy.com';
const LECTURE_PATH_RE = /^\/course\/([^/?#]+)\/learn\/lecture\/(\d+)(?:\/|$)/;

/** @type {Map<string, { courseId: number, courseTitle: string, locale: string }>} */
const courseCache = new Map();

/**
 * Tách `courseSlug` và `lectureId` từ URL hoặc `pathname` của trang bài học Udemy.
 * Tự động loại bỏ `#hash` và `?query`.
 * @param {string} urlOrPathname
 * @returns {{ courseSlug: string, lectureId: string } | null}
 */
export function parseLectureUrl(urlOrPathname) {
  if (typeof urlOrPathname !== 'string' || !urlOrPathname.trim()) {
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
    pathname = pathname.split('#')[0].split('?')[0];
  }

  const match = pathname.match(LECTURE_PATH_RE);
  if (!match) {
    return null;
  }

  return {
    courseSlug: decodeURIComponent(match[1]),
    lectureId: match[2],
  };
}

/**
 * Chọn phụ đề tiếng Anh tốt nhất từ mảng `asset.captions` của Udemy.
 * Chỉ lấy `status === 1`, dựa vào `source` (KHÔNG dựa vào `title`).
 * Ưu tiên: `en_US manual` → `en_* manual` → `en_US auto` → `en_* auto`.
 * @param {Array<{ id?: number, locale_id?: string, source?: string, status?: number, url?: string, created?: string, video_label?: string }>} captions
 * @returns {{ id?: number, locale_id: string, source?: string, status: number, url: string, created?: string, video_label?: string } | null}
 */
export function selectEnglishCaption(captions) {
  if (!Array.isArray(captions) || captions.length === 0) {
    return null;
  }

  const eligible = captions.filter(
    (item) =>
      item &&
      item.status === 1 &&
      typeof item.locale_id === 'string' &&
      item.locale_id.toLowerCase().startsWith('en') &&
      typeof item.url === 'string' &&
      item.url.length > 0,
  );

  if (eligible.length === 0) {
    return null;
  }

  const score = (caption) => {
    const isEnUs = caption.locale_id.toLowerCase() === 'en_us';
    const isManual = caption.source === 'manual';
    if (isManual && isEnUs) return 4;
    if (isManual) return 3;
    if (isEnUs) return 2;
    return 1;
  };

  eligible.sort((a, b) => score(b) - score(a));
  return eligible[0];
}

/**
 * Xóa cache `courseSlug -> courseInfo` trong bộ nhớ (chủ yếu dùng khi test).
 */
export function clearCourseCache() {
  courseCache.clear();
}

/**
 * Lấy `courseId`, `courseTitle`, `locale` từ `courseSlug` bằng cookie đăng nhập Udemy.
 * URL theo đúng `docs/udemy-api-notes.md` mục 1.
 * @param {string} courseSlug
 * @param {typeof fetch} [fetchImpl=fetch]
 * @returns {Promise<{ courseId: number, courseTitle: string, locale: string }>}
 */
export async function fetchCourseInfo(courseSlug, fetchImpl = fetch) {
  if (courseCache.has(courseSlug)) {
    return courseCache.get(courseSlug);
  }

  const endpoint = `${UDEMY_ORIGIN}/api-2.0/courses/${encodeURIComponent(courseSlug)}/?fields[course]=id,title,locale`;
  const response = await fetchImpl(endpoint, { credentials: 'include' });

  if (!response.ok) {
    throw new Error(`Không lấy được thông tin khóa học Udemy (HTTP ${response.status}).`);
  }

  const data = await response.json();
  if (!data || typeof data.id !== 'number') {
    throw new Error('Phản hồi thông tin khóa học Udemy không hợp lệ.');
  }

  const info = {
    courseId: data.id,
    courseTitle: typeof data.title === 'string' ? data.title : '',
    locale: typeof data.locale?.locale === 'string' ? data.locale.locale : '',
  };

  courseCache.set(courseSlug, info);
  return info;
}

/**
 * Lấy thông tin phụ đề tiếng Anh của một bài học.
 * URL theo đúng `docs/udemy-api-notes.md` mục 2.
 * Không lưu và không log URL `.vtt` có chữ ký.
 * @param {number | string} courseId
 * @param {number | string} lectureId
 * @param {typeof fetch} [fetchImpl=fetch]
 * @returns {Promise<{
 *   status: 'ok' | 'no_video' | 'no_caption',
 *   assetType: string,
 *   assetId: number | null,
 *   lectureTitle: string,
 *   caption: { id?: number, locale_id: string, source?: string, status: number, url: string, created?: string } | null
 * }>}
 */
export async function fetchLectureCaption(courseId, lectureId, fetchImpl = fetch) {
  const endpoint =
    `${UDEMY_ORIGIN}/api-2.0/users/me/subscribed-courses/${encodeURIComponent(String(courseId))}` +
    `/lectures/${encodeURIComponent(String(lectureId))}/` +
    `?fields[lecture]=title,asset&fields[asset]=captions,asset_type,time_estimation`;

  const response = await fetchImpl(endpoint, { credentials: 'include' });
  if (!response.ok) {
    throw new Error(`Không lấy được phụ đề bài học từ Udemy (HTTP ${response.status}).`);
  }

  const data = await response.json();
  const lectureTitle = typeof data?.title === 'string' ? data.title : '';
  const asset = data?.asset ?? null;
  const assetType = typeof asset?.asset_type === 'string' ? asset.asset_type : 'Unknown';
  const assetId = typeof asset?.id === 'number' ? asset.id : null;

  if (assetType !== 'Video') {
    return {
      status: 'no_video',
      assetType,
      assetId,
      lectureTitle,
      caption: null,
    };
  }

  const caption = selectEnglishCaption(asset?.captions ?? []);
  if (!caption) {
    return {
      status: 'no_caption',
      assetType,
      assetId,
      lectureTitle,
      caption: null,
    };
  }

  return {
    status: 'ok',
    assetType,
    assetId,
    lectureTitle,
    caption,
  };
}

/**
 * Luồng đầy đủ từ URL trang học Udemy tới thông tin phụ đề tiếng Anh của bài hiện tại.
 * @param {string} urlOrPathname
 * @param {typeof fetch} [fetchImpl=fetch]
 */
export async function fetchLectureCaptionForUrl(urlOrPathname, fetchImpl = fetch) {
  const parsed = parseLectureUrl(urlOrPathname);
  if (!parsed) {
    return { status: 'not_lecture' };
  }

  const course = await fetchCourseInfo(parsed.courseSlug, fetchImpl);
  const lecture = await fetchLectureCaption(course.courseId, parsed.lectureId, fetchImpl);

  return {
    ...lecture,
    courseSlug: parsed.courseSlug,
    courseId: course.courseId,
    courseTitle: course.courseTitle,
    lectureId: parsed.lectureId,
  };
}
