// ぐんぐん やまのぼり: 登る（左右のタップ・2 度押し）→ 外す → 裏に回す → ⛺（セーブ）→ 開き直して「つづき」→ 頂上 → 次の山、全部の山の絵
const { launch, gotoHome, report, BASE, OUT } = require('./common.cjs');

const state = page => page.evaluate(() => {
  const { mode, hold, combo, camp, judge, judgeCount } = window.__yamaDebug;
  return { mode, height: hold.height, side: hold.side, combo, camp, judge, judgeCount };
});
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('yama_progress')));
function check(ok, message) {
  if (!ok) throw new Error(message);
}

async function open(page) {
  await gotoHome(page, `${BASE}?yamadebug=1`);
  await page.click('text=ぐんぐん やまのぼり');
  await page.waitForSelector('.yama-list');
}
async function start(page, name) {
  await page.evaluate(() => { delete window.__yamaDebug; });
  await page.click(`button[aria-label="${name}に のぼる"]`);
  await page.waitForFunction(() => window.__yamaDebug);
}
const swinging = page => page.waitForFunction(() => window.__yamaDebug.mode === 'swing', null, { timeout: 5000 });
// 揺れが offset（いちばん近づく瞬間からの秒）になったところで、本物の pointerdown をその側の画面へ送る
const press = (page, offset = 0, wrongSide = false) => page.evaluate(([offset, wrongSide]) => new Promise(resolve => {
  const s = window.__yamaDebug;
  const canvas = document.querySelector('.yama-canvas');
  const wait = () => {
    if (s.mode !== 'swing' || s.t % s.period < s.period / 2 + offset) return requestAnimationFrame(wait);
    const side = wrongSide ? s.hold.side : -s.hold.side;
    const r = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.left + r.width * (side < 0 ? 0.2 : 0.8), clientY: r.top + r.height * 0.7 }));
    resolve();
  };
  wait();
}), [offset, wrongSide]);

async function run(label, viewport) {
  const { browser, page, errors } = await launch(viewport);
  await open(page);
  await page.screenshot({ path: `${OUT}/yama-${label}-title.png` });
  check(await page.isDisabled('button[aria-label^="もりのやま"]'), '2 つ目の山が、はじめから開いている');
  await start(page, 'うらやま');
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/yama-${label}-swing.png` });

  // 登る（本物のタップ）。つかんだ直後の 2 度押しは数えない
  await page.waitForFunction(() => { const s = window.__yamaDebug; return s.mode === 'swing' && Math.abs(s.t % s.period - s.period / 2) < 0.1; });
  await page.mouse.click(viewport.width * 0.8, viewport.height * 0.7);
  await page.mouse.click(viewport.width * 0.8, viewport.height * 0.7);
  let s = await state(page);
  check(s.judgeCount === 1 && s.height >= 3 && s.side === 1, `右のタップで登れない ${JSON.stringify(s)}`);
  await press(page);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${OUT}/yama-${label}-grab.png` });
  s = await state(page);
  check(s.judge === 'great' && s.side === -1, `左のタップで登れない ${JSON.stringify(s)}`);

  // 反対側は外し
  await press(page, 0, true);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/yama-${label}-slip.png` });
  const slipped = await state(page);
  check(slipped.judge === 'miss' && slipped.height === s.height - 2, `反対側のタップで落ちない ${JSON.stringify(slipped)}`);

  // 矢印キー
  await page.waitForFunction(() => { const s = window.__yamaDebug; return s.mode === 'swing' && Math.abs(s.t % s.period - s.period / 2) < 0.1; });
  await page.keyboard.press('ArrowRight');
  check((await state(page)).side === 1, '矢印キーで登れない');

  // 裏に回ると止まり、つづけられる
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForSelector('[aria-label="いちじていし"][role="dialog"]');
  const t = await page.evaluate(() => window.__yamaDebug.t);
  await page.waitForTimeout(300);
  check(await page.evaluate(() => window.__yamaDebug.t) === t, '一時停止中に進んだ');
  await page.evaluate(() => { delete document.hidden; });
  await page.click('button:has-text("つづける")');

  // ⛺ → 閉じても、つづきから
  await swinging(page);
  await page.evaluate(() => { const s = window.__yamaDebug; s.hold = { height: 45, side: -1 }; s.trail = [s.hold]; });
  await press(page);
  await page.waitForFunction(() => window.__yamaDebug.camp === 1);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/yama-${label}-camp.png` });
  check((await saved(page)).camps[0] === 1, '⛺ でセーブされない');
  await open(page);
  await page.waitForSelector('text=⛺ 47m から つづき');
  await start(page, 'うらやま');
  s = await state(page);
  check(s.height === 47 && s.camp === 1, `つづきから始まらない ${JSON.stringify(s)}`);

  // 頂上 → 連打しても、結果のボタンはすぐには押されない → 次の山
  await swinging(page);
  await page.evaluate(() => { const s = window.__yamaDebug; s.camp = 2; s.hold = { height: 137, side: -1 }; s.trail = [s.hold]; });
  await press(page);
  await page.waitForSelector('[aria-label="ちょうじょう"]', { timeout: 5000 });
  check(await page.isDisabled('button:has-text("つぎの やまへ")'), '結果のボタンが、出てすぐ押せる');
  await page.screenshot({ path: `${OUT}/yama-${label}-summit.png` });
  const p = await saved(page);
  check(p.flags === 1 && p.camps[0] === 0, `旗が保存されない ${JSON.stringify(p)}`);
  await page.click('button:has-text("つぎの やまへ")');
  await page.waitForFunction(() => window.__yamaDebug.mountain === 1);

  // 全部の山
  await page.evaluate(() => localStorage.setItem('yama_progress', JSON.stringify({ flags: 4, camps: [0, 1, 0, 0, 0] })));
  await open(page);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${OUT}/yama-${label}-list.png` });
  for (const [i, name] of ['もりのやま', 'いわやま', 'ゆきやま', 'くもの うえの やま'].entries()) {
    await start(page, name);
    await page.evaluate(k => { const s = window.__yamaDebug; s.hold = { height: Math.round(s.goal * k), side: 1 }; s.trail = [s.hold]; }, 0.3 + i * 0.2);
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `${OUT}/yama-${label}-m${i + 2}.png` });
    await page.click('button[aria-label="いちじていし"]');
    await page.click('button:has-text("おわる")');
    await page.waitForSelector('.yama-list');
  }
  await page.click('button[aria-label="ホームへもどる"]');
  await page.waitForSelector('text=🚩 4');
  await browser.close();
  if (!report(errors)) throw new Error(`${label}: 画面のエラー`);
  console.log(label, 'OK');
}

(async () => {
  // 3 つの画面の大きさを同時に確かめる
  const results = await Promise.allSettled([
    run('tablet', { width: 1024, height: 768 }),
    run('portrait', { width: 768, height: 1024 }),
    run('phone', { width: 390, height: 844 }),
  ]);
  const failed = results.filter(r => r.status === 'rejected');
  failed.forEach(r => console.error('FAILED', r.reason));
  process.exit(failed.length ? 1 : 0);
})();
