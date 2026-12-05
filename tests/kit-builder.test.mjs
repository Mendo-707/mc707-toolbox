// MC-707 › Kit builder (ui/kit-builder.js, kit-data.js, kit-record.js). No Roland file is in the repo: the
// test writes a stand-in update file with the same layouts (an INIT KIT record among other bytes, and an
// instrument table of 216-byte records starting with Off), reads it in the Kit builder, builds a kit and
// checks its bytes, the audition project and what the MC-707 is sent to hear an instrument.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);
const KIT = 0xd00,
  INST = 216,
  N = 200;
/* a stand-in update file holding instrument records with these names (number 0 first: Off) */
function standIn(names) {
  const pre = 8192,
    b = Buffer.alloc(pre + KIT + 4096 + N * INST + 1024, 0xff);
  /* the INIT KIT: a name, then 88 key entries with instrument 0 and level 127 */
  const k = pre;
  b.fill(0, k, k + KIT);
  b.write('INIT KIT        ', k, 'ascii');
  for (let i = 0; i < 88; i++) {
    b[k + 0xa0 + i * 20 + 6] = 127;
    b[k + 0xa0 + i * 20 + 10] = 127;
  }
  const t = pre + KIT + 4096;
  for (let i = 0; i < N; i++) {
    b.fill(i & 0x7f, t + i * INST, t + (i + 1) * INST);
    b.write(names[i].padEnd(16).slice(0, 16), t + i * INST, 'ascii');
  }
  const dir = mkdtempSync(join(tmpdir(), 'kb-')),
    file = join(dir, 'MC707_UPA_up.bin');
  writeFileSync(file, b);
  return file;
}

test('Kit builder: read the instruments, build a kit on the pads, hear them, save it', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(async () => (window.__app.ensureAudio(), await window.__app.connectMidi()));
  await page.evaluate(() => window.__app.kit.open());
  await page.waitForSelector('#kbOv');
  assert.match(await page.textContent('#kbOv'), /Read your MC-707 update file/);
  const insts = Array.from({ length: N }, (_, i) => (i ? 'Inst ' + (i + 1) : 'Off'));
  insts[1] = 'Jazz Kick 1';
  const file = standIn(insts);
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#kbOv button', { hasText: 'Pick the update file' }).click();
  await (await chooser).setFiles(file);
  await page.waitForSelector('#kbOv .kbItem');
  assert.match(await page.textContent('#kbOv'), new RegExp(N - 1 + ' drum instruments'));
  /* instruments past the file's table are greyed */
  assert.ok(await page.locator('#kbOv .kbItem.off').count(), 'newer instruments are greyed');
  /* Jazz Kick 1 (No. 2) on pad 9 (picked at first), and No. 100 on pad 10 */
  await page.locator('#kbOv .kbItem[data-no="2"]').dblclick();
  await page.locator('#kbOv .kbPad').nth(9).click();
  await page.fill('#kbOv input[type=search]', '100');
  await page.locator('#kbOv .kbItem[data-no="100"]').dblclick();
  assert.match(await page.locator('#kbOv .kbPad').nth(8).textContent(), /Jazz Kick 1/);
  /* right-click a pad: copy it, paste it onto another, clear that one again */
  await page.locator('#kbOv .kbPad').nth(8).click({ button: 'right' });
  await page.locator('.cmenu button', { hasText: 'Copy Pad' }).click();
  await page.locator('#kbOv .kbPad').nth(15).click({ button: 'right' });
  await page.locator('.cmenu button', { hasText: 'Paste Onto This Pad' }).click();
  assert.match(await page.locator('#kbOv .kbPad').nth(15).textContent(), /Jazz Kick 1/);
  await page.locator('#kbOv .kbPad').nth(15).click({ button: 'right' });
  await page.locator('.cmenu button', { hasText: 'Clear Pad' }).click();
  assert.doesNotMatch(await page.locator('#kbOv .kbPad').nth(15).textContent(), /Kick/);
  /* hearing No. 100 on the MC-707: clip 2 (instruments 90-177), key 21 + 10 */
  await page.waitForTimeout(500);
  const n0 = await page.evaluate(() => window.__out.length);
  await page.locator('#kbOv .kbItem[data-no="100"]').click();
  await page.waitForTimeout(600);
  const sent = await page.evaluate(n => window.__out.slice(n).map(m => Array.from(m)), n0);
  assert.ok(
    sent.some(m => m[0] === 0x90 && m[1] === 31),
    'the key is played: ' + JSON.stringify(sent)
  );
  /* the kit's bytes: the pads' keys hold their instruments (table numbers), the rest Off */
  const kit = await page.evaluate(() => {
    const { kit } = window.__app;
    return kit.KB.pads.map(p => p.inst);
  });
  assert.equal(kit[8], 2);
  assert.equal(kit[9], 100);
  /* saved to my sounds: a kit with the bytes a project needs */
  await page.locator('#kbOv button', { hasText: 'Save to my sounds' }).click();
  await page.waitForTimeout(400);
  const saved = await page.evaluate(() => {
    const e = window.__app.zen.ZS.list.find(x => x.src === 'kitbuilder');
    if (!e) return null;
    const rec = Uint8Array.from(atob(e.mpj.rec), c => c.charCodeAt(0)),
      key = n => rec[0xa0 + (n - 21) * 20] | (rec[0xa1 + (n - 21) * 20] << 8);
    return {
      name: e.name,
      kind: e.kind,
      k36: key(36),
      k38: key(38),
      k42: key(42),
      insts: Object.keys(e.mpj.inst).sort()
    };
  });
  assert.ok(saved, 'in my sounds');
  assert.equal(saved.kind, 'kit');
  assert.deepEqual([saved.k36, saved.k38, saved.k42], [1, 99, 0], 'kick and snare keys, the rest Off');
  assert.deepEqual(saved.insts, ['0', '1', '99'], 'each key’s instrument copied once');
  assert.deepEqual(errors, []);
});

