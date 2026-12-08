import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeText, normalizeTime, parseViDate, roomBase, similarity } from '../js/util.js';

test('normalizeText bỏ dấu, chữ thường', () => {
  assert.equal(normalizeText('Đối tượng'), 'doi tuong');
  assert.equal(normalizeText('  Tiếng anh (nghe, đọc) '), 'tieng anh nghe doc');
});
test('normalizeTime nhiều dạng', () => {
  assert.equal(normalizeTime('08h30'), '08:30');
  assert.equal(normalizeTime('8h30'), '08:30');
  assert.equal(normalizeTime('08:30:00'), '08:30');
  assert.equal(normalizeTime('8h'), '08:00');
  assert.equal(normalizeTime(0.3541666667), '08:30');
  assert.equal(normalizeTime(new Date(Date.UTC(1899, 11, 30, 13, 30))), '13:30');
  assert.equal(normalizeTime(''), null);
});
test('parseViDate', () => {
  assert.deepEqual(parseViDate('T3 01/12/2026'), { d: 1, m: 12, y: 2026 });
  assert.deepEqual(parseViDate('1/12/2026'), { d: 1, m: 12, y: 2026 });
  assert.deepEqual(parseViDate('Date(2026,11,1)'), { d: 1, m: 12, y: 2026 });
  assert.deepEqual(parseViDate(new Date(Date.UTC(2026, 11, 1))), { d: 1, m: 12, y: 2026 });
  assert.deepEqual(parseViDate('01.12.26'), { d: 1, m: 12, y: 2026 });
  assert.equal(parseViDate('abc'), null);
});
test('roomBase gộp cửa A/B', () => {
  assert.equal(roomBase('402 A'), '402');
  assert.equal(roomBase('402B'), '402');
  assert.equal(roomBase('402-B'), '402');
  assert.equal(roomBase('Hội trường'), 'Hội trường');
});
test('similarity', () => {
  assert.ok(similarity('Tiếng anh CN nâng cao 2', 'Tiếng Anh CN NC2') > 0.5);
  assert.equal(similarity('abc', 'abc'), 1);
  assert.ok(similarity('Hóa sinh 1', 'Vi sinh') < 0.6);
});
