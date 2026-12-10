import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ExcelJS from 'exceljs';
import { matchSchedule, aliasKey, scheduleKey, buildReportLines } from '../js/matcher.js';
import { buildReport } from '../js/report-export.js';
import { normalizeTime } from '../js/util.js';

const cfg = JSON.parse(fs.readFileSync('config/default.json', 'utf8'));
const sched = (time, subject, khoi, doiTuong, lan = '1') => ({ date: { d: 1, m: 12, y: 2026 }, time, subject, khoi, doiTuong, lan });
const grp = (time, subject, doiTuong, lan = '1', extra = {}) => ({ key: [time, subject, doiTuong, lan].join('|'), time, subject, doiTuong, lan, rooms: ['401A'], count: 10, kddk: 0, sourceFiles: ['x.pdf'], ...extra });

const pdfTA = grp('08:30', 'Tiếng anh CN nâng cao 2 (nghe, đọc)', 'Y2 ĐD TT', '1', { rooms: ['401A', '402A', '403A'], count: 120, kddk: 6 });

test('tự ghép môn tên khác nhau', () => {
  const s = [sched('08:30', 'Tiếng Anh chuyên ngành nâng cao 2', 'Y2', 'CN Điều dưỡng CT Tiên tiến'), sched('08:30', 'Hóa sinh 1', 'Y2', 'Xét nghiệm y học')];
  const g = [pdfTA, grp('08:30', 'Hóa sinh 1', 'Y2 XNYH')];
  const r = matchSchedule(s, g, cfg);
  const ta = r.find((x) => x.schedule === s[0]);
  assert.equal(ta.group, pdfTA);
  assert.equal(ta.status, 'auto');
  assert.equal(r.find((x) => x.schedule === s[1]).status, 'auto');
});

test('khác giờ thì không ghép', () => {
  const s = [sched('09:15', 'Tiếng Anh chuyên ngành nâng cao 2', 'Y2', 'CN Điều dưỡng CT Tiên tiến')];
  const r = matchSchedule(s, [pdfTA], cfg);
  assert.deepEqual(r.map((x) => x.status).sort(), ['missing-pdf', 'unmatched-pdf']);
});

test('hai ứng viên gần giống nhau → cần xem lại', () => {
  const s = [sched('13:30', 'Vi sinh', 'Y2', 'BS YHDP')];
  const g = [grp('13:30', 'Vi sinh', 'Y2 BS YHDP A'), grp('13:30', 'Vi sinh', 'Y2 BS YHDP B')];
  const r = matchSchedule(s, g, cfg);
  assert.equal(r.find((x) => x.schedule).status, 'review');
});

test('lựa chọn đã ghi nhớ thắng tuyệt đối', () => {
  const s = [sched('08:30', 'Môn hoàn toàn khác', 'Y9', 'ABC')];
  const aliases = { [aliasKey(pdfTA)]: scheduleKey(s[0]) };
  const r = matchSchedule(s, [pdfTA], { ...cfg, aliases });
  assert.equal(r[0].group, pdfTA);
  assert.equal(r[0].status, 'auto');
});

test('dòng báo cáo: lấy khối/đối tượng từ lịch, số liệu từ PDF', () => {
  const s = [sched('08:30', 'Tiếng Anh chuyên ngành nâng cao 2', 'Y2', 'CN Điều dưỡng CT Tiên tiến'), sched('07:00', 'Môn thiếu PDF', 'Y1', 'BSYK')];
  const lines = buildReportLines(matchSchedule(s, [pdfTA, grp('16:00', 'Môn lạ', 'YHDP')], cfg));
  // Giữ thứ tự như file TC thi (08:30 rồi 07:00), môn chỉ có trong PDF xếp cuối.
  assert.deepEqual(lines.map((l) => l.time), ['08:30', '07:00', '16:00']);
  assert.deepEqual(lines[0], { time: '08:30', subject: 'Tiếng Anh chuyên ngành nâng cao 2', khoi: 'Y2', doiTuong: 'CN Điều dưỡng CT Tiên tiến', lan: '1', rooms: ['401A', '402A', '403A'], count: 120, kddk: 6 });
  assert.equal(lines[1].count, null);
  assert.equal(lines[2].khoi, '');
});

test('giữ nguyên thứ tự môn của file TC thi dù ghép với PDF', () => {
  const s = [sched('08:00', 'Tiếng anh chung 3', 'Y1', 'CN ĐD TT'), sched('08:00', 'Ngoại ngữ 3 (Pháp)', 'Y2', 'BSYK'), sched('13:30', 'Lý sinh y học', 'Y1', 'PHCN'), sched('09:00', 'Tiếng anh chung 3 (nói)', 'Y1', 'CN ĐD TT')];
  const g = [grp('08:00', 'Ngoại ngữ 3 (Pháp)', 'Y2 BSYK'), grp('08:00', 'Tiếng anh chung 3', 'Y1 CN ĐD TT'), grp('09:00', 'Tiếng anh chung 3 (nói)', 'Y1 CN ĐD TT'), grp('10:00', 'Môn ngoài file', 'X')];
  const lines = buildReportLines(matchSchedule(s, g, cfg));
  assert.deepEqual(lines.map((l) => l.subject), ['Tiếng anh chung 3', 'Ngoại ngữ 3 (Pháp)', 'Lý sinh y học', 'Tiếng anh chung 3 (nói)', 'Môn ngoài file']);
});

test('xuất báo cáo theo mẫu', async () => {
  const tpl = fs.readFileSync('templates/Mau_Bao_cao.xlsx');
  const lines = [{ time: '08:30', subject: 'Tiếng Anh CN NC2', khoi: 'Y2', doiTuong: 'ĐD TT', lan: '1', rooms: ['401A', '402A', '403A'], count: 120, kddk: 6 }];
  const buf = await buildReport(tpl, { d: 1, m: 12, y: 2026 }, lines, ExcelJS);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  assert.deepEqual(wb.worksheets.map((w) => w.name), ['01.12.26']);
  const ws = wb.worksheets[0];
  assert.deepEqual([ws.getCell('W1').value, ws.getCell('W2').value, ws.getCell('W3').value], [1, 12, 2026]);
  assert.equal(ws.getCell('C19').value, 'Tiếng Anh CN NC2');
  assert.equal(ws.getCell('I19').value, '401A, 402A, 403A');
  assert.equal(ws.getCell('J19').value, 120);
  assert.equal(ws.getCell('K19').value, 6);
  assert.equal(normalizeTime(ws.getCell('B19').value), '08:30');
  assert.equal(ws.getCell('M19').value.formula, 'J19-K19-L19');
  assert.equal(ws.getCell('C20').value, null);
  assert.equal(ws.getCell('A19').value, 1);
  assert.equal(ws.getCell('A20').value, null);
  assert.equal(ws.getCell('A123').value, null);
  const many = Array(106).fill(lines[0]);
  await assert.rejects(buildReport(tpl, { d: 1, m: 12, y: 2026 }, many, ExcelJS), /105/);
});

test('file mẫu không chứa tên cán bộ', async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile('templates/Mau_Bao_cao.xlsx');
  const ws = wb.worksheets[0];
  for (const a of ['D12', 'D13', 'D14', 'C135', 'N135']) assert.equal(ws.getCell(a).value, null, a);
  for (let r = 19; r <= 123; r++) assert.equal(ws.getCell(`U${r}`).value, null, `U${r}`);
});
