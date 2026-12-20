// 遊戲專屬檢查：由 tests/smoke.mjs 在每個尺寸呼叫
// 固定關卡的題目指紋（解答 + 區塊分布），防止違反 AGENTS.md 原則 8
const FINGERPRINTS = {"1":"13042:2000122211222134444344444","12":"205314:000022110022000002040322443332433555","30":"4160352:3300022310052231115523666522336455533655553365555","60":"02614735:0111112211111122133311243334144433344444336664453336667733666777","80":"826351704:333312200331111222331312222331342222733344244753344444733334464773334666777884666"};

export default async function gameChecks({ page, vp, fail }) {
  // 舊版持續寫入 v1 時，已升級的分頁仍應保留進度。
  if (vp.name === 'desktop') {
    await page.evaluate(() => {
      tap(0);
      localStorage.setItem('acorn_puzzle_wood_v1', JSON.stringify({ game, progress, autoX }));
      localStorage.removeItem('acorn_puzzle_wood_v2');
    });
    await page.reload();
    if (!await page.evaluate(() => game.cells[0] === 1)) fail('舊版盤面未保留');
    await page.evaluate(() => restart());
    // 刻意攔下跨頁通知，驗證計時及操作寫入前也能防止舊資料覆蓋。
    const other = await page.context().newPage();
    try {
      await other.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
      await other.clock.install();
      await other.addInitScript(() => {
        window.addEventListener('storage', e => e.stopImmediatePropagation(), true);
      });
      await other.goto(page.url());
      await page.evaluate(() => {
        for (let i = 0; i < 5; i++) hint();
        startLevel(2);
      });
      await other.clock.runFor(5100);
      if (!await page.evaluate(() => JSON.parse(localStorage.getItem(STORAGE_KEY)).game.level === 2))
        fail('計時寫入覆蓋了最新關卡');
      await page.evaluate(() => {
        tap(0);
        localStorage.setItem('acorn_puzzle_wood_v1', '{}');
      });
      const synced = await other.evaluate(() => {
        save();
        return game.level === 2 && game.cells[0] === 1 && progress.cleared.includes(1);
      });
      if (!synced) fail('舊分頁存檔時未接續最新盤面');
      await page.reload();
      const kept = await page.evaluate(() =>
        game.level === 2 && game.cells[0] === 1 && progress.maxLevel === 2 && progress.cleared.includes(1));
      if (!kept) fail('舊分頁覆蓋了第二關及通關紀錄');
      await other.evaluate(() => { restart(); tap(1); });
      try {
        await page.waitForFunction(() => game.cells[0] === 0 && game.cells[1] === 1, null, { timeout: 2500 });
      } catch { fail('同一關的新盤面未同步'); }
    } finally {
      await other.close();
    }
    // 讓後續通關測試從尚未解鎖的第一關開始。
    await page.evaluate(() => {
      for (const key of [STORAGE_KEY, STORAGE_KEY + '_clock', 'acorn_puzzle_wood_v1']) localStorage.removeItem(key);
    });
    await page.reload();
  }

  // 1. 關卡題目不得改變，且每關都是唯一解
  const r = await page.evaluate(fps => Object.keys(fps).map(L => {
    const p = generatePuzzle(levelSize(+L), levelSeed(+L));
    return { L, same: p.sol.join('') + ':' + p.reg.join('') === fps[L], unique: solve(p.n, p.reg, 2).length === 1 };
  }), FINGERPRINTS);
  r.forEach(x => {
    if (!x.same) fail(`第 ${x.L} 關的題目改變了（違反 AGENTS.md 原則 8）`);
    if (!x.unique) fail(`第 ${x.L} 關不是唯一解`);
  });

  // 2. 自選大小 5–9 都能出題且唯一解
  const free = await page.evaluate(() => [5, 6, 7, 8, 9].map(n => {
    const p = generatePuzzle(n, 424242 + n);
    return p && solve(n, p.reg, 2).length === 1 && new Set(p.reg).size === n;
  }));
  free.forEach((ok, k) => { if (!ok) fail(`${k + 5}×${k + 5} 出題失敗或非唯一解`); });

  // 3. 盤面完整在畫面內、格子為正方形
  await page.evaluate(() => startLevel(80));   // 9×9 最大盤
  const box = await page.evaluate(() => {
    const b = document.getElementById('board').getBoundingClientRect();
    const hs = [...document.querySelectorAll('.cell')].map(c => c.getBoundingClientRect());
    const t = document.querySelector('.tools').getBoundingClientRect();
    return { l: b.left, r: b.right, w: innerWidth, h: innerHeight, tb: t.bottom,
      sq: Math.max(...hs.map(c => Math.abs(c.width - c.height))), cells: hs.length };
  });
  if (box.cells !== 81) fail(`9×9 盤面格數錯誤：${box.cells}`);
  if (box.l < 0 || box.r > box.w) fail('盤面超出畫面寬度');
  if (box.sq > 1.5) fail(`格子不是正方形（差 ${box.sq.toFixed(1)}px）`);
  if (box.tb > box.h + 1) fail(`工具列超出畫面高度（${Math.round(box.tb)} > ${box.h}）`);

  // 4. 操作：點一下打叉、再點放橡果；放錯扣愛心
  await page.evaluate(() => startLevel(1));
  const ans = await page.evaluate(() => puzzle.sol[0]);
  const click = i => page.click(`.cell[data-i="${i}"]`);
  await click(ans); await click(ans);
  const wrong = await page.evaluate(() => { for (let i = 0; i < 25; i++) if (!isAnswer(i) && game.cells[i] === 0) return i; });
  const placed = await page.evaluate(i => game.cells[i] === 2, ans);
  if (!placed) fail('點兩下沒有放上正確的橡果');
  await click(wrong); await click(wrong);
  const hearts = await page.evaluate(() => game.hearts);
  if (hearts !== 2) fail(`放錯後愛心應剩 2，實際 ${hearts}`);
  // 自動標記的叉：點了不扣愛心
  const autoCell = await page.evaluate(() => game.cells.findIndex(v => v === 3));
  if (autoCell >= 0) {
    await click(autoCell);
    const h2 = await page.evaluate(() => game.hearts);
    if (h2 !== 2) fail('點自動標記的格子不應扣愛心');
  }

  // 5. 用提示解完 → 過關並解鎖第 2 關
  await page.evaluate(() => { for (let k = 0; k < 5; k++) hint(); });
  const won = await page.evaluate(() => ({ done: game.done, max: progress.maxLevel }));
  if (!won.done || won.max < 2) fail(`過關判定錯誤：${JSON.stringify(won)}`);
}
