// Per-track audio inputs: the MC-707's inputs are matched to tracks by their names, as Windows lists them
// and as the Linux PipeWire script (scripts/linux/mc707-pipewire.sh) names them.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = globalThis.window || {};
globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {} };
const { AUD, AUDREC, rtAutoMatch } = await import('../src/services/audio-capture.js');

const match = labels => {
  AUD.route = undefined;
  AUDREC.devices = labels.map((label, i) => ({ label, deviceId: 'id' + i }));
  rtAutoMatch();
  return Object.fromEntries(Object.entries(AUD.route || {}).map(([k, r]) => [k, labels[+r.dev.slice(2)]]));
};

test('inputs named with underscores (Linux PipeWire, GitHub issue #7) find their tracks', () => {
  const names = ['MC707_Mix', ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => 'MC707_Track_' + n), 'MC707_Ext_In', 'Built-in'];
  const r = match(names);
  assert.equal(r.mix, 'MC707_Mix');
  assert.equal(r.t0, 'MC707_Track_1');
  assert.equal(r.t7, 'MC707_Track_8');
  assert.equal(r.ext, 'MC707_Ext_In');
  assert.equal(Object.keys(r).length, 10);
});

test('the Windows names still match', () => {
  const r = match(['MC-707 Mix', 'MC-707 Track 3', 'MC-707 (19-20)']);
  assert.deepEqual(r, { mix: 'MC-707 Mix', t2: 'MC-707 Track 3', ext: 'MC-707 (19-20)' });
});