test('Kit builder data: the audition project holds every instrument, and recordings are trimmed', async () => {
  const { page, errors } = await openApp();
  const r = await page.evaluate(async () => {
    const { kit, tpl } = window.__app,
      count = 200,
      base = new Uint8Array(0xd00),
      table = new Uint8Array(count * 216);
    base.set([73, 78, 73, 84, 32, 75, 73, 84, 32, 32, 32, 32, 32, 32, 32, 32]);
    for (let i = 0; i < count; i++) table.fill(i & 0x7f, i * 216, (i + 1) * 216);
    const set = { base, table, count };
    const u8 = await kit.audition(set, ['drum', 'drum', 'drum', 'tone', 'tone', 'tone', 'tone', 'tone']);
    const read = tpl.read(u8);
    /* a hit: silence, then a decaying tone, then silence */
    const sr = 48000,
      x = new Float32Array(sr);
    for (let i = 4800; i < 4800 + 9600; i++) x[i] = Math.sin(i / 7) * 0.5 * Math.exp(-(i - 4800) / 1500);
    const pcm = kit.trim(x, sr);
    return {
      clips: read[0].clips.filter(Boolean),
      at2: kit.at(set, 2),
      at90: kit.at(set, 90),
      at200: kit.at(set, 201),
      len: pcm.length,
      first: Math.abs(pcm[100]),
      silent: kit.trim(new Float32Array(1000), sr)
    };
  });
  assert.deepEqual(r.clips, ['AUDITION 1', 'AUDITION 2', 'AUDITION 3'], '199 instruments, 88 to a clip');
  assert.deepEqual(r.at2, { clip: 0, note: 21 });
  assert.deepEqual(r.at90, { clip: 1, note: 21 });
  assert.equal(r.at200, null, 'past the table: not in the project');
  assert.ok(r.len > 4000 && r.len < 14000, 'trimmed to the hit: ' + r.len);
  assert.ok(r.first > 1000, 'starts at the hit');
  assert.equal(r.silent, null, 'silence is no recording');
  assert.deepEqual(errors, []);
});

