// Các kiểm tra trên danh sách thi: trùng mã SV, công suất phòng, bảng tổng hợp.
import { roomBase } from './util.js';

const EMPTY_NOTES = ['', 'none', 'nan', 'kđđ', 'không xác định', 'chưa có thông tin'];

function* allRows(files) {
  for (const f of files) for (const r of f.rows) yield { f, r };
}

/** Cùng ca (giờ thi) mà một MSV xuất hiện từ 2 lần. */
export function checkDuplicates(files) {
  const map = new Map();
  for (const { f, r } of allRows(files)) {
    const msv = r.msv.trim();
    if (!msv) continue;
    const key = `${r.time}|${msv}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push({ subject: f.subject, doiTuong: f.doiTuong, room: r.room, name: r.name, fileName: f.fileName });
  }
  const out = [];
  for (const [key, entries] of map) {
    if (entries.length < 2) continue;
    const [time, msv] = key.split('|');
    out.push({ time, msv, entries });
  }
  return out.sort((a, b) => a.time.localeCompare(b.time) || a.msv.localeCompare(b.msv));
}

/** Tổng SV theo (ca, phòng gốc) so với công suất. rooms: [{room, capacity}] */
export function checkCapacity(files, rooms = []) {
  const capOf = new Map(rooms.filter((r) => r.room).map((r) => [roomBase(r.room), Number(r.capacity)]));
  const map = new Map();
  for (const { r } of allRows(files)) {
    if (!r.room) continue;
    const base = roomBase(r.room);
    const key = `${r.time}|${base}`;
    if (!map.has(key)) map.set(key, { time: r.time, base, total: 0, parts: {} });
    const g = map.get(key);
    g.total++;
    g.parts[r.room] = (g.parts[r.room] || 0) + 1;
  }
  return [...map.values()]
    .map((g) => {
      const capacity = capOf.has(g.base) && Number.isFinite(capOf.get(g.base)) ? capOf.get(g.base) : null;
      const status = capacity === null ? 'unknown' : g.total > capacity ? 'over' : 'ok';
      return { ...g, capacity, status };
    })
    .sort((a, b) => a.time.localeCompare(b.time) || a.base.localeCompare(b.base, 'vi', { numeric: true }));
}

/** Tổng SV theo (ca, phòng) — như bảng "Kiểm tra tổng số SV theo phòng" bản cũ. */
export function roomSummary(files) {
  const map = new Map();
  for (const { r } of allRows(files)) {
    const key = `${r.time}|${r.room}`;
    map.set(key, (map.get(key) || 0) + 1);
  }
  return [...map.entries()]
    .map(([k, total]) => { const [time, room] = k.split('|'); return { time, room, total }; })
    .sort((a, b) => a.time.localeCompare(b.time) || a.room.localeCompare(b.room, 'vi', { numeric: true }));
}

/** Tổ: số thuần hoặc trống → "-", có chữ (CH 33, NT48) → giữ nguyên. */
export function processTo(v) {
  const s = String(v ?? '').trim();
  if (!s || ['none', 'nan', 'kđđ', 'chưa có thông tin'].includes(s.toLowerCase())) return '-';
  if (/^\d+$/.test(s)) return '-';
  return s;
}

/** Thống kê chi tiết theo Môn – Phòng – Tổ (như bản cũ). */
export function detailSummary(files) {
  const map = new Map();
  for (const { f, r } of allRows(files)) {
    const to = processTo(r.to);
    const key = [r.time, f.subject, f.doiTuong, to, f.lan, r.room].join('|');
    if (!map.has(key)) map.set(key, { time: r.time, subject: f.subject, doiTuong: f.doiTuong, to, lan: f.lan, room: r.room, count: 0, notes: 0 });
    const g = map.get(key);
    g.count++;
    if (!EMPTY_NOTES.includes(r.note.trim().toLowerCase())) g.notes++;
  }
  return [...map.values()].sort(
    (a, b) => a.time.localeCompare(b.time) || a.subject.localeCompare(b.subject, 'vi') || a.room.localeCompare(b.room, 'vi', { numeric: true })
  );
}
