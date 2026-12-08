import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mergeConfig, parseConfigText } from '../js/config.js';

const def = JSON.parse(fs.readFileSync('config/default.json', 'utf8'));

test('mergeConfig giữ mặc định cho khóa thiếu', () => {
  const c = mergeConfig(def, { sheetName: 'HKII 26-27', rooms: [{ room: '402', capacity: 80 }] });
  assert.equal(c.sheetName, 'HKII 26-27');
  assert.deepEqual(c.rates, [200000, 400000, 500000]);
  assert.deepEqual(c.sources.YHDP, def.sources.YHDP);
  assert.equal(c.rooms[0].capacity, 80);
});

test('parseConfigText kiểm tra hợp lệ', () => {
  assert.throws(() => parseConfigText('not json', def), /không hợp lệ/);
  assert.throws(() => parseConfigText('{"rates":"x"}', def), /rates/);
  assert.equal(parseConfigText('{"afterHours":"17:30"}', def).afterHours, '17:30');
});
