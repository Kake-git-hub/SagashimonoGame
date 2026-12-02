// さがしものの「えを つくる」を、にせのサーバー（?huntFake=…。本物の AI・Firebase は呼ばない）で通す:
// ログイン（かけ算の関門）→ テーマ → つくる → できた → あそぶ → お題を押して正解 → 一覧に増えている → 読み直しても残る → 消す。
// チケット 0 枚・できなかった・連打（仕事が 2 つできない）も見る
const { launch, gotoHome, report, BASE, OUT } = require('./common.cjs');

let failed = false;
const check = (ok, label) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  if (!ok) failed = true;
};
const fakeState = page => page.evaluate(() => JSON.parse(localStorage.getItem('sagashimono_hunt_fake') || 'null'));

async function openList(page, mode) {
  await gotoHome(page, `${BASE}?huntFake=${mode}`);
  await page.click('text=さがしものゲーム');
  await page.waitForSelector('text=パズルをえらんでね');
}
async function login(page) {
  await page.click('button:has-text("えを つくる")');
  await page.waitForSelector('text=おうちのひとと ログイン');
  await page.waitForTimeout(1000); // 出てすぐは押せない（連打の守り）
  await page.click('text=おうちのひとと ログイン');
  const prompt = await page.textContent('.hunt-gate-prompt');
  const [a, b] = prompt.match(/\d+/g).map(Number);
  await page.fill('.hunt-gate-input', '1');
  await page.waitForTimeout(1000);
  await page.click('text=ログインする');
  check(await page.isVisible('text=ちがいます'), 'かけ算をまちがえると、ログインしない');
  await page.fill('.hunt-gate-input', String(a * b));
  await page.click('text=ログインする');
}

