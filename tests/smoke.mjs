// 冒煙測試：以本機靜態伺服器載入 index.html，在桌機／iPad／手機尺寸檢查
//   1) 頁面無 JavaScript 錯誤  2) 標題存在  3) 遊戲專屬檢查（tests/game-checks.mjs，可選）
// 用法：npm test        （CI 與 AI 代理提交 PR 前都必須通過）
// 截圖輸出到 test-results/，供人工或審查者比對。
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'test-results');
fs.mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: 'desktop', width: 1366, height: 820, touch: false },
  { name: 'ipad-landscape', width: 1024, height: 690, touch: true },
  { name: 'ipad-portrait', width: 768, height: 950, touch: true },
  { name: 'phone-portrait', width: 390, height: 750, touch: true }
];

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.normalize(path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end(); return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/index.html`;

let gameChecks = null;
const checksFile = path.join(ROOT, 'tests', 'game-checks.mjs');
if (fs.existsSync(checksFile)) gameChecks = (await import(pathToFileURL(checksFile).href)).default;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const results = [];

for (const vp of VIEWPORTS) {
  const problems = [];
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    hasTouch: vp.touch, isMobile: vp.touch, deviceScaleFactor: 1
  });
  const page = await context.newPage();
  // 外部字型不納入測試（離線環境也能跑）
  await page.route(u => /fonts\.(googleapis|gstatic)\.com/.test(u.href), r => r.abort());
  page.on('pageerror', e => problems.push(`JS 錯誤：${e.message}`));
  page.on('console', m => {
    if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) problems.push(`console.error：${m.text()}`);
  });
  try {
    await page.goto(BASE, { waitUntil: 'load', timeout: 20000 });
    await page.waitForTimeout(800);
    if (!(await page.title()).trim()) problems.push('頁面沒有標題');
    if (gameChecks) {
      const fail = msg => problems.push(msg);
      await gameChecks({ page, vp, fail });
    }
  } catch (e) {
    problems.push(`執行失敗：${e.message.split('\n')[0]}`);
  }
  await page.screenshot({ path: path.join(OUT, `${vp.name}.png`) }).catch(() => {});
  await context.close();
  results.push({ vp, problems });
}

await browser.close();
server.close();

let failed = 0;
console.log('\n冒煙測試結果');
for (const { vp, problems } of results) {
  const ok = problems.length === 0;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${vp.name.padEnd(16)} ${vp.width}x${vp.height}`);
  problems.forEach(p => console.log(`      - ${p}`));
}
console.log(`\n截圖：test-results/*.png`);
process.exit(failed ? 1 : 0);
