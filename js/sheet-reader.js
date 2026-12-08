// Đọc lịch thi từ Google Sheet (chia sẻ công khai) qua endpoint gviz CSV.
import { normalizeText, normalizeTime, parseViDate, sameDate } from './util.js';

export function sheetCsvUrl(link, sheetName) {
  const m = String(link || '').match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (!m) throw new Error('Không nhận ra link Google Sheet. Hãy dán link dạng https://docs.google.com/spreadsheets/d/...');
  return `https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName || '')}`;
}

/** Bộ đọc CSV chuẩn RFC 4180 (ngoặc kép, dấu phẩy và xuống dòng trong ô). */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let q = false;
  const s = String(text).replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const COLS = {
  date: 'ngay thi',
  time: 'gio thi',
  subject: 'ten mon',
  khoi: 'khoi',
  doiTuong: 'doi tuong',
  lan: 'lan',
};

/** Chuyển bảng CSV thành danh sách môn thi; điền tiếp ngày/giờ bị gộp ô. */
export function parseSchedule(rows) {
  const hIdx = rows.findIndex((r) => r.some((c) => normalizeText(c) === COLS.subject));
  if (hIdx < 0) throw new Error('Không tìm thấy dòng tiêu đề có cột "TÊN MÔN" trong Google Sheet.');
  const header = rows[hIdx].map(normalizeText);
  const idx = {};
  for (const [k, name] of Object.entries(COLS)) {
    idx[k] = header.findIndex((h) => h === name);
    if (idx[k] < 0) idx[k] = header.findIndex((h) => h.startsWith(name));
  }
  const out = [];
  let lastDate = null;
  let lastTime = null;
  for (const [i, r] of rows.slice(hIdx + 1).entries()) {
    const get = (k) => (idx[k] >= 0 ? String(r[idx[k]] ?? '').trim() : '');
    const issues = [];
    // Ô trống (gộp ô) thì lấy dòng trên; ô có chữ mà không đọc được thì không đoán.
    let date = lastDate;
    const dRaw = get('date');
    if (dRaw) {
      date = parseViDate(dRaw, lastDate?.y ?? new Date().getFullYear());
      if (!date) issues.push(`không đọc được ngày "${dRaw}"`);
      lastDate = date;
    }
    let time = lastTime;
    const tRaw = get('time');
    if (tRaw) {
      time = normalizeTime(tRaw);
      if (!time) issues.push(`không đọc được giờ "${tRaw}"`);
      lastTime = time;
    }
    const subject = get('subject');
    if (!subject) continue;
    const row = { date, time, subject, khoi: get('khoi'), doiTuong: get('doiTuong'), lan: get('lan') };
    if (issues.length) row.issue = `Dòng ${hIdx + i + 2} (${subject}): ${issues.join(', ')}`;
    out.push(row);
  }
  return out;
}

export const filterByDate = (rows, date) => rows.filter((r) => sameDate(r.date, date));

export async function fetchSchedule(link, sheetName) {
  const url = sheetCsvUrl(link, sheetName);
  let text;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    text = await res.text();
  } catch (e) {
    throw new Error('Không đọc được Google Sheet: kiểm tra Sheet đã chia sẻ "Bất kỳ ai có đường liên kết" và tên sheet đúng chưa.');
  }
  if (/^\s*<(!doctype|html)/i.test(text)) {
    throw new Error('Không đọc được Google Sheet: Sheet chưa chia sẻ công khai (Google trả về trang đăng nhập).');
  }
  return parseSchedule(parseCsv(text));
}
