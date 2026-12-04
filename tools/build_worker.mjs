// site/ 의 모든 파일을 worker/assets.gen.js 에 묶는다 (텍스트는 문자열, 바이너리는 base64).
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
const root = new URL('../site/', import.meta.url).pathname;
const TEXT = /\.(html|css|js|svg|txt|json)$/;
const files = [];
(function walk(d) { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : files.push(p); } })(root);
files.sort();
const out = ['// 자동 생성 파일: node tools/build_worker.mjs', 'const b = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));', 'export const ASSETS = {'];
for (const f of files) {
  const key = JSON.stringify('/' + relative(root, f));
  out.push(TEXT.test(f) ? `  ${key}: ${JSON.stringify(readFileSync(f, 'utf8'))},` : `  ${key}: b(${JSON.stringify(readFileSync(f).toString('base64'))}),`);
}
out.push('};', '');
writeFileSync(new URL('../worker/assets.gen.js', import.meta.url), out.join('\n'));
console.log(`bundled ${files.length} files`);
