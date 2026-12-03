import commonIt from '../../glossary/common-it.json' with { type: 'json' };
import powerBi from '../../glossary/power-bi.json' with { type: 'json' };
import dataEngineering from '../../glossary/data-engineering.json' with { type: 'json' };
import aws from '../../glossary/aws.json' with { type: 'json' };
import databricks from '../../glossary/databricks.json' with { type: 'json' };
import ibm from '../../glossary/ibm.json' with { type: 'json' };

/**
 * Bản đồ toàn bộ file glossary được đóng gói sẵn theo mã chủ đề.
 */
export const GLOSSARY_BUNDLES = Object.freeze({
  'common-it': commonIt,
  'power-bi': powerBi,
  'data-engineering': dataEngineering,
  aws,
  databricks,
  ibm,
});

/**
 * Danh sách chủ đề để hiển thị trên trang cài đặt.
 */
export const GLOSSARY_TOPICS = Object.freeze([
  { id: 'common-it', label: 'IT chung (luôn bật)', alwaysOn: true },
  { id: 'power-bi', label: 'Power BI / DAX / Power Query', alwaysOn: false },
  { id: 'data-engineering', label: 'Data Engineering / ETL / Kafka / Airflow', alwaysOn: false },
  { id: 'aws', label: 'AWS (S3, Glue, Athena, Redshift…)', alwaysOn: false },
  { id: 'databricks', label: 'Databricks / Spark / Delta Lake', alwaysOn: false },
  { id: 'ibm', label: 'IBM Cloud / Db2 / watsonx', alwaysOn: false },
]);

const TOPIC_MATCHERS = [
  {
    topic: 'power-bi',
    pattern: /power\s*bi|pl-?300|70-?778|\bdax\b|power\s*query/i,
  },
  {
    topic: 'aws',
    pattern: /\baws\b|amazon\s+web\s+services|\bredshift\b|\bathena\b|\bkinesis\b|\bs3\b/i,
  },
  {
    topic: 'databricks',
    pattern: /databricks|delta\s*lake|unity\s*catalog|\bpyspark\b|\bspark\b/i,
  },
  {
    topic: 'ibm',
    pattern: /\bibm\b|\bwatsonx?\b|\bdb2\b|\bcognos\b|\bdatastage\b/i,
  },
  {
    topic: 'data-engineering',
    pattern: /data\s*engineer|\betl\b|\belt\b|\bkafka\b|\bairflow\b|lakehouse|data\s*warehouse|\bdbt\b/i,
  },
];

/**
 * Tự đoán các chủ đề glossary phù hợp từ tên khóa học.
 * Luôn bắt đầu bằng `common-it`.
 * @param {string} [courseTitle='']
 * @returns {string[]}
 */
export function detectTopics(courseTitle = '') {
  const title = typeof courseTitle === 'string' ? courseTitle : '';
  const topics = ['common-it'];

  for (const { topic, pattern } of TOPIC_MATCHERS) {
    if (pattern.test(title)) {
      topics.push(topic);
    }
  }

  return topics;
}

/**
 * Gộp danh sách thuật ngữ theo tên khóa học hoặc danh sách chủ đề bật thủ công.
 * `common-it` luôn được nạp trước; trùng `en` (không phân biệt hoa thường) thì chủ đề cụ thể thắng.
 * @param {string} [courseTitle='']
 * @param {string[] | null | undefined} [enabledTopics]
 * @returns {Array<{ en: string, keep: boolean, vi_note?: string, vi?: string }>}
 */
export function buildGlossary(courseTitle = '', enabledTopics) {
  const selectedTopics = resolveTopics(courseTitle, enabledTopics);
  const merged = new Map();

  for (const topic of selectedTopics) {
    const bundle = GLOSSARY_BUNDLES[topic];
    if (!bundle || !Array.isArray(bundle.terms)) continue;

    for (const term of bundle.terms) {
      if (!term || typeof term.en !== 'string' || !term.en.trim()) continue;
      const key = term.en.trim().toLowerCase();
      merged.set(key, { ...term });
    }
  }

  return Array.from(merged.values());
}

/**
 * Tạo chuỗi phiên bản glossary ổn định, tự đổi khi nội dung hoặc phiên bản thuật ngữ thay đổi.
 * Dùng làm một phần khóa cache.
 * @param {Array<{ en: string, keep: boolean, vi_note?: string, vi?: string }> | null} [terms]
 * @returns {string}
 */
export function glossaryVersion(terms = null) {
  const payload = Array.isArray(terms)
    ? terms
    : Object.keys(GLOSSARY_BUNDLES)
        .sort()
        .map((topic) => ({
          topic,
          version: GLOSSARY_BUNDLES[topic].version,
          terms: GLOSSARY_BUNDLES[topic].terms,
        }));

  const serialized = JSON.stringify(payload);
  const hash = fnv1aHex(serialized);

  if (Array.isArray(terms)) {
    return `g-${terms.length}-${hash}`;
  }

  const versionSum = Object.values(GLOSSARY_BUNDLES).reduce(
    (sum, bundle) => sum + (Number(bundle.version) || 0),
    0,
  );
  return `g-v${versionSum}-${hash}`;
}

/**
 * Xác định danh sách chủ đề thực tế sẽ nạp, đảm bảo `common-it` đứng đầu và không trùng lặp.
 * @param {string} courseTitle
 * @param {string[] | null | undefined} enabledTopics
 * @returns {string[]}
 */
export function resolveTopics(courseTitle = '', enabledTopics) {
  const rawTopics = Array.isArray(enabledTopics)
    ? ['common-it', ...enabledTopics]
    : detectTopics(courseTitle);

  const unique = [];
  for (const topic of rawTopics) {
    if (topic === 'common-it' && unique.includes('common-it')) continue;
    if (GLOSSARY_BUNDLES[topic] && !unique.includes(topic)) {
      unique.push(topic);
    }
  }

  if (!unique.includes('common-it')) {
    unique.unshift('common-it');
  }

  return unique;
}

/**
 * Hàm băm FNV-1a 32-bit thuần JS trả về chuỗi hex 8 ký tự.
 * @param {string} input
 * @returns {string}
 */
function fnv1aHex(input) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
