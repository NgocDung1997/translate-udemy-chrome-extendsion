import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { cleanCueText, mergeSentences, parseTimestamp, parseVtt } from '../src/vtt.js';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const SAMPLE_VTT_PATH = resolve(TEST_DIR, 'fixtures/sample.vtt');

describe('vtt.js — đọc WebVTT và ghép câu', () => {
  it('đọc đúng mốc thời gian mm:ss.mmm và hh:mm:ss.mmm', () => {
    assert.equal(parseTimestamp('00:01.590'), 1.59);
    assert.equal(parseTimestamp('02:30.000'), 150);
    assert.equal(parseTimestamp('01:02:03.450'), 3723.45);
    assert.equal(parseTimestamp('00:10,250'), 10.25);
  });

  it('bỏ thẻ <v>, <c>, <i>, <b> và giải mã entity HTML', () => {
    assert.equal(
      cleanCueText('<v Instructor>Go to <i>Home</i> &amp; click <c.yellow>Transform</c></v>'),
      'Go to Home & click Transform',
    );
  });

  it('đọc được phụ đề dạng auto (không có số thứ tự cue) và bỏ dòng trống/NOTE', () => {
    const autoVtt = [
      'WEBVTT',
      '',
      'NOTE auto generated captions',
      '',
      '00:00:01.000 --> 00:00:03.500 align:start position:0%',
      'In this video we explore Power Query.',
      '',
      '00:00:03.500 --> 00:00:05.000',
      '   ',
      '',
      '00:00:05.000 --> 00:00:07.200',
      'Let us load a CSV file.',
    ].join('\r\n');

    const cues = parseVtt(autoVtt);
    assert.equal(cues.length, 2);
    assert.deepEqual(cues[0], {
      start: 1,
      end: 3.5,
      text: 'In this video we explore Power Query.',
    });
    assert.deepEqual(cues[1], {
      start: 5,
      end: 7.2,
      text: 'Let us load a CSV file.',
    });
  });

  it('ghép câu theo dấu . ? ! và đánh id từ 1', () => {
    const cues = [
      { start: 0.1, end: 1.5, text: 'In this lecture' },
      { start: 1.5, end: 3.2, text: 'we build a star schema.' },
      { start: 3.3, end: 5.0, text: 'Ready to start?' },
      { start: 5.1, end: 6.8, text: 'Let us go!' },
    ];

    const sentences = mergeSentences(cues);
    assert.deepEqual(sentences, [
      { id: 1, start: 0.1, end: 3.2, en: 'In this lecture we build a star schema.' },
      { id: 2, start: 3.3, end: 5.0, en: 'Ready to start?' },
      { id: 3, start: 5.1, end: 6.8, en: 'Let us go!' },
    ]);
  });

  it('tự ngắt câu khi không có dấu kết thúc và tổng thời lượng vượt 8 giây', () => {
    const cues = [
      { start: 0, end: 3, text: 'First part of a long explanation' },
      { start: 3, end: 6, text: 'second part without punctuation' },
      { start: 6, end: 9.5, text: 'third part pushes past eight seconds' },
      { start: 9.5, end: 12, text: 'final part ends here.' },
    ];

    const sentences = mergeSentences(cues);
    assert.equal(sentences.length, 2);
    assert.deepEqual(sentences[0], {
      id: 1,
      start: 0,
      end: 6,
      en: 'First part of a long explanation second part without punctuation',
    });
    assert.deepEqual(sentences[1], {
      id: 2,
      start: 6,
      end: 12,
      en: 'third part pushes past eight seconds final part ends here.',
    });
  });

  it('xử lý an toàn khi đầu vào rỗng hoặc không hợp lệ', () => {
    assert.deepEqual(parseVtt(''), []);
    assert.deepEqual(parseVtt('WEBVTT\n\n'), []);
    assert.deepEqual(mergeSentences([]), []);
  });

  it('đọc và ghép đúng file fixture giả lập sample.vtt', async () => {
    const raw = await readFile(SAMPLE_VTT_PATH, 'utf8');
    const cues = parseVtt(raw);
    assert.equal(cues.length, 8);

    const sentences = mergeSentences(cues);
    assert.equal(sentences.length, 5);
    assert.deepEqual(sentences[0], {
      id: 1,
      start: 0.2,
      end: 4.45,
      en: 'Welcome back to our Power BI lesson on creating a DAX measure.',
    });
    assert.deepEqual(sentences[1], {
      id: 2,
      start: 4.5,
      end: 8.15,
      en: 'First, open the Admin portal and check your sensitivity label policy!',
    });
    assert.deepEqual(sentences[2], {
      id: 3,
      start: 8.5,
      end: 10.3,
      en: 'Why do we prefer a measure over a calculated column?',
    });
    assert.equal(sentences[3].id, 4);
    assert.equal(sentences[3].start, 10.6);
    assert.equal(sentences[3].end, 16.5);
    assert.equal(sentences[4].id, 5);
    assert.equal(sentences[4].start, 16.5);
    assert.equal(sentences[4].end, 19.8);
  });
});
