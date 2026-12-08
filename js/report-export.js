// Ghi báo cáo tổ chức thi vào file Excel mẫu (giữ định dạng, công thức).
import { timeToMinutes } from './util.js';

export const FIRST_ROW = 19;
export const LAST_ROW = 123;

const pad = (n) => String(n).padStart(2, '0');

/**
 * @param {ArrayBuffer|Uint8Array} templateBuf  file mẫu .xlsx
 * @param {{d,m,y}} date
 * @param {Array<{time,subject,khoi,doiTuong,lan,rooms,count,kddk}>} lines
 * @param {*} ExcelJS
 * @returns {Promise<ArrayBuffer>}
 */
export async function buildReport(templateBuf, date, lines, ExcelJS) {
  const max = LAST_ROW - FIRST_ROW + 1;
  if (lines.length > max) throw new Error(`Quá ${max} môn thi, file mẫu chỉ có ${max} dòng (19–123).`);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(templateBuf);
  const ws = wb.getWorksheet('Mau') || wb.worksheets[0];
  for (const other of wb.worksheets.slice()) if (other.id !== ws.id) wb.removeWorksheet(other.id);
  ws.name = `${pad(date.d)}.${pad(date.m)}.${String(date.y).slice(-2)}`;
  ws.getCell('W1').value = date.d;
  ws.getCell('W2').value = date.m;
  ws.getCell('W3').value = date.y;

  // Cột A (TT): đánh số lại theo số môn thực tế để ô "Số môn thi" (=COUNT(A:A)) đúng.
  for (let r = FIRST_ROW; r <= LAST_ROW; r++) ws.getCell(`A${r}`).value = r - FIRST_ROW < lines.length ? r - FIRST_ROW + 1 : null;

  lines.forEach((l, i) => {
    const r = FIRST_ROW + i;
    const set = (col, v) => { if (v !== null && v !== undefined && v !== '') ws.getCell(`${col}${r}`).value = v; };
    if (l.time && /^\d\d:\d\d$/.test(l.time)) {
      const c = ws.getCell(`B${r}`);
      c.value = timeToMinutes(l.time) / (24 * 60);
      c.numFmt = 'h:mm';
    }
    set('C', l.subject);
    set('D', l.khoi);
    set('E', l.doiTuong);
    const lan = Number(l.lan);
    set('F', Number.isFinite(lan) && String(l.lan).trim() !== '' ? lan : l.lan);
    set('I', (l.rooms || []).join(', '));
    set('J', l.count);
    set('K', l.kddk);
  });
  // Bỏ kết quả công thức cũ để Excel/LibreOffice tính lại khi mở file.
  ws.eachRow({ includeEmpty: false }, (row) => {
    row.eachCell({ includeEmpty: false }, (cell) => {
      const v = cell.value;
      if (v && typeof v === 'object' && 'formula' in v && !v.sharedFormula) cell.value = { formula: v.formula };
    });
  });
  wb.calcProperties = { ...(wb.calcProperties || {}), fullCalcOnLoad: true };
  return wb.xlsx.writeBuffer();
}
