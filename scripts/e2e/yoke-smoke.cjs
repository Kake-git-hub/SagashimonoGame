// よけよけロード: なぞって動く → 休憩（セーブ）→ ぶつかって戻る → 開き直して「つづきから」、2 本目の指・回転・裏に回す、各世界の絵
const { launch, gotoHome, report, BASE, OUT } = require('./common.cjs');

const state = page => page.evaluate(() => {
  const s = window.__yokeDebug;
  return { mode: s.mode, stage: s.stage, time: s.time, x: s.player.x, y: s.player.y, stars: s.stars, saveStage: s.saveStage, item: s.item, bag: s.bag };
});
const setup = (page, code) => page.evaluate(`{ const s = window.__yokeDebug; ${code} }`);
const mode = (page, m) => page.waitForFunction(m => window.__yokeDebug.mode === m, m, { timeout: 10000 });
function check(ok, message) {
  if (!ok) throw new Error(message);
}

async function open(page) {
  await gotoHome(page, `${BASE}?yokedebug=1`);
  // 計算は yoke-math で見る。ここでは、おうちのひと設定で切っておく
  await page.evaluate(() => localStorage.setItem('asobi_settings', '{"yokeMath":false}'));
  await page.click('text=よけよけロード');
  await page.waitForSelector('text=ほしと こうかん');
}
// ものを止めて、休憩ゾーンを足もとへ流す
const bringPad = page => setup(page, `s.obstacles = []; s.rows = []; s.time = 30; s.nextRowIn = 9999;
  s.pad = { x: s.player.x, y: s.player.y - 120, nextStage: s.stage + 1, passed: false, used: false };`);

