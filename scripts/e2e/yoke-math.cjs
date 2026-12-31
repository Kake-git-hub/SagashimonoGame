// よけよけロードの計算: 筆算が出て止まる → スタート → 数字が流れる → 正解で星・保存 → 次の問題 → まちがいは星なしで続く → 設定でオフ。レベルごとの絵
const { launch, gotoHome, report, BASE, OUT } = require('./common.cjs');

const get = (page, code) => page.evaluate(`(() => { const s = window.__yokeDebug; return ${code}; })()`);
const until = (page, code, timeout = 15000) => page.waitForFunction(`(() => { const s = window.__yokeDebug; return s && (${code}); })()`, null, { timeout });
function check(ok, message) {
  if (!ok) throw new Error(message);
}
async function open(page, settings) {
  await gotoHome(page, `${BASE}?yokedebug=1`);
  await page.evaluate(v => localStorage.setItem('asobi_settings', v), JSON.stringify(settings));
  await page.click('text=よけよけロード');
  await page.click('.yoke-main:not(.yoke-race-button)');
}
// 出ている数字の 1 つを、足もとへ
const take = (page, right) => page.evaluate(right => {
  const s = window.__yokeDebug;
  const n = s.numbers.find(n => (n.value === s.problem.answer) === right);
  s.numbers = [{ ...n, x: s.player.x, y: s.player.y - 20 }];
}, right);

async function run(label, viewport) {
  const { browser, page, errors } = await launch(viewport);
  for (const level of [1, 2, 3, 4, 5]) {
    await open(page, { quizLevelOverride: level });
    // 毎回同じ種類が写るように、筆算の形になる問題を待つ
    await page.waitForSelector('[role="dialog"][aria-label="けいさん"]');
    await page.waitForTimeout(950);
    await page.screenshot({ path: `${OUT}/yoke-math-${label}-level${level}.png` });
    const fits = await page.$eval('.yoke-card', e => e.scrollWidth <= e.clientWidth);
    check(fits, `レベル ${level} の問題がはみ出した`);
    if (level === 5) {
      await page.click('button:has-text("スタート")');
      await until(page, "s.numbers.length === 3 && s.numbers[0].y > 60");
      await page.screenshot({ path: `${OUT}/yoke-math-${label}-numbers.png` });
      const box = await page.$eval('.yoke-problem', e => { const r = e.getBoundingClientRect(); return [r.left, r.right, innerWidth]; });
      check(box[0] >= 0 && box[1] <= box[2], `上の問題がはみ出した ${box}`);
    }
  }
  const before = await get(page, 's.time');
  check(before > 0, '走り出していない');
  await get(page, 's.graceLeft = 99');
  await take(page, true);
  await page.waitForSelector('text=せいかい！');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/yoke-math-${label}-correct.png` });
  check((await page.evaluate(() => JSON.parse(localStorage.getItem('yoke_progress')).stars)) === 1, '星が保存されていない');

  // 休憩を踏まずに通りぬけても、次の問題
  await until(page, "s.mode === 'quiz' && s.stage === 1", 40000);
  check((await get(page, 's.stars')) === 1, '通りぬけただけで星が増えた');
  await page.waitForTimeout(950);
  await page.click('button:has-text("スタート")');
  await get(page, 's.graceLeft = 99');
  await until(page, 's.numbers.length === 3');
  await take(page, false);
  await page.waitForSelector('text=/こたえは \\d+/');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/yoke-math-${label}-wrong.png` });
  check((await get(page, "s.stars === 1 && s.mode === 'run'")), 'まちがえたら止まった・星が変わった');
  console.log(label, '正解・まちがい・次の問題 OK');

  await open(page, { yokeMath: false });
  await until(page, 's.time > 0.3');
  check((await page.$('.yoke-problem')) === null, 'オフなのに問題が出た');
  console.log(label, 'オフ OK');
  await browser.close();
  check(report(errors), 'console errors');
}

Promise.all([
  run('portrait', { width: 820, height: 1180 }),
  run('landscape', { width: 1180, height: 820 }),
  run('phone', { width: 375, height: 667 }),
]).then(() => process.exit(0)).catch(e => { console.error('FAILED', e); process.exit(1); });
