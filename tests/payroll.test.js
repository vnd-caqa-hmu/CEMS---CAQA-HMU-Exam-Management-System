import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ExcelJS from 'exceljs';
import { splitNames, classifySource, session, isPayable, computePayroll, readReportSheet, buildPayrollWorkbook } from '../js/payroll.js';

const cfg = JSON.parse(fs.readFileSync('config/default.json', 'utf8'));
const SAT = { d: 5, m: 12, y: 2026 };
const TUE = { d: 8, m: 12, y: 2026 };
const SUN = { d: 6, m: 12, y: 2026 };
const row = (time, doiTuong, names, khoi = 'Y2') => ({ time, subject: 'Môn', khoi, doiTuong, names });

test('splitNames', () => {
  assert.deepEqual(splitNames('1, Trần Văn An\n2. Lê Thị Bình\n'), ['Trần Văn An', 'Lê Thị Bình']);
  assert.deepEqual(splitNames('Trần Thị Hà A\nTrần Thị Hà B'), ['Trần Thị Hà A', 'Trần Thị Hà B']);
  assert.deepEqual(splitNames('1.Phạm Văn Cường\n\n2-  Hoàng  Thị Dung'), ['Phạm Văn Cường', 'Hoàng Thị Dung']);
  assert.deepEqual(splitNames(null), []);
});

test('classifySource', () => {
  assert.equal(classifySource({ doiTuong: 'BS YHDP', khoi: 'Y4' }, cfg.sources), 'YHDP');
  assert.equal(classifySource({ doiTuong: 'CNYTCC', khoi: 'Y2' }, cfg.sources), 'YHDP');
  assert.equal(classifySource({ doiTuong: 'DTH', khoi: 'CH34' }, cfg.sources), 'YHDP');
  assert.equal(classifySource({ doiTuong: 'QLYT', khoi: 'NCS 44' }, cfg.sources), 'YHDP');
  assert.equal(classifySource({ doiTuong: 'Cử nhân Dinh dưỡng', khoi: 'Y3' }, cfg.sources), 'YHDP');
  assert.equal(classifySource({ doiTuong: 'RHM', khoi: 'Y3RHM' }, cfg.sources), 'RHM');
  assert.equal(classifySource({ doiTuong: 'CN Điều dưỡng CT Tiên tiến', khoi: 'Y1' }, cfg.sources), 'Truong');
});

test('session & isPayable', () => {
  assert.equal(session('08:00'), 'Sáng');
  assert.equal(session('13:30'), 'Chiều');
  assert.equal(session('16:59'), 'Chiều');
  assert.equal(session('17:00'), 'Tối');
  assert.equal(isPayable(SAT, '08:00', cfg), true);
  assert.equal(isPayable(SUN, '08:00', cfg), true);
  assert.equal(isPayable(TUE, '16:00', cfg), false);
  assert.equal(isPayable(TUE, '17:30', cfg), true);
});

test('thứ 7: 2 ca Trường + 1 ca YHDP cùng buổi = 600.000', () => {
  const r = computePayroll(SAT, [row('08:00', 'Y khoa', ['Cô A']), row('09:15', 'Y khoa', ['Cô A']), row('10:45', 'BS YHDP', ['Cô A'])], cfg);
  assert.equal(r.bySource.Truong.total, 400000);
  assert.equal(r.bySource.YHDP.total, 200000);
  assert.equal(r.total, 600000);
  assert.deepEqual(r.byPerson, [{ name: 'Cô A', YHDP: 200000, RHM: 0, Truong: 400000, total: 600000 }]);
});

test('4 ca cùng buổi cùng nguồn = 500.000; buổi khác tính riêng', () => {
  const rows = ['08:00', '09:15', '10:30', '11:00'].map((t) => row(t, 'Y khoa', ['Thầy B'])).concat([row('13:30', 'Y khoa', ['Thầy B'])]);
  const r = computePayroll(SAT, rows, cfg);
  assert.deepEqual(r.bySource.Truong.lines.map((l) => [l.session, l.count, l.amount]), [['Sáng', 4, 500000], ['Chiều', 1, 200000]]);
});

test('ngày thường chỉ tính ca từ 17h', () => {
  const r = computePayroll(TUE, [row('16:00', 'Y khoa', ['Cô C']), row('17:30', 'Y khoa', ['Cô C'])], cfg);
  assert.equal(r.total, 200000);
  assert.equal(r.skipped.length, 1);
  assert.equal(r.bySource.Truong.lines[0].session, 'Tối');
});

