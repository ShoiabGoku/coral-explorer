// Inline every <script src="..."></script> from src/page.html into one self-contained index.html.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');
let html = readFileSync(join(src, 'page.html'), 'utf8');
const used = [];
// a function replacer, so "$&" and similar sequences inside the JS are inserted literally
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, file) => {
  const js = readFileSync(join(src, file), 'utf8');
  if (/<\/script/i.test(js)) throw new Error(`${file} contains "</script", which would end the inline block early`);
  used.push(file);
  return `<script>\n${js}\n</script>`;
});
if (/<script[^>]+src=/i.test(html)) throw new Error('an external script is still referenced');
if (!html.startsWith('<!DOCTYPE html>')) throw new Error('page must start with <!DOCTYPE html>');
writeFileSync(join(root, 'index.html'), html);
console.log(`index.html: ${(Buffer.byteLength(html) / 1024).toFixed(1)} KiB, inlined ${used.join(', ')}`);
