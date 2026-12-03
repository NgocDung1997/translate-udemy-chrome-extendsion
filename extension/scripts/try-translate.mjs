import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseVtt, mergeSentences } from '../src/vtt.js';
import { buildGlossary } from '../src/glossary.js';
import {
  DEFAULT_MODEL_BY_PROVIDER,
  PROVIDERS,
  translateCues,
} from '../src/translator.js';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const SAMPLE_VTT = resolve(SCRIPT_DIR, '../test/fixtures/sample.vtt');

async function main() {
  const provider =
    process.env.UDEMY_VI_PROVIDER === PROVIDERS.CLAUDE ? PROVIDERS.CLAUDE : PROVIDERS.GEMINI;
  const apiKey =
    provider === PROVIDERS.CLAUDE
      ? process.env.ANTHROPIC_API_KEY
      : process.env.GEMINI_API_KEY;

  if (!apiKey) {
    const envVar = provider === PROVIDERS.CLAUDE ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY';
    console.error(`[UdemyVi] Thiếu biến môi trường ${envVar} (provider=${provider}).`);
    console.error('Ví dụ trong PowerShell:');
    console.error(`  $env:${envVar}="..."; npm.cmd run try-translate`);
    process.exitCode = 1;
    return;
  }

  const model = process.env.UDEMY_VI_MODEL || DEFAULT_MODEL_BY_PROVIDER[provider];
  const rawVtt = await readFile(SAMPLE_VTT, 'utf8');
  const cues = mergeSentences(parseVtt(rawVtt));
  const glossary = buildGlossary('PL-300 certification prep: Microsoft Power BI Data Analyst');

  console.log(`[UdemyVi] Bắt đầu dịch thử ${cues.length} câu bằng ${provider}/${model}...`);
  const translated = await translateCues({
    cues,
    glossary,
    courseTitle: 'PL-300 certification prep: Microsoft Power BI Data Analyst',
    lectureTitle: 'Sample Power BI DAX Measure Lecture',
    provider,
    model,
    apiKey,
    onProgress: ({ completed, total, percent }) => {
      console.log(`[UdemyVi] Tiến độ: ${completed}/${total} (${percent}%)`);
    },
  });

  const viById = new Map(translated.map((item) => [item.id, item.vi]));
  console.log('\n--- KẾT QUẢ DỊCH THỬ ---');
  for (const cue of cues) {
    console.log(`\n#${cue.id} [${cue.start}s - ${cue.end}s]`);
    console.log(`EN: ${cue.en}`);
    console.log(`VI: ${viById.get(cue.id) ?? '(thiếu)'}`);
  }
}

main().catch((error) => {
  console.error('[UdemyVi] Lỗi dịch thử:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
