// 打包成 B 站 Toy 能直接上传的 zip：npm run build → dist/ 和 xiuxiu-battle-toy.zip
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'dist'), zip = path.join(root, 'xiuxiu-battle-toy.zip');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const files = [];
const save = (f, text) => { fs.writeFileSync(path.join(out, f), text); files.push([f, Buffer.from(text)]); return f; };
/** 文件名带内容指纹，更新后不会读到旧缓存 */
const put = (name, ext, text) => save(`assets/${name}-${createHash('sha256').update(text).digest('hex').slice(0, 10)}.${ext}`, text);
const make = async (entry, o = {}) => (await build({ entryPoints: [path.join(root, entry)], bundle: true, minify: true, write: false, legalComments: 'none', charset: 'utf8', target: entry.endsWith('css') ? ['chrome80', 'safari13'] : 'es2020', logLimit: 5, loader: { '.woff2': 'dataurl' }, ...o })).outputFiles[0].text;

// 打成普通脚本、字体写进样式表：沙箱 iframe 里没有同源权限时也能加载
const js = put('game', 'js', await make('client/main.js', { format: 'iife' })), css = put('style', 'css', await make('client/style.css')), font = put('font', 'css', await make('client/font.css'));
put('licenses', 'txt', `three.js\n\n${read('vendor/three.LICENSE')}\n\n${'-'.repeat(60)}\n\nFusion Pixel Font\n\n${read('assets/fusion-pixel.LICENSE')}`);
let html = read('index.html');
for (const [a, b] of [['href="client/style.css"', `href="${css}"`], ['href="client/font.css"', `href="${font}"`], ['<script type="module" src="client/main.js">', `<script src="${js}">`]]) {
  if (!html.includes(a)) throw new Error('index.html 里缺少 ' + a);
  html = html.replace(a, b);
}
save('index.html', html);

// ── 标准 zip，根目录就是 index.html ──
const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = (b) => { let c = ~0; for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };
const body = [], index = [];
let at = 0;
for (const [f, data] of files.sort(([a], [b]) => (b === 'index.html') - (a === 'index.html') || (a < b ? -1 : 1))) {
  const name = Buffer.from(f), z = deflateRawSync(data, { level: 9 }), h = Buffer.alloc(30), c = Buffer.alloc(46);
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(crc32(data), 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(at, 42);
  body.push(h, name, z); index.push(c, name); at += 30 + name.length + z.length;
}
const dir = Buffer.concat(index), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
fs.writeFileSync(zip, Buffer.concat([...body, dir, end]));
for (const [f, d] of files) console.log(String(d.length).padStart(8), f);
console.log(String(fs.statSync(zip).size).padStart(8), path.basename(zip));