test('cùng người ghi ở 2 dòng cùng giờ cùng nguồn chỉ tính 1 ca', () => {
  const r = computePayroll(SAT, [row('08:00', 'Y khoa', ['Cô D']), row('08:00', 'BSYK', ['Cô D'])], cfg);
  assert.equal(r.total, 200000);
});

const FILE = 'tests/fixtures/TC_thi.xlsx';
test('đọc file báo cáo mẫu', { skip: !fs.existsSync(FILE) }, async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(FILE);
  const rep = readReportSheet(wb.getWorksheet('28.11.26'));
  assert.deepEqual(rep.date, { d: 28, m: 11, y: 2026 });
  assert.ok(rep.warnings.some((w) => /23\/10\/2025/.test(w)));
  const first = rep.rows[0];
  assert.equal(first.time, '08:00');
  assert.equal(first.names.length, 4);
  assert.ok(first.names.every((n) => !/^\d/.test(n)));
  const r = computePayroll(rep.date, rep.rows, cfg);
  // Có người coi chiều thứ 7: 2 ca YHDP + 1 ca Trường = 600.000
  assert.ok(r.byPerson.some((p) => p.YHDP === 400000 && p.Truong === 200000 && p.total === 600000));
  const buf = await buildPayrollWorkbook(r, ExcelJS);
  const out = new ExcelJS.Workbook();
  await out.xlsx.load(buf);
  assert.deepEqual(out.worksheets.map((w) => w.name), ['Vien_YHDP', 'Vien_RHM', 'Truong', 'Theo_GV', 'Chi_tiet_ca', 'Khong_tinh']);
});

test('cùng tên khác cách gõ (hoa thường, dấu tổ hợp) vẫn là một người', () => {
  const decomposed = 'Nguyễn Văn E'.normalize('NFD');
  const r = computePayroll(SAT, [row('08:00', 'Y khoa', ['Nguyễn Văn E']), row('09:15', 'Y khoa', [decomposed]), row('10:30', 'Y khoa', ['nguyễn  văn e']), row('11:00', 'BS YHDP', ['Nguyễn Văn E'])], cfg);
  assert.equal(r.total, 700000);
  assert.equal(r.byPerson.length, 1);
  assert.equal(r.byPerson[0].name, 'Nguyễn Văn E');
});

test('đối tượng viết đầy đủ và không khớp nhầm', () => {
  assert.equal(classifySource({ doiTuong: 'BS Y học dự phòng', khoi: 'Y4' }, cfg.sources), 'YHDP');
  assert.equal(classifySource({ doiTuong: 'Cử nhân Y tế công cộng', khoi: 'Y2' }, cfg.sources), 'YHDP');
  assert.equal(classifySource({ doiTuong: 'ĐD TH', khoi: 'Y2' }, cfg.sources), 'Truong');
});

test('dòng có tên CBCT nhưng không đọc được giờ thì cảnh báo', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('05.12.26');
  ws.getCell('B19').value = 'Ca 1'; ws.getCell('C19').value = 'Môn X'; ws.getCell('H19').value = 'Cô A';
  ws.getCell('B20').value = '08:00'; ws.getCell('C20').value = 'Môn Y'; ws.getCell('H20').value = 'Cô B';
  ws.getCell('C21').value = 'TỔNG SỐ';
  const rep = readReportSheet(ws);
  assert.equal(rep.rows.length, 1);
  assert.ok(rep.warnings.some((w) => /dòng 19/.test(w)));
});

test('đọc file tổ chức thi: sheet tên bất kỳ, lấy cả cột LẦN', () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sheet bất kỳ');
  ws.getCell('B19').value = 8.5 / 24; ws.getCell('C19').value = 'Vi sinh'; ws.getCell('D19').value = 'Y3';
  ws.getCell('E19').value = 'BS Y khoa'; ws.getCell('F19').value = 2;
  ws.getCell('C20').value = 'TỔNG SỐ';
  const rep = readReportSheet(ws);
  assert.equal(rep.date, null);
  assert.deepEqual(
    { time: rep.rows[0].time, subject: rep.rows[0].subject, khoi: rep.rows[0].khoi, doiTuong: rep.rows[0].doiTuong, lan: rep.rows[0].lan },
    { time: '08:30', subject: 'Vi sinh', khoi: 'Y3', doiTuong: 'BS Y khoa', lan: '2' }
  );
});
