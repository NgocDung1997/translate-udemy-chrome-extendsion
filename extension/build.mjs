import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = dirname(fileURLToPath(import.meta.url));
const DIST_DIR = resolve(ROOT_DIR, 'dist');

const COMMON_OPTIONS = {
  bundle: true,
  platform: 'browser',
  target: ['chrome116'],
  sourcemap: true,
  logLevel: 'info',
};

/**
 * Đóng gói các entry point (content, background, options) và sao chép tài nguyên tĩnh ra dist/.
 * @returns {Promise<void>}
 */
export async function buildExtension() {
  await mkdir(DIST_DIR, { recursive: true });

  await Promise.all([
    build({
      ...COMMON_OPTIONS,
      entryPoints: [resolve(ROOT_DIR, 'src/content.js')],
      outfile: resolve(DIST_DIR, 'content.js'),
      format: 'iife',
    }),
    build({
      ...COMMON_OPTIONS,
      entryPoints: [resolve(ROOT_DIR, 'src/background.js')],
      outfile: resolve(DIST_DIR, 'background.js'),
      format: 'esm',
    }),
    build({
      ...COMMON_OPTIONS,
      entryPoints: [resolve(ROOT_DIR, 'src/options.js')],
      outfile: resolve(DIST_DIR, 'options.js'),
      format: 'iife',
    }),
    copyFile(resolve(ROOT_DIR, 'src/options.html'), resolve(DIST_DIR, 'options.html')),
    copyFile(resolve(ROOT_DIR, 'src/overlay.css'), resolve(DIST_DIR, 'overlay.css')),
  ]);

  console.log('[UdemyVi] Build hoàn tất -> dist/');
}

buildExtension().catch((error) => {
  console.error('[UdemyVi] Lỗi build:', error);
  process.exitCode = 1;
});