test('Kit builder keys: arrows hear, Enter places, pad keys play, a pad drags onto another, Ctrl+Z undoes', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(async () => (window.__app.ensureAudio(), await window.__app.connectMidi()));
  await page.evaluate(() => window.__app.kit.open());
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#kbOv button', { hasText: 'Pick the update file' }).click();
  await (await chooser).setFiles(standIn(Array.from({ length: N }, (_, i) => (i ? 'Inst ' + (i + 1) : 'Off'))));
  await page.waitForSelector('#kbOv .kbItem');
  const notes = async fn => {
    const n0 = await page.evaluate(() => window.__out.length);
    await fn();
    const got = () =>
      page.evaluate(
        n =>
          window.__out
            .slice(n)
            .filter(m => (m[0] & 0xf0) === 0x90)
            .map(m => m[1]),
        n0
      );
    /* the note can take a moment on a busy machine: wait for it (up to 4 seconds), then a little for any more */
    for (let i = 0; i < 40 && !(await got()).length; i++) await page.waitForTimeout(100);
    await page.waitForTimeout(300);
    return got();
  };
  /* arrow keys: each instrument is heard (No. 2, then No. 3: keys 21 and 22 of clip 1) */
  await page.locator('#kbOv .kbList').focus();
  assert.deepEqual(await notes(() => page.keyboard.press('ArrowDown')), [21]);
  assert.deepEqual(await notes(() => page.keyboard.press('ArrowDown')), [22]);
  const scroll = await page.evaluate(() => document.querySelector('.kbList').scrollTop);
  await page.keyboard.press('Enter');
  /* (the names are the Sound List's: No. 3 is Jazz Kick 2) */
  assert.match(
    await page.locator('#kbOv .kbPad').nth(8).textContent(),
    /Jazz Kick 2/,
    'Enter puts it on the picked pad (9)'
  );
  assert.equal(
    await page.evaluate(() => document.querySelector('.kbList').scrollTop),
    scroll,
    'the list keeps its place'
  );
  /* the pad's key (A for pad 9) plays it */
  await page.locator('#kbOv h3').click();
  assert.deepEqual(await notes(() => page.keyboard.press('a')), [22]);
  /* drag pad 9 onto pad 1: swapped */
  await page.locator('#kbOv .kbPad').nth(8).dragTo(page.locator('#kbOv .kbPad').nth(0));
  assert.match(await page.locator('#kbOv .kbPad').nth(0).textContent(), /Jazz Kick 2/);
  assert.doesNotMatch(await page.locator('#kbOv .kbPad').nth(8).textContent(), /Kick/);
  /* undo twice: back where it was, then empty */
  await page.keyboard.press('Control+z');
  assert.match(await page.locator('#kbOv .kbPad').nth(8).textContent(), /Jazz Kick 2/);
  await page.keyboard.press('Control+z');
  assert.doesNotMatch(await page.locator('#kbOv .kbPad').nth(8).textContent(), /Kick/);
  /* Escape closes it, wherever the focus is */
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#kbOv').count(), 0);
  /* WAV files of recordings */
  const w = await page.evaluate(() => {
    const { kit } = window.__app,
      b = kit.wav({ sr: 48000, pcm: new Int16Array([0, 1000, -1000]) });
    return {
      head: String.fromCharCode(...b.slice(0, 4)) + String.fromCharCode(...b.slice(8, 12)),
      len: b.length,
      name: kit.wavName(537)
    };
  });
  assert.deepEqual(w, { head: 'RIFFWAVE', len: 50, name: 'Percussion/537 Cowbell 1.wav' });
  assert.deepEqual(errors, []);
});
