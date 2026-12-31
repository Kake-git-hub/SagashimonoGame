// よけよけロードの ふたりで きょうそう: 選ぶ → 3・2・1 → 2 本の指で同時に動かす → ぶつかると止まる → 一時停止 → ゴール → 結果 → もういちど。1 人用の保存は変わらない
const { launch, gotoHome, report, BASE, OUT } = require('./common.cjs');

const state = page => page.evaluate(() => window.__yokeRace.racers.map(r => ({ x: r.s.player.x, y: r.s.player.y, dist: r.s.dist, stun: r.stun, finish: r.finish })));
function check(ok, message) {
  if (!ok) throw new Error(message);
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/yoke-race-${name}.png` });

async function run(label, viewport) {
  const { browser, context, page, errors } = await launch(viewport);
  await gotoHome(page, `${BASE}?yokedebug=1`);
  const SAVED = '{"stars":13,"saveStage":3,"item":null,"bag":{"gun":0,"shoes":0,"shield":0,"ghost":0}}';
  await page.evaluate(v => localStorage.setItem('yoke_progress', v), SAVED);
  await page.click('text=よけよけロード');
  await page.click('button:has-text("ふたりで きょうそう")');
  await page.click('section[aria-label="みぎの ひと"] button:has-text("🐱")');
  await page.click('section[aria-label="ひだりの ひと"] button:has-text("やさしい")');
  await page.click('button:has-text("どうろ")');
  await shot(page, `${label}-setup`);
  await page.click('button:has-text("スタート！")');
  await page.waitForFunction(() => window.__yokeRace);
  await page.waitForSelector('.yoke-count:has-text("2")');
  check((await state(page)).every(r => r.dist === 0), 'カウント中に進んだ');
  await shot(page, `${label}-count`);
  await page.waitForFunction(() => window.__yokeRace.clock > 0.1);
  // ものに当たらないよう、列を止めて操作だけを見る
  await page.evaluate(() => window.__yokeRace.racers.forEach(r => { r.s.obstacles = []; r.nextRow = 999; }));

  // 左の人は上へ、右の人は左へ。同時になぞる
  const cdp = await context.newCDPSession(page);
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const [lx, rx, y] = [viewport.width / 4, viewport.width * 0.75, viewport.height * 0.6];
  const d = viewport.width / 12;
  const before = await state(page);
  await touch('touchStart', [{ x: lx, y, id: 1 }]);
  await touch('touchStart', [{ x: lx, y, id: 1 }, { x: rx, y, id: 2 }]);
  await touch('touchMove', [{ x: lx, y: y - d, id: 1 }, { x: rx - d, y, id: 2 }]);
  await page.waitForTimeout(700);
  const after = await state(page);
  check(after[0].y < before[0].y - 40 && Math.abs(after[0].x - before[0].x) < 2, `左の操作 ${JSON.stringify([before, after])}`);
  check(after[1].x < before[1].x - 40 && Math.abs(after[1].y - before[1].y) < 2, `右の操作 ${JSON.stringify([before, after])}`);
  check(after[0].dist > after[1].dist, '上にいるほうが進んでいない');
  await touch('touchEnd', []);

  // キーボードでも別々に
  await page.keyboard.down('KeyD');
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(250);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('ArrowDown');
  const keyed = await state(page);
  check(keyed[0].x > after[0].x + 20 && keyed[1].y > after[1].y + 20, `キーボード ${JSON.stringify([after, keyed])}`);
  console.log(label, '同時に操作 OK');

  // 右の人だけぶつかる → 止まる
  await page.evaluate(() => { const { s } = window.__yokeRace.racers[1]; s.obstacles.push({ kind: 'car', x: s.player.x, y: s.player.y - 30, variant: 0.3 }); });
  await page.waitForFunction(() => window.__yokeRace.racers[1].stun > 0);
  const [, hit] = await state(page);
  await page.waitForTimeout(500);
  await shot(page, `${label}-hit`);
  check((await state(page))[1].dist === hit.dist, 'ぶつかったのに進んだ');

  await page.click('button[aria-label="いちじていし"]');
  const paused = await state(page);
  await page.waitForTimeout(300);
  check(JSON.stringify(await state(page)) === JSON.stringify(paused), '一時停止中に進んだ');
  await page.click('button:has-text("つづける")');

  // 本物のコースの絵 → ゴールへ
  await page.evaluate(() => window.__yokeRace.racers.forEach(r => { r.graceLeft = 99; r.nextRow = window.__yokeRace.course.rows.findIndex(x => x.at > r.s.dist); }));
  await page.waitForTimeout(4500);
  await shot(page, `${label}-run`);
  await page.evaluate(() => { const race = window.__yokeRace; race.racers[0].s.dist = race.course.goalAt + 700; race.racers[1].s.dist = race.course.goalAt + 250; });
  await page.waitForFunction(() => window.__yokeRace.winner !== null);
  await page.waitForSelector('text=かち！');
  await shot(page, `${label}-goal`);
  await page.waitForSelector('[role="dialog"][aria-label="けっか"]', { timeout: 15000 });
  await page.waitForTimeout(1000);
  await shot(page, `${label}-result`);
  check((await page.textContent('[role="dialog"] h2')).includes('🐻'), '勝った人がちがう');

  await page.click('button:has-text("もういちど")');
  await page.waitForFunction(() => window.__yokeRace.winner === null && window.__yokeRace.clock === 0);
  await page.click('button[aria-label="いちじていし"]');
  await page.click('button:has-text("おわる")');
  await page.waitForSelector('button:has-text("つづきから（レベル4 ☁️ そら）")');
  check((await page.evaluate(() => localStorage.getItem('yoke_progress'))) === SAVED, '1 人用の保存が変わった');
  console.log(label, 'ゴール・再戦・保存 OK');
  await browser.close();
  check(report(errors), 'console errors');
}

Promise.all([
  run('landscape', { width: 1180, height: 820 }),
  run('portrait', { width: 820, height: 1180 }),
  run('phone', { width: 844, height: 390 }),
]).then(() => process.exit(0)).catch(e => { console.error('FAILED', e); process.exit(1); });
