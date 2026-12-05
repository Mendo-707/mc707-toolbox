// The pattern editor's Open in Pattern Builder: a clip's pattern goes in as the builder's part of its kind,
// and ↩ Back to the clip writes it over the clip again (one undo step). Play pattern is the first tool.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

test('Open in Pattern Builder brings a clip in and sends it back', async () => {
  const { page, errors } = await openApp();
  await page.locator('.mtab', { hasText: 'Song Mode' }).click();
  const c = await page.evaluate(() => window.__app.S.clips.find(x => x.t === 3).id);
  await page.locator(`.clip[data-id="${c}"]`).first().click();
  /* Play pattern comes first and stands out */
  const play = page.locator('#edHead #bAud');
  await play.waitFor();
  assert.match(await play.textContent(), /▶ Play pattern/);
  assert.equal(await play.evaluate(b => b === b.parentElement.firstElementChild), true);
  assert.notEqual(await play.evaluate(b => getComputedStyle(b).backgroundColor), 'rgba(0, 0, 0, 0)');
  const before = await page.evaluate(id => {
    const { S } = window.__app;
    const p = S.patterns[S.clips.find(x => x.id === id).pat];
    return { notes: p.notes.map(n => n.s + ':' + n.n), bars: p.bars };
  }, c);
  await page.locator('#edHead button', { hasText: 'Open in Pattern Builder' }).click();
  await page.locator('#pbOv').waitFor();
  const pb = await page.evaluate(() => {
    const { PB } = window.__app.pb;
    return {
      screen: PB.screen,
      type: PB.type,
      notes: (PB.pats[PB.type] || []).map(n => n.s + ':' + n.n),
      edited: PB.edited[PB.type]
    };
  });
  assert.equal(pb.screen, 'tone');
  assert.equal(pb.type, 'bass');
  assert.equal(pb.edited, true);
  assert.deepEqual(
    pb.notes,
    before.notes.filter(x => +x.split(':')[0] < before.bars * 16)
  );
  /* change it in the builder, then send it back */
  await page.evaluate(() => window.__app.pb.PB.pats.bass.push({ s: 2, l: 1, n: 40, v: 99 }));
  await page.locator('#pbOv button', { hasText: 'Back to the clip' }).click();
  assert.equal(await page.locator('#pbOv').count(), 0);
  const after1 = await page.evaluate(id => {
    const { S } = window.__app;
    return S.patterns[S.clips.find(x => x.id === id).pat].notes.map(n => n.s + ':' + n.n);
  }, c);
  assert.ok(after1.includes('2:40'), 'the builder change is in the clip');
  await page.keyboard.press('Control+z');
  const undone = await page.evaluate(id => {
    const { S } = window.__app;
    return S.patterns[S.clips.find(x => x.id === id).pat].notes.map(n => n.s + ':' + n.n);
  }, c);
  assert.deepEqual(undone, before.notes);
  /* opened from the menu, the builder has no clip to go back to */
  await page.evaluate(() => window.__app.pb.open('bass'));
  assert.equal(await page.locator('#pbOv button', { hasText: 'Back to the clip' }).count(), 0);
  assert.deepEqual(errors, []);
});