async function run(label, viewport) {
  const { browser, context, page, errors } = await launch(viewport);
  await open(page);
  await page.screenshot({ path: `${OUT}/yoke-${label}-title.png` });
  await page.click('button:has-text("はじめる")');
  await page.waitForFunction(() => window.__yokeDebug);
  await setup(page, 's.nextRowIn = 9999');

  // なぞった分だけ動く。2 本目の指では動かない
  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const cx = viewport.width / 2;
  const cy = viewport.height * 0.6;
  let before = await state(page);
  await touch('touchStart', [{ x: cx, y: cy, id: 1 }]);
  await touch('touchMove', [{ x: cx + 60, y: cy, id: 1 }]);
  await page.waitForTimeout(500);
  let after = await state(page);
  check(after.x > before.x + 40 && Math.abs(after.y - before.y) < 2, `なぞっても動かない ${JSON.stringify([before, after])}`);
  await touch('touchStart', [{ x: cx + 60, y: cy, id: 1 }, { x: 60, y: cy, id: 2 }]);
  await touch('touchMove', [{ x: cx + 60, y: cy, id: 1 }, { x: 120, y: cy - 90, id: 2 }]);
  await page.waitForTimeout(400);
  before = after;
  after = await state(page);
  check(Math.abs(after.x - before.x) < 2 && Math.abs(after.y - before.y) < 2, '2 本目の指で動いた');
  await touch('touchEnd', []);
  console.log(label, 'なぞる OK');

  // 回転しても続く
  await page.setViewportSize({ width: viewport.height, height: viewport.width });
  await page.waitForTimeout(300);
  const rotated = await state(page);
  check(Math.abs(rotated.x - after.x) < 2 && rotated.mode === 'run', '回転で位置が変わった');
  await page.setViewportSize(viewport);

  // 裏に回ると止まる
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  });
  await page.waitForSelector('text=ひとやすみ');
  before = await state(page);
  await page.waitForTimeout(400);
  check((await state(page)).time === before.time, '一時停止中に進んだ');
  await page.click('button:has-text("つづける")');
  console.log(label, '回転・一時停止 OK');

  // 休憩（セーブ）→ 星 10 個で じゅうと交換（星は 0 に）→ 撃ってこわす
  await setup(page, 's.stars = 12');
  await bringPad(page);
  await page.waitForSelector('text=ここまで セーブしたよ');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${OUT}/yoke-${label}-rest.png` });
  await page.click('.yoke-item:has-text("じゅう")');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${OUT}/yoke-${label}-exchange.png` });
  await page.click('button:has-text("こうかんする！")');
  after = await state(page);
  check(after.stars === 0 && after.item === 'gun' && after.bag.gun === 3, `交換がちがう ${JSON.stringify(after)}`);
  await page.click('button:has-text("すすむ")');
  await mode(page, 'run');
  await setup(page, `s.nextRowIn = 9999; s.obstacles.push({ kind: 'rock', x: s.player.x, y: 150, variant: 0.2 })`);
  await page.click('button[aria-label="じゅうを つかう"]');
  await page.waitForFunction(() => window.__yokeDebug.bag.gun === 2 && window.__yokeDebug.obstacles.length === 0);
  console.log(label, '交換・じゅう OK');

  // 次の休憩を踏まずに通りすぎてからぶつかる → 最後に踏んだ休憩（ステージ 1）へ
  await setup(page, `s.nextRowIn = 9999; s.time = 30;
    s.pad = { x: s.player.x > 300 ? 120 : 480, y: s.player.y, nextStage: 2, passed: false, used: false };`);
  await page.waitForFunction(() => window.__yokeDebug.stage === 2, null, { timeout: 10000 });
  await setup(page, `s.obstacles.push({ kind: 'rock', x: s.player.x, y: s.player.y - 60, variant: 0.2 })`);
  await mode(page, 'hit');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${OUT}/yoke-${label}-hit.png` });
  await page.click('button:has-text("もういちど")');
  await mode(page, 'run');
  after = await state(page);
  check(after.stage === 1 && after.stars === 1, `戻り先がちがう ${JSON.stringify(after)}`);
  console.log(label, '休憩・ぶつかって戻る OK');

  // 開き直して つづきから
  await open(page);
  await page.click('button:has-text("つづきから")');
  await page.waitForFunction(() => window.__yokeDebug);
  after = await state(page);
  check(after.stage === 1 && after.stars === 1 && after.bag.gun === 2, `つづきからがちがう ${JSON.stringify(after)}`);

  // 各世界の絵（ぶつからないようにして、実際に流れてくるのを撮る）
  for (let stage = 0; stage < 5; stage++) {
    await setup(page, `s.stage = ${stage}; s.fromStage = null; s.time = 3; s.nextRowIn = 0; s.nextUfoAt = 5; s.graceLeft = 0; s.obstacles = []; s.rows = [];
      s.pad = null; s.stars = 30; s.bag = { gun: 3, shoes: 1, shield: 1, ghost: 1 };
      s.item = ['shoes', 'gun', 'ghost', 'shield', 'shield'][${stage}]; s.ghostLeft = ${stage === 2 ? 20 : 0}; s.graceLeft = ${stage === 2 ? 0 : 60};`);
    if (stage === 4) await page.waitForFunction(() => window.__yokeDebug.ufos.length === 3 && window.__yokeDebug.ufos[0].age > 1.7, null, { timeout: 20000 });
    else await page.waitForTimeout(5000);
    if (stage === 1) await setup(page, 's.shot = { x: s.player.x, y: 500 }');
    if (stage === 3) await setup(page, `s.guardLeft = 5; s.flung.push({ kind: 'cloud', x: s.player.x + 90, y: s.player.y - 130, vx: 500, age: 0.2 })`);
    await page.screenshot({ path: `${OUT}/yoke-${label}-world${stage}.png` });
  }
  await setup(page, `s.obstacles = []; s.pad = { x: 120, y: 300, nextStage: 5, passed: false, used: false };`);
  await page.waitForTimeout(100);
  await page.screenshot({ path: `${OUT}/yoke-${label}-pad.png` });

  // スペースキーでアイテム（一時停止のボタンに合わせてあっても、止まらずに使える）
  for (const [item, used] of [['gun', 's.shot !== null'], ['shield', 's.guardLeft > 0'], ['ghost', 's.ghostLeft > 19']]) {
    await setup(page, `s.obstacles = []; s.ufos = []; s.nextRowIn = 9999; s.pad = null; s.item = '${item}'; s.bag = { gun: 3, shoes: 1, shield: 1, ghost: 1 };
      s.shot = null; s.guardLeft = 0; s.guardWait = 0; s.ghostLeft = 0;`);
    await page.focus('button[aria-label="いちじていし"]');
    await page.keyboard.press('Space');
    check(await page.evaluate(`{ const s = window.__yokeDebug; ${used} }`), `スペースで ${item} が使えない`);
    check(!(await page.$('text=ひとやすみ')), 'スペースで一時停止した');
  }
  console.log(label, 'スペースキー OK');

  // さいしょから（星は残る）
  await page.click('button[aria-label="いちじていし"]');
  await page.click('button:has-text("おわる")');
  await page.click('button:has-text("さいしょから")');
  await page.click('button:has-text("はい、さいしょから")');
  await page.waitForFunction(() => window.__yokeDebug.stage === 0 && window.__yokeDebug.saveStage === 0);
  await page.goto(BASE);
  await page.waitForSelector('text=/⭐ [0-9]+/');
  await page.screenshot({ path: `${OUT}/yoke-${label}-home.png` });
  console.log(label, 'つづきから・さいしょから OK');
  await browser.close();
  check(report(errors), 'console errors');
}

Promise.all([
  run('portrait', { width: 820, height: 1180 }),
  run('landscape', { width: 1180, height: 820 }),
  run('phone', { width: 390, height: 844 }),
]).then(() => process.exit(0)).catch(e => { console.error('FAILED', e); process.exit(1); });
