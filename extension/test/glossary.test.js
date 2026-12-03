import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildGlossary,
  detectTopics,
  glossaryVersion,
  resolveTopics,
} from '../src/glossary.js';

describe('glossary.js — nạp và gộp bảng thuật ngữ', () => {
  it('luôn bật common-it và tự chọn chủ đề đúng theo từ khóa tên khóa', () => {
    assert.deepEqual(
      detectTopics('PL-300 certification prep: Microsoft Power BI Data Analyst'),
      ['common-it', 'power-bi'],
    );
    assert.deepEqual(
      detectTopics('AWS Certified Data Engineer with Kafka and Airflow'),
      ['common-it', 'aws', 'data-engineering'],
    );
    assert.deepEqual(
      detectTopics('Databricks Lakehouse & Apache Spark'),
      ['common-it', 'databricks', 'data-engineering'],
    );
    assert.deepEqual(
      detectTopics('IBM Data Engineering with Db2 and watsonx'),
      ['common-it', 'ibm', 'data-engineering'],
    );
    assert.deepEqual(detectTopics('General Python Basics'), ['common-it']);
  });

  it('cho phép bật chủ đề thủ công nhưng luôn giữ common-it đứng đầu', () => {
    assert.deepEqual(resolveTopics('Power BI', ['aws']), ['common-it', 'aws']);
    assert.deepEqual(resolveTopics('Power BI', []), ['common-it']);
  });

  it('khi trùng en (không phân biệt hoa thường), chủ đề cụ thể thắng common-it', () => {
    const merged = buildGlossary('Microsoft Power BI');
    const dashboards = merged.filter((t) => t.en.toLowerCase() === 'dashboard');

    assert.equal(dashboards.length, 1);
    assert.equal(dashboards[0].vi_note, 'trang ghim các visual');
  });

  it('chỉ giữ một mục cho mỗi thuật ngữ trùng không phân biệt hoa thường giữa nhiều chủ đề', () => {
    const merged = buildGlossary('', ['data-engineering', 'databricks']);
    const lakehouses = merged.filter((t) => t.en.toLowerCase() === 'lakehouse');
    assert.equal(lakehouses.length, 1);
  });

  it('glossaryVersion() ổn định với cùng nội dung và thay đổi khi nội dung đổi', () => {
    const v1 = glossaryVersion();
    const v2 = glossaryVersion();
    assert.equal(v1, v2);
    assert.match(v1, /^g-v\d+-[0-9a-f]{8}$/);

    const listA = buildGlossary('Power BI');
    const listB = [...listA, { en: 'custom term', keep: true, vi_note: 'thuật ngữ mới' }];
    assert.notEqual(glossaryVersion(listA), glossaryVersion(listB));
  });
});
