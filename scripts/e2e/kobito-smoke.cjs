// こびとげーむ: こびとを選ぶ → タップでジャンプして取る → 裏に回す → ゴール → はっぴょう → もういちど、全部のコースの絵
const { launch, gotoHome, report, BASE, OUT } = require('./common.cjs');

const state = page => page.evaluate(() => {
  const { mode, x, t, got, jumps, grounded, items } = window.__kobitoDebug;
  return { mode, x, t, got: got.length, jumps, grounded, total: items.length };
});
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('kobito_progress')));
function check(ok, message) {
  if (!ok) throw new Error(message);
}
async function open(page) {
  await gotoHome(page, `${BASE}?kobitodebug=1`);
  await page.click('text=こびとげーむ');
  await page.waitForSelector('.kobito-choices');
}
async function start(page, name) {
  await page.evaluate(() => { delete window.__kobitoDebug; });
  await page.click(`button[aria-label="${name}へ いく"]`);
  await page.waitForFunction(() => window.__kobitoDebug);
}
// 次のアイテムの少し手前まで走ったところで、本物の pointerdown を送る
const jumpFor = (page, index, seconds = 0.41) => page.evaluate(([index, seconds]) => new Promise(resolve => {
  const s = window.__kobitoDebug;
  const canvas = document.querySelector('.kobito-canvas');
  const wait = () => {
    if (s.x < s.items[index].x - s.speed * seconds) return requestAnimationFrame(wait);
    canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 300, clientY: 400 }));
    resolve();
  };
  wait();
}), [index, seconds]);
const moveTo = (page, back) => page.evaluate(back => { const s = window.__kobitoDebug; s.x = s.length - s.speed * back; }, back);

async function run(label, viewport) {
  const { browser, page, errors } = await launch(viewport);
  await open(page);
  check(await page.getAttribute('button[aria-label="きいろの こびと"]', 'aria-pressed') === 'true', 'はじめは きいろの こびと');
  await page.screenshot({ path: `${OUT}/kobito-${label}-title.png` });

  // ジャンプで取る。はっぴょうの窓に出る
  await start(page, 'そうげん');
  await page.waitForTimeout(500);
  await page.mouse.click(viewport.width * 0.6, viewport.height * 0.6);
  check((await state(page)).jumps === 1, 'タップで跳ばない');
  await page.screenshot({ path: `${OUT}/kobito-${label}-hint.png` });
  await jumpFor(page, 0);
  await page.waitForFunction(() => window.__kobitoDebug.got.length === 1, null, { timeout: 3000 });
  await page.waitForSelector('.kobito-window-item:has-text("ブルーベリー")');
  await page.waitForTimeout(60);
  await page.screenshot({ path: `${OUT}/kobito-${label}-sougen.png` });
  await page.waitForFunction(() => window.__kobitoDebug.grounded);
  await jumpFor(page, 1);
  await page.waitForSelector('.kobito-window-item:has-text("ニンジン")', { timeout: 5000 });
  check((await saved(page)).total.carrot === 1, '取ったものが保存されない');

  // 裏に回ると止まり、つづけられる
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForSelector('[aria-label="いちじていし"][role="dialog"]');
  const { x } = await state(page);
  await page.waitForTimeout(300);
  check((await state(page)).x === x, '一時停止中に進んだ');
  await page.evaluate(() => { delete document.hidden; });
  await page.click('button:has-text("つづける")');
  await page.waitForFunction(x => window.__kobitoDebug.x > x, x);
  await page.waitForFunction(() => window.__kobitoDebug.grounded);
  await page.keyboard.press('Space');
  check((await state(page)).jumps === 1, 'スペースキーで跳ばない');

  // ゴール → 連打しても、結果のボタンはすぐには押されない
  await page.evaluate(() => { const s = window.__kobitoDebug; for (const i of s.items.slice(2, 24)) { i.taken = true; s.got.push(i.kind); } });
  await moveTo(page, 1);
  await page.waitForFunction(() => window.__kobitoDebug.mode === 'goal');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/kobito-${label}-goal.png` });
  await page.waitForSelector('[aria-label="はっぴょう"][role="dialog"]');
  check(await page.isDisabled('button:has-text("もういちど")'), '結果のボタンが、出てすぐ押せる');
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `${OUT}/kobito-${label}-result.png` });
  check((await saved(page)).best.sougen >= 20, 'さいこう記録が保存されない');

  // もういちど → 1 つも取らずにゴール
  await page.evaluate(() => { window.__kobitoDebug.old = true; });
  await page.click('button:has-text("もういちど")');
  await page.waitForFunction(() => !window.__kobitoDebug.old);
  await moveTo(page, 0.5);
  await page.waitForSelector('text=ゴールまで はしりきったね');
  await page.click('button:has-text("こびとと コースを えらぶ")');

  // ほかのこびとで、ほかのコース
  for (const [kobito, course, index] of [['いちごの こびと', 'やま', 1], ['むらさきの こびと', 'くもの うえ', 1], ['ピンクの こびと', 'やま', 2], ['きいろい ぼうしの こびと', 'そうげん', 2], ['あかい こびと', 'くもの うえ', 2]]) {
    await page.click(`button[aria-label="${kobito}"]`);
    await start(page, course);
    await page.evaluate(i => { const s = window.__kobitoDebug; s.x = s.items[i].x - s.speed * 0.7; }, index);
    await jumpFor(page, index);
    await page.waitForFunction(() => window.__kobitoDebug.got.length === 1, null, { timeout: 3000 });
    await page.screenshot({ path: `${OUT}/kobito-${label}-${course === 'やま' ? 'yama' : course === 'そうげん' ? 'sougen' : 'kumo'}${index}.png` });
    await page.click('button[aria-label="いちじていし"]');
    await page.click('button:has-text("おわる")');
    await page.waitForSelector('.kobito-choices');
  }
  // 開き直しても、選んだこびとのまま
  await open(page);
  check(await page.getAttribute('button[aria-label="あかい こびと"]', 'aria-pressed') === 'true', '選んだこびとが残らない');
  await page.click('button[aria-label="ホームへもどる"]');
  await page.waitForSelector('text=こ とったよ');
  await page.locator('button[aria-label="こびとげーむであそぶ"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/kobito-${label}-home.png` });
  await browser.close();
  if (!report(errors)) throw new Error(`${label}: 画面のエラー`);
  console.log(label, 'OK');
}

(async () => {
  const results = await Promise.allSettled([
    run('tablet', { width: 1024, height: 768 }),
    run('portrait', { width: 768, height: 1024 }),
    run('phone', { width: 390, height: 844 }),
    run('phone-wide', { width: 844, height: 390 }),
  ]);
  const failed = results.filter(r => r.status === 'rejected');
  failed.forEach(r => console.error('FAILED', r.reason));
  process.exit(failed.length ? 1 : 0);
})();
