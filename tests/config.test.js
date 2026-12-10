import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildConfig, exportDefaultConfig } from '../js/config.js';

const def = JSON.parse(fs.readFileSync('config/default.json', 'utf8'));

test('cấu hình chung có công suất 12 phòng, không còn Google Sheet', () => {
  assert.equal(def.rooms.length, 12);
  assert.equal(def.rooms.find((r) => r.room === '403').capacity, 72);
  assert.equal(def.rooms.find((r) => r.room === '202').capacity, 41);
  assert.ok(!('sheetUrl' in def) && !('sheetName' in def));
});

test('buildConfig: máy này chỉ thêm/bỏ cặp ghép, không đổi công suất hay mức tiền', () => {
  const d = { ...def, aliases: { a: 'x', b: 'y' } };
  const c = buildConfig(d, { aliases: { b: null, c: 'z' }, rooms: [], rates: [1] });
  assert.deepEqual(c.aliases, { a: 'x', c: 'z' });
  assert.deepEqual(c.rates, def.rates);
  assert.equal(c.rooms.length, 12);
});

test('buildConfig: bản nháp viết tắt của quản trị', () => {
  assert.deepEqual(buildConfig(def, { abbreviations: { TA: 'tiếng anh' } }).abbreviations, { TA: 'tiếng anh' });
  assert.deepEqual(buildConfig(def, {}).abbreviations, def.abbreviations);
});

test('exportDefaultConfig giữ nguyên phần còn lại của default.json', () => {
  const out = JSON.parse(exportDefaultConfig(def, { abbreviations: { X: 'y' }, aliases: { k: 'v' } }));
  assert.deepEqual(out.rooms, def.rooms);
  assert.deepEqual(out.rates, def.rates);
  assert.deepEqual(out.abbreviations, { X: 'y' });
  assert.deepEqual(out.aliases, { k: 'v' });
});
