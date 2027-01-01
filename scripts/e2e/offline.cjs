// オフライン: 一度ホームを開いただけで、サーバーが無くても全部遊べるか
// - Playwright の context.setOffline は Service Worker の通信を止めないので、
//   自前の静的サーバーで dist を配り、それを閉じて本当のオフラインにする
// - マジックメイクミラーの顔認識（wasm とモデル）は事前キャッシュに入れていないので、
//   オンラインのうちに一度だけ開いて（偽カメラ）ダウンロードさせ、オフラインでも動くことを確認する
const http = require('http');
const fs = require('fs');
const path = require('path');
const { launch, gotoHome, report, OUT } = require('./common.cjs');

const DIST = path.join(__dirname, '../../dist');
const PORT = Number(process.env.E2E_OFFLINE_PORT || 4190);
const BASE = `http://localhost:${PORT}/SagashimonoGame/`;
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.task': 'application/octet-stream',
};

const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, BASE).pathname).replace(/^\/SagashimonoGame\//, '');
  if (file === '') file = 'index.html';
  const full = path.join(DIST, file);
  if (!full.startsWith(DIST) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(full)] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});

const brokenImages = page => page.$$eval('img', imgs => imgs.filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src));

(async () => {
  await new Promise(resolve => server.listen(PORT, resolve));
  const { browser, page, errors } = await launch({ width: 390, height: 844 }, { fakeCamera: true });
  let ok = true;

  // オンラインではホームを開くだけ（さがしもの・ネジはずしは開かない）
  await gotoHome(page, `${BASE}?makeupdebug=1`);
  await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller !== null, null, { timeout: 20000 });

  // マジックメイクミラーだけは一度開いて、顔認識のデータをダウンロードさせる
  const openMirror = async () => {
    await page.click('text=マジックメイクミラー');
    await page.waitForSelector('.mmm-primary-button:not([disabled])', { timeout: 15000 });
    await page.click('text=カメラを つかう');
    await page.waitForFunction(() => window.__makeupDebug && window.__makeupDebug.loadState.phase === 'ready', null, { timeout: 90000 });
  };
  await openMirror();
  console.log('makeup model downloaded (online)');
  await page.click('button[aria-label="もどる"]');
  await page.click('button[aria-label="ホームへもどる"]');
  await page.waitForSelector('text=あそぶゲームをえらんでね');

  server.close();
  server.closeAllConnections();

  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('text=あそぶゲームをえらんでね', { timeout: 15000 });
  console.log('offline home OK');

  await page.click('text=さがしもの');
  await page.waitForSelector('text=パズルをえらんでね', { timeout: 15000 });
  await page.waitForTimeout(1500);
  let broken = await brokenImages(page);
  console.log('さがしもの一覧の絵（出なかった数）:', broken.length);
  if (broken.length) ok = false;
  await page.screenshot({ path: `${OUT}/offline-sagashimono-list.png` });

  // えを つくる（本物の Firebase のチャンク）も、オフラインで開いて固まらない（ログイン前の案内が出る）
  await page.click('button:has-text("えを つくる")');
  await page.waitForSelector('text=おうちのひとと ログイン', { timeout: 15000 });
  console.log('offline えを つくる OK（ログインの案内が出る）');
  await page.click('button[aria-label="もどる"]');
  await page.waitForSelector('text=パズルをえらんでね', { timeout: 15000 });

  await page.click('text=うみのなか');
  await page.waitForTimeout(1500);
  broken = await brokenImages(page);
  console.log('さがしものゲーム画面の絵（出なかった数）:', broken.length);
  if (broken.length) ok = false;
  await page.screenshot({ path: `${OUT}/offline-sagashimono-game.png` });

  await page.goto(BASE);
  await page.waitForSelector('text=あそぶゲームをえらんでね', { timeout: 15000 });
  await page.click('text=ネジはずし');
  await page.waitForSelector('text=ステージをえらんでね', { timeout: 15000 });
  await page.click('button[aria-label$="であそぶ"]');
  await page.waitForSelector('canvas', { timeout: 15000 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${OUT}/offline-neji.png` });
  console.log('offline neji OK');

  await page.goto(BASE);
  await page.waitForSelector('text=あそぶゲームをえらんでね', { timeout: 15000 });
  await page.click('text=よけよけロード');
  await page.click('button:has-text("はじめる")', { timeout: 15000 });
  await page.waitForSelector('.yoke-canvas', { timeout: 15000 });
  console.log('offline yoke OK');

  await page.goto(BASE);
  await page.waitForSelector('text=あそぶゲームをえらんでね', { timeout: 15000 });
  await page.click('text=ぐんぐん やまのぼり');
  await page.click('button[aria-label="うらやまに のぼる"]', { timeout: 15000 });
  await page.waitForSelector('.yama-canvas', { timeout: 15000 });
  console.log('offline yama OK');

  await page.goto(BASE);
  await page.waitForSelector('text=あそぶゲームをえらんでね', { timeout: 15000 });
  await page.click('text=こびとげーむ');
  await page.click('button[aria-label="そうげんへ いく"]', { timeout: 15000 });
  await page.waitForSelector('.kobito-canvas', { timeout: 15000 });
  broken = await brokenImages(page);
  console.log('offline kobito OK / 絵（出なかった数）:', broken.length);
  if (broken.length) ok = false;

  await page.goto(`${BASE}?makeupdebug=1`);
  await page.waitForSelector('text=あそぶゲームをえらんでね', { timeout: 15000 });
  await openMirror();
  const delegate = await page.evaluate(() => window.__makeupDebug.stats.delegate);
  console.log('offline makeup OK (face model from cache, delegate', delegate + ')');
  await page.screenshot({ path: `${OUT}/offline-makeup.png` });

  await browser.close();
  // オフラインになってからの読み込み失敗はここで判定済みなので、console.error は数えない
  const rest = errors.filter(e => !e.includes('Failed to load resource'));
  process.exit(report(rest) && ok ? 0 : 1);
})().catch(e => {
  console.error('FAILED', e);
  process.exit(1);
});
