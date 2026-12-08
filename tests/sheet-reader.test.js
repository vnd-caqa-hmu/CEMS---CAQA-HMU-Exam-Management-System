import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sheetCsvUrl, parseCsv, parseSchedule, filterByDate } from '../js/sheet-reader.js';

test('sheetCsvUrl từ link chỉnh sửa', () => {
  assert.equal(
    sheetCsvUrl('https://docs.google.com/spreadsheets/d/TEST_SHEET_ID_abc-123/edit?gid=0#gid=0', 'HKI 26-27'),
    'https://docs.google.com/spreadsheets/d/TEST_SHEET_ID_abc-123/gviz/tq?tqx=out:csv&sheet=HKI%2026-27'
  );
  assert.throws(() => sheetCsvUrl('https://example.com', 'x'), /link Google Sheet/);
});

test('parseCsv xử lý ngoặc kép, dấu phẩy, xuống dòng', () => {
  assert.deepEqual(parseCsv('a,"b, c","d\ne"\n1,"x""y",\n'), [['a', 'b, c', 'd\ne'], ['1', 'x"y', '']]);
});

const csv = [
  'LỊCH THI HỌC KỲ I,,,,,,',
  ',,,,,,',
  'STT,NGÀY THI,GIỜ THI,TÊN MÔN,KHỐI,ĐỐI TƯỢNG,LẦN',
  '1,T3 01/12/2026,08h30,Tiếng Anh CN nâng cao 2,Y2,CN Điều dưỡng CT Tiên tiến,1',
  '2,,08h30,Hóa sinh 1,Y2,Xét nghiệm y học,1',
  '3,,,Vi sinh,Y2,BS YHDP,2',
  ',,,,,,',
  '4,02/12/2026,13:30,Sinh lý,Y1,BSYK,1',
].join('\n');

test('parseSchedule tìm tiêu đề, điền tiếp ô gộp', () => {
  const rows = parseSchedule(parseCsv(csv));
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[1], { date: { d: 1, m: 12, y: 2026 }, time: '08:30', subject: 'Hóa sinh 1', khoi: 'Y2', doiTuong: 'Xét nghiệm y học', lan: '1' });
  assert.equal(rows[2].time, '08:30');
  assert.deepEqual(rows[3].date, { d: 2, m: 12, y: 2026 });
  assert.equal(filterByDate(rows, { d: 1, m: 12, y: 2026 }).length, 3);
});

test('parseSchedule báo lỗi khi không có cột TÊN MÔN', () => {
  assert.throws(() => parseSchedule([['a', 'b']]), /TÊN MÔN/);
});

test('ngày không có năm lấy năm từ dòng trên; ô không đọc được thì đánh dấu, không mượn dòng trên', () => {
  const rows = parseSchedule(parseCsv([
    'NGÀY THI,GIỜ THI,TÊN MÔN,KHỐI,ĐỐI TƯỢNG,LẦN',
    'T2 30/11/2026,08h30,Môn A,Y1,X,1',
    'T3 01/12,08h30,Môn B,Y1,X,1',
    ',8.30,Môn C,Y1,X,1',
    'sáng thứ 4,09h00,Môn D,Y1,X,1',
  ].join('\n')));
  assert.deepEqual(rows[1].date, { d: 1, m: 12, y: 2026 });
  assert.equal(rows[2].time, null);
  assert.match(rows[2].issue, /giờ/);
  assert.equal(rows[3].date, null);
  assert.match(rows[3].issue, /ngày/);
  assert.equal(filterByDate(rows, { d: 1, m: 12, y: 2026 }).length, 2);
});