(async () => {
  for (const [label, viewport] of [['phone', { width: 390, height: 844 }], ['landscape', { width: 844, height: 390 }], ['tablet', { width: 1024, height: 768 }]]) {
    const { browser, page, errors } = await launch(viewport);
    await openList(page, '1');
    const before = await page.$$eval('img', imgs => imgs.length);
    await login(page);
    await page.waitForSelector('text=どんな えに する？');
    check((await page.textContent('.hunt-tickets')).includes('3'), `${label}: ログインすると、チケット 3 まい`);
    await page.screenshot({ path: `${OUT}/hunt-${label}-choose.png` });
    // はみ出していない（札・ボタンが、画面の幅に収まる）
    const overflow = await page.evaluate(() => [...document.querySelectorAll('.hunt-screen *')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1); }).length);
    check(overflow === 0, `${label}: 横にはみ出した部品が無い`);
    check(await page.isDisabled('text=つくる（チケット 1 まい）'), `${label}: テーマを選ぶまで、つくるは押せない`);
    await page.click('.hunt-chip:has-text("うみ")');
    await page.waitForTimeout(1000);
    await page.click('text=つくる（チケット 1 まい）');
    await page.waitForSelector('text=チケットを 1 まい つかうよ。いい？');
    await page.screenshot({ path: `${OUT}/hunt-${label}-confirm.png` });
    await page.waitForTimeout(1000);
    // 連打しても、仕事は 1 つ
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent === 'つくる！'); for (let i = 0; i < 5; i++) b.click(); });
    await page.waitForSelector('text=えを かいているよ…');
    await page.screenshot({ path: `${OUT}/hunt-${label}-waiting.png` });
    const state = await fakeState(page);
    check(state.jobs.length === 1 && state.tickets === 2, `${label}: 連打しても、仕事は 1 つ・チケットは 1 まいだけ減る`);
    await page.waitForSelector('text=できたよ！', { timeout: 15000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/hunt-${label}-made.png` });
    check((await page.textContent('.hunt-tickets')).includes('2'), `${label}: のこり 2 まい`);
    await page.waitForTimeout(600);
    await page.click('button:has-text("あそぶ")');
    await page.waitForSelector('img[alt^="にせの え"]');
    await page.waitForTimeout(800);
    // 1 つめのお題（ねずみ: x 60〜180、y 200〜360）のまんなかを押す
    const box = await (await page.$('img[alt^="にせの え"]')).boundingBox();
    await page.mouse.click(box.x + box.width * 0.12, box.y + box.height * 0.28);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/hunt-${label}-game.png` });
    const progress = await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('sagashimono_progress')).map(([, v]) => v).join(' '));
    check(progress.includes('ねずみ'), `${label}: お題の四角の中を押すと、みつけたになる`);
    await page.click('button:has-text("←")');
    await page.waitForSelector('text=パズルをえらんでね');
    check(await page.isVisible('img[alt="にせの え 1"]'), `${label}: 一覧に、作った絵が増えている`);
    await page.screenshot({ path: `${OUT}/hunt-${label}-list.png` });
    // 読み直しても残る
    await openList(page, '1');
    await page.waitForSelector('img[alt="にせの え 1"]');
    check((await page.$$eval('img', imgs => imgs.length)) === before + 1, `${label}: 読み直しても、1 枚だけ増えたまま（同期で二重にならない）`);
    // 消すと、サーバーからも消える
    page.once('dialog', d => d.accept());
    await page.click('img[alt="にせの え 1"] >> xpath=../.. >> button[title="削除"]');
    await page.waitForTimeout(500);
    check(!(await page.isVisible('img[alt="にせの え 1"]')), `${label}: 消すと、一覧から消える`);
    await openList(page, '1');
    await page.waitForTimeout(1500);
    check((await fakeState(page)).items.length === 0 && !(await page.isVisible('img[alt="にせの え 1"]')), `${label}: 次の同期で、サーバーからも消え、もどってこない`);
    await browser.close();
    if (!report(errors)) failed = true;
  }

  // チケット 0 枚
  {
    const { browser, page, errors } = await launch();
    await openList(page, '0tickets');
    await login(page);
    await page.waitForSelector('text=チケットが ないよ');
    check(await page.isVisible('text=利用者コード: FAKE2345'), 'チケット 0 枚: 利用者コードが出る');
    check((await page.getAttribute('a.hunt-link', 'href')).includes('DressUpGame'), 'チケット 0 枚: きせかえゲームへの案内が出る');
    await page.screenshot({ path: `${OUT}/hunt-no-tickets.png` });
    await browser.close();
    if (!report(errors)) failed = true;
  }

  // できなかった（チケットは戻る）。待っている間に離れて、もどっても、結果が分かる
  {
    const { browser, page, errors } = await launch();
    await openList(page, 'fail');
    await login(page);
    await page.waitForSelector('text=どんな えに する？');
    await page.fill('.hunt-free input', 'ゆきの ひの どうぶつえん');
    await page.waitForTimeout(1000);
    await page.click('text=つくる（チケット 1 まい）');
    await page.waitForTimeout(1000);
    await page.click('button:has-text("つくる！")');
    await page.waitForSelector('text=えを かいているよ…');
    await page.click('.hunt-card >> text=もどる');
    await page.waitForSelector('text=パズルをえらんでね');
    await page.waitForTimeout(3000);
    await page.click('button:has-text("えを つくる")');
    await page.waitForSelector('text=うまく かけなかったよ', { timeout: 15000 });
    check((await page.textContent('.hunt-tickets')).includes('3'), 'できなかった: チケットが戻っている');
    await page.screenshot({ path: `${OUT}/hunt-failed.png` });
    await page.waitForTimeout(1000);
    await page.click('button:has-text("もういちど")');
    await page.waitForSelector('text=どんな えに する？');
    check(true, 'できなかった: もういちど、で、えらぶ画面にもどる');
    await browser.close();
    if (!report(errors)) failed = true;
  }

  if (failed) process.exit(1);
  console.log('hunt-smoke: ok');
})().catch(e => { console.error('FAILED', e); process.exit(1); });
