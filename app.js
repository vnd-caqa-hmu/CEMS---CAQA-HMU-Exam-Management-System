// Giao diện web tĩnh Công cụ Khảo thí HMU. Logic xử lý nằm trong js/*.js.
import * as pdfjsLib from './lib/pdf.min.mjs';
import { formatDate, parseViDate, sameDate, weekday } from './js/util.js';
import { fetchSchedule, filterByDate } from './js/sheet-reader.js';
import { extractPdf, groupExams } from './js/pdf-parser.js';
import { checkDuplicates, checkCapacity, detailSummary } from './js/checks.js';
import { matchSchedule, buildReportLines, aliasKey, scheduleKey } from './js/matcher.js';
import { buildReport } from './js/report-export.js';
import { readReportSheet, computePayroll, buildPayrollWorkbook, SOURCES, SOURCE_LABEL } from './js/payroll.js';
import { loadConfig, saveConfig, parseConfigText } from './js/config.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./lib/pdf.worker.min.mjs', import.meta.url).href;
const ExcelJS = window.ExcelJS;
const TEMPLATE_KEY = 'cems.template.v1';
const DAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (n) => Number(n || 0).toLocaleString('vi-VN');
const pad = (n) => String(n).padStart(2, '0');
const dateToInput = (d) => (d ? `${d.y}-${pad(d.m)}-${pad(d.d)}` : '');
const inputToDate = (v) => { const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? { d: +m[3], m: +m[2], y: +m[1] } : null; };
const dayLabel = (d) => (d ? `${DAYS[weekday(d)]}, ${formatDate(d)}` : '');

function setStatus(el, msg, kind = '') {
  el.textContent = msg;
  el.className = `status ${kind}`;
}

function download(buf, name, type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
  const url = URL.createObjectURL(new Blob([buf], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function table(columns, rows, rowClass = () => '') {
  const head = columns.map((c) => `<th class="${c.num ? 'num' : ''}">${esc(c.label)}</th>`).join('');
  const body = rows.map((r) => `<tr class="${rowClass(r)}">${columns.map((c) => {
    const v = c.html ? c.html(r) : esc(c.get ? c.get(r) : r[c.key]);
    return `<td class="${c.left ? 'left' : ''}${c.num ? ' num' : ''}">${v}</td>`;
  }).join('')}</tr>`).join('');
  return `<table><thead><tr>${head}</tr></thead><tbody>${body || `<tr><td colspan="${columns.length}" class="muted">Không có dữ liệu</td></tr>`}</tbody></table>`;
}

// ---------------- Cấu hình ----------------
let DEFAULTS = null;
let cfg = null;

async function initConfig() {
  DEFAULTS = await (await fetch('config/default.json')).json();
  cfg = loadConfig(DEFAULTS);
}
const persist = () => saveConfig(cfg);

// ---------------- Tabs ----------------
$$('.tab').forEach((b) => b.addEventListener('click', () => {
  $$('.tab').forEach((x) => x.classList.toggle('active', x === b));
  $$('.panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${b.dataset.tab}`));
  if (b.dataset.tab === 'settings') renderSettings();
}));

// =====================================================================
// ① KIỂM TRA DANH SÁCH THI
// =====================================================================
const state = { schedule: null, scheduleIssues: [], files: [] };

function checkDate() { return inputToDate($('#check-date').value); }

function renderScheduleSource() {
  $('#schedule-source').textContent = `Nguồn: sheet "${cfg.sheetName}" (đổi ở Cài đặt mỗi học kỳ)`;
}

$('#btn-load-schedule').addEventListener('click', async () => {
  const st = $('#schedule-status');
  const d = checkDate();
  if (!d) return setStatus(st, 'Hãy chọn ngày thi trước.', 'err');
  setStatus(st, 'Đang tải lịch thi…');
  try {
    const all = await fetchSchedule(cfg.sheetUrl, cfg.sheetName);
    state.schedule = filterByDate(all, d);
    state.scheduleIssues = all.filter((r) => r.issue && (!r.date || sameDate(r.date, d))).map((r) => r.issue);
    if (!state.schedule.length) setStatus(st, `Đã đọc ${all.length} dòng lịch nhưng không có môn nào ngày ${formatDate(d)}. Kiểm tra ngày hoặc tên sheet.`, 'err');
    else setStatus(st, `✓ Đã tải ${state.schedule.length} môn thi ngày ${dayLabel(d)} (trong ${all.length} dòng của sheet).`, 'ok');
  } catch (e) {
    state.schedule = null;
    state.scheduleIssues = [];
    setStatus(st, `${e.message} Bạn vẫn có thể kiểm tra chỉ với PDF.`, 'err');
  }
  recompute();
});

$('#check-date').addEventListener('change', () => {
  state.scheduleIssues = [];
  if (state.schedule) { state.schedule = null; setStatus($('#schedule-status'), 'Đã đổi ngày, hãy tải lại lịch thi.'); }
  recompute();
});

// Kéo thả PDF
const dz = $('#dropzone');
['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('drag'); }));
['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('drag'); }));
dz.addEventListener('drop', (e) => addPdfs([...e.dataTransfer.files]));
$('#pdf-input').addEventListener('change', (e) => { addPdfs([...e.target.files]); e.target.value = ''; });

async function addPdfs(list) {
  const pdfs = list.filter((f) => /\.pdf$/i.test(f.name));
  if (!pdfs.length) return;
  const bar = $('#pdf-progress');
  bar.hidden = false;
  for (let i = 0; i < pdfs.length; i++) {
    const f = pdfs[i];
    bar.querySelector('span').textContent = `Đang đọc ${i + 1}/${pdfs.length}: ${f.name}`;
    bar.querySelector('div').style.width = `${(i / pdfs.length) * 100}%`;
    try {
      const parsed = await extractPdf(await f.arrayBuffer(), pdfjsLib, f.name);
      state.files = state.files.filter((x) => x.fileName !== f.name).concat(parsed);
    } catch (e) {
      state.files = state.files.filter((x) => x.fileName !== f.name).concat({ fileName: f.name, subject: '', doiTuong: '', lan: '', date: null, rows: [], warnings: [`Không đọc được file: ${e.message}`] });
    }
  }
  bar.hidden = true;
  // Chưa tải lịch thì lấy ngày theo PDF
  if (!state.schedule) {
    const d = state.files.find((f) => f.date)?.date;
    if (d) $('#check-date').value = dateToInput(d);
  }
  recompute();
}

function renderFileList() {
  $('#file-list').innerHTML = state.files.map((f, i) => `<span class="chip ${f.warnings.length ? 'warn' : ''}" title="${esc(f.subject)} – ${esc(f.doiTuong)} – ${f.rows.length} SV">
    ${esc(f.fileName)} (${f.rows.length})<button data-i="${i}" title="Bỏ file">×</button></span>`).join('')
    + (state.files.length ? ' <button class="btn small" id="btn-clear-pdf">Xóa tất cả</button>' : '');
  $$('#file-list .chip button').forEach((b) => b.addEventListener('click', () => { state.files.splice(+b.dataset.i, 1); recompute(); }));
  $('#btn-clear-pdf')?.addEventListener('click', () => { state.files = []; recompute(); });
}

let lastResults = [];
let lastDetail = [];

function recompute() {
  renderFileList();
  const box = $('#check-results');
  const files = state.files.filter((f) => f.rows.length);
  if (!state.files.length && !state.schedule) { box.hidden = true; return; }
  box.hidden = false;

  const d = checkDate();
  const groups = groupExams(files);
  const schedule = state.schedule || [];
  const results = matchSchedule(schedule, groups, cfg);
  lastResults = results;
  const dups = checkDuplicates(files);
  const caps = checkCapacity(files, cfg.rooms);
  lastDetail = detailSummary(files);

  // Cảnh báo
  const warns = [];
  for (const c of caps.filter((x) => x.status === 'over')) {
    warns.push(['red', `Phòng ${c.base} – ca ${c.time}: ${c.total} SV vượt công suất ${c.capacity} (${Object.entries(c.parts).map(([r, n]) => `${r}: ${n}`).join(', ')})`]);
  }
  for (const x of dups) {
    warns.push(['red', `Trùng mã SV ${x.msv} – ca ${x.time}: ${x.entries.map((e) => `${e.name ? e.name + ' – ' : ''}${e.subject} (${e.doiTuong}, phòng ${e.room})`).join(' | ')}`]);
  }
  for (const f of state.files) {
    if (d && f.date && !sameDate(f.date, d)) warns.push(['red', `File ${f.fileName} là ngày thi ${formatDate(f.date)}, khác ngày đang kiểm tra ${formatDate(d)}.`]);
    for (const w of f.warnings) warns.push(['amber', `${f.fileName}: ${w}`]);
  }
  if (state.schedule) {
    for (const r of results.filter((x) => x.status === 'missing-pdf')) warns.push(['amber', `Lịch có môn "${r.schedule.subject}" (${r.schedule.khoi} – ${r.schedule.doiTuong}, ${r.schedule.time}) nhưng chưa có PDF.`]);
    for (const r of results.filter((x) => x.status === 'unmatched-pdf')) warns.push(['amber', `PDF môn "${r.group.subject}" (${r.group.doiTuong}, ${r.group.time}) không có trong lịch thi.`]);
  }
  for (const m of state.scheduleIssues) warns.push(['amber', `Google Sheet – ${m}`]);
  const unknownCap = caps.filter((x) => x.status === 'unknown').map((x) => x.base);
  if (unknownCap.length) warns.push(['amber', `Chưa khai công suất cho phòng: ${[...new Set(unknownCap)].join(', ')} (vào Cài đặt).`]);
  $('#warnings').innerHTML = warns.length
    ? `<ul class="warn-list">${warns.map(([k, m]) => `<li class="${k}">${k === 'red' ? '⛔' : '⚠'} ${esc(m)}</li>`).join('')}</ul>`
    : '<p class="ok-msg">✓ Không phát hiện vấn đề: không trùng mã SV, không phòng nào vượt công suất.</p>';

  // Thẻ tóm tắt
  const nRed = warns.filter((w) => w[0] === 'red').length;
  const totalSv = files.reduce((s, f) => s + f.rows.length, 0);
  const matched = results.filter((r) => r.schedule && r.group).length;
  $('#summary-cards').innerHTML = [
    `<div class="stat ${nRed ? 'red' : 'green'}"><div class="label">Lỗi cần xử lý</div><div class="value">${nRed}</div></div>`,
    `<div class="stat amber"><div class="label">Cần xem lại</div><div class="value">${warns.length - nRed}</div></div>`,
    state.schedule ? `<div class="stat"><div class="label">Môn trong lịch có PDF</div><div class="value">${matched}/${schedule.length}</div></div>` : '',
    `<div class="stat"><div class="label">Số file PDF · nhóm môn</div><div class="value">${state.files.length} · ${groups.length}</div></div>`,
    `<div class="stat"><div class="label">Tổng thí sinh</div><div class="value">${totalSv.toLocaleString('vi-VN')}</div></div>`,
  ].join('');

  renderMatchTable(results, groups);

  $('#capacity-table').innerHTML = table([
    { label: 'Ca thi', key: 'time' },
    { label: 'Phòng', key: 'base' },
    { label: 'Chi tiết cửa', left: true, get: (r) => Object.entries(r.parts).map(([k, v]) => `${k}: ${v}`).join(' · ') },
    { label: 'Tổng SV', key: 'total', num: true },
    { label: 'Công suất', get: (r) => r.capacity ?? '?', num: true },
    { label: 'Tình trạng', get: (r) => ({ over: '⛔ Vượt', ok: '✓', unknown: 'Chưa khai' })[r.status] },
  ], caps, (r) => (r.status === 'ok' ? '' : r.status));

  $('#detail-table').innerHTML = table([
    { label: 'Giờ thi', key: 'time' },
    { label: 'Tên môn', key: 'subject', left: true },
    { label: 'Đối tượng', key: 'doiTuong', left: true },
    { label: 'Tổ', key: 'to' },
    { label: 'Lần', key: 'lan' },
    { label: 'Phòng', key: 'room' },
    { label: 'Số MSV', key: 'count', num: true },
    { label: 'Số ghi chú', key: 'notes', num: true },
  ], lastDetail);
}

function renderMatchTable(results, groups) {
  const statusIcon = { auto: '✓', review: '🟡', 'missing-pdf': '✗ thiếu PDF', 'unmatched-pdf': '✗ ngoài lịch' };
  const cls = { auto: '', review: 'review', 'missing-pdf': 'missing', 'unmatched-pdf': 'unmatched' };
  const html = table([
    { label: '', html: (r) => statusIcon[r.status] },
    { label: 'Giờ', get: (r) => (r.schedule || r.group).time },
    { label: 'Tên môn (lịch)', left: true, get: (r) => r.schedule?.subject ?? '—' },
    { label: 'Khối', get: (r) => r.schedule?.khoi ?? '' },
    { label: 'Đối tượng (lịch)', left: true, get: (r) => r.schedule?.doiTuong ?? '' },
    { label: 'Lần', get: (r) => (r.schedule || r.group).lan },
    {
      label: 'PDF ghép', left: true,
      html: (r, i) => {
        if (!r.schedule) return `${esc(r.group.subject)} · ${esc(r.group.doiTuong)}<br><span class="muted small">${esc(r.group.sourceFiles.join(', '))}</span>`;
        const same = groups.filter((g) => g.time === r.schedule.time);
        const opts = [`<option value="">— chưa có PDF —</option>`].concat(same.map((g) => `<option value="${esc(g.key)}" ${r.group === g ? 'selected' : ''}>${esc(g.subject)} · ${esc(g.doiTuong)} · lần ${esc(g.lan)}</option>`));
        const confirm = r.status === 'review' ? ` <button class="btn small" data-confirm="${esc(scheduleKey(r.schedule))}">Đúng</button>` : '';
        return `<select data-sched="${esc(scheduleKey(r.schedule))}" data-time="${esc(r.schedule.time)}">${opts.join('')}</select>${confirm}`;
      },
    },
    { label: 'Phòng', get: (r) => r.group?.rooms.join(', ') ?? '' },
    { label: 'SL', num: true, get: (r) => r.group?.count ?? '' },
    { label: 'KĐ ĐK', num: true, get: (r) => r.group?.kddk ?? '' },
  ], results, (r) => cls[r.status]);
  $('#match-table').innerHTML = html;

  const byKey = new Map(groups.map((g) => [g.key, g]));
  $$('#match-table select').forEach((sel) => sel.addEventListener('change', () => {
    const sk = sel.dataset.sched;
    // Bỏ ghi nhớ cũ trỏ tới dòng lịch này
    for (const [k, v] of Object.entries(cfg.aliases)) if (v === sk) delete cfg.aliases[k];
    const g = byKey.get(sel.value);
    if (g) cfg.aliases[aliasKey(g)] = sk;
    persist();
    recompute();
  }));
  $$('#match-table button[data-confirm]').forEach((b) => b.addEventListener('click', () => {
    const r = results.find((x) => x.schedule && scheduleKey(x.schedule) === b.dataset.confirm);
    if (r?.group) { cfg.aliases[aliasKey(r.group)] = b.dataset.confirm; persist(); recompute(); }
  }));
}

async function getTemplate() {
  const stored = localStorage.getItem(TEMPLATE_KEY);
  if (stored) {
    const { data } = JSON.parse(stored);
    return Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer;
  }
  const res = await fetch('templates/Mau_Bao_cao.xlsx');
  if (!res.ok) throw new Error('Không tải được file mẫu có sẵn.');
  return res.arrayBuffer();
}

$('#btn-export-report').addEventListener('click', async () => {
  const st = $('#export-status');
  const d = checkDate();
  if (!d) return setStatus(st, 'Hãy chọn ngày thi.', 'err');
  const lines = buildReportLines(lastResults);
  if (!lines.length) return setStatus(st, 'Chưa có dữ liệu để xuất.', 'err');
  if (lastResults.some((r) => r.status === 'review') && !window.confirm('Còn dòng 🟡 chưa xác nhận ghép. Vẫn xuất báo cáo?')) return;
  try {
    setStatus(st, 'Đang tạo file…');
    const buf = await buildReport(await getTemplate(), d, lines, ExcelJS);
    download(buf, `TC_thi_${formatDate(d, '.')}.xlsx`);
    setStatus(st, `✓ Đã xuất ${lines.length} môn thi.`, 'ok');
  } catch (e) {
    setStatus(st, e.message, 'err');
  }
});

$('#btn-export-detail').addEventListener('click', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Thong_ke_chi_tiet');
  ws.addRow(['GIỜ THI', 'TÊN MÔN', 'ĐỐI TƯỢNG', 'TỔ', 'LẦN', 'PHÒNG', 'SỐ MSV', 'SỐ GHI CHÚ']).font = { bold: true };
  lastDetail.forEach((r) => ws.addRow([r.time, r.subject, r.doiTuong, r.to, r.lan, r.room, r.count, r.notes]));
  [10, 40, 30, 10, 6, 10, 10, 12].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  const d = checkDate();
  download(await wb.xlsx.writeBuffer(), `Thong_ke_chi_tiet_${d ? formatDate(d, '.') : ''}.xlsx`);
});

// =====================================================================
// ② THÙ LAO
// =====================================================================
const pay = { wb: null, report: null, result: null, view: 'YHDP' };

$('#pay-file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  const st = $('#pay-status');
  if (!f) return;
  try {
    setStatus(st, 'Đang đọc file…');
    pay.wb = new ExcelJS.Workbook();
    await pay.wb.xlsx.load(await f.arrayBuffer());
    const names = pay.wb.worksheets.map((w) => w.name);
    const sel = $('#pay-sheet');
    sel.innerHTML = names.map((n) => `<option>${esc(n)}</option>`).join('');
    sel.disabled = false;
    sel.value = names.find((n) => parseViDate(n)) || names.find((n) => n !== 'Mau') || names[0];
    loadPaySheet();
  } catch (err) {
    setStatus(st, `Không đọc được file: ${err.message}`, 'err');
  }
});
$('#pay-sheet').addEventListener('change', loadPaySheet);
$('#pay-date').addEventListener('change', () => computePay());

function loadPaySheet() {
  const ws = pay.wb.getWorksheet($('#pay-sheet').value);
  pay.report = readReportSheet(ws);
  $('#pay-date').value = dateToInput(pay.report.date);
  computePay();
}

function computePay() {
  const st = $('#pay-status');
  if (!pay.report) return;
  const d = inputToDate($('#pay-date').value);
  $('#pay-day').textContent = d ? `${dayLabel(d)} → ${cfg.payDays.includes(weekday(d)) ? 'tính tất cả các ca' : `chỉ tính ca từ ${cfg.afterHours}`}` : '';
  const nNames = pay.report.rows.reduce((s, r) => s + r.names.length, 0);
  const msgs = [...pay.report.warnings];
  if (!nNames) msgs.push('Chưa có tên CBCT nào trong cột H.');
  setStatus(st, `Đọc ${pay.report.rows.length} dòng môn thi, ${nNames} lượt CBCT. ${msgs.join(' ')}`, msgs.length ? 'err' : 'ok');
  if (!d) { $('#pay-results').hidden = true; return; }
  pay.result = computePayroll(d, pay.report.rows, cfg);
  $('#pay-results').hidden = false;
  renderPay();
}

function renderPay() {
  const r = pay.result;
  $('#pay-cards').innerHTML = SOURCES.map((s) => `<div class="stat"><div class="label">${SOURCE_LABEL[s]}</div><div class="value">${money(r.bySource[s].total)}đ</div></div>`).join('')
    + `<div class="stat green"><div class="label">Tổng cộng</div><div class="value">${money(r.total)}đ</div></div>`;
  const views = [...SOURCES.map((s) => [s, `${SOURCE_LABEL[s]} (${r.bySource[s].lines.length})`]), ['person', 'Theo cán bộ'], ['detail', `Chi tiết ca (${r.payable.length})`], ['skipped', `Không tính (${r.skipped.length})`]];
  $('#pay-subtabs').innerHTML = views.map(([k, l]) => `<button data-v="${k}" class="${pay.view === k ? 'active' : ''}">${esc(l)}</button>`).join('');
  $$('#pay-subtabs button').forEach((b) => b.addEventListener('click', () => { pay.view = b.dataset.v; renderPay(); }));
  const dutyCols = [
    { label: 'Giờ', key: 'time' }, { label: 'Buổi', key: 'session' }, { label: 'Họ và tên', key: 'name', left: true },
    { label: 'Tên môn', key: 'subject', left: true }, { label: 'Khối', key: 'khoi' }, { label: 'Đối tượng', key: 'doiTuong', left: true },
    { label: 'Nguồn', get: (x) => SOURCE_LABEL[x.source] },
  ];
  let html;
  if (SOURCES.includes(pay.view)) {
    const src = r.bySource[pay.view];
    html = table([
      { label: 'STT', get: (x) => (x.total ? '' : src.lines.indexOf(x) + 1) }, { label: 'Họ và tên', key: 'name', left: true }, { label: 'Buổi', key: 'session' },
      { label: 'Số ca', key: 'count', num: true }, { label: 'Thành tiền', get: (x) => money(x.amount), num: true },
    ], [...src.lines, { name: 'TỔNG CỘNG', session: '', count: src.lines.reduce((s, x) => s + x.count, 0), amount: src.total, total: true }], (x) => (x.total ? 'total' : ''));
  } else if (pay.view === 'person') {
    html = table([
      { label: 'Họ và tên', key: 'name', left: true },
      ...SOURCES.map((s) => ({ label: SOURCE_LABEL[s], get: (x) => money(x[s]), num: true })),
      { label: 'Tổng', get: (x) => money(x.total), num: true },
    ], r.byPerson);
  } else {
    html = table(dutyCols, pay.view === 'detail' ? r.payable : r.skipped);
  }
  $('#pay-table').innerHTML = html;
}

$('#btn-export-pay').addEventListener('click', async () => {
  if (!pay.result) return;
  const d = pay.result.date;
  download(await buildPayrollWorkbook(pay.result, ExcelJS), `Thanh_toan_coi_thi_${d ? formatDate(d, '.') : ''}.xlsx`);
});

// =====================================================================
// ③ CÀI ĐẶT
// =====================================================================
function roomRow(r = { room: '', capacity: '', note: '' }) {
  const tr = document.createElement('tr');
  tr.innerHTML = `<td><input type="text" class="r-room" value="${esc(r.room)}"></td><td><input type="number" class="r-cap" min="0" value="${esc(r.capacity)}"></td><td><input type="text" class="r-note" value="${esc(r.note || '')}"></td><td><button class="btn small danger" title="Xóa">×</button></td>`;
  tr.querySelector('button').addEventListener('click', () => tr.remove());
  return tr;
}

function renderSettings() {
  $('#cfg-sheet-url').value = cfg.sheetUrl;
  $('#cfg-sheet-name').value = cfg.sheetName;
  const tbody = $('#rooms-table tbody');
  tbody.innerHTML = '';
  [...cfg.rooms].sort((a, b) => String(a.room).localeCompare(String(b.room), 'vi', { numeric: true })).forEach((r) => tbody.appendChild(roomRow(r)));
  [1, 2, 3].forEach((i) => { $(`#cfg-rate-${i}`).value = cfg.rates[i - 1] ?? ''; });
  $$('.cfg-payday').forEach((c) => { c.checked = cfg.payDays.includes(+c.value); });
  $('#cfg-after-hours').value = cfg.afterHours;
  $('#cfg-src-yhdp').value = (cfg.sources.YHDP || []).join(', ');
  $('#cfg-src-rhm').value = (cfg.sources.RHM || []).join(', ');
  $('#cfg-abbr').value = Object.entries(cfg.abbreviations || {}).map(([k, v]) => `${k} = ${v}`).join('\n');
  $('#alias-count').textContent = Object.keys(cfg.aliases || {}).length;
  const t = localStorage.getItem(TEMPLATE_KEY);
  $('#template-name').textContent = t ? JSON.parse(t).name : 'Mẫu có sẵn (Báo cáo tổ chức thi)';
}

function readSettingsForm() {
  const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
  const rooms = $$('#rooms-table tbody tr')
    .map((tr) => ({ room: tr.querySelector('.r-room').value.trim(), capacity: Number(tr.querySelector('.r-cap').value), note: tr.querySelector('.r-note').value.trim() }))
    .filter((r) => r.room && Number.isFinite(r.capacity) && r.capacity > 0);
  const abbreviations = {};
  for (const line of $('#cfg-abbr').value.split('\n')) {
    const m = line.match(/^\s*([^=]+?)\s*=\s*(.+?)\s*$/);
    if (m) abbreviations[m[1]] = m[2];
  }
  return {
    ...cfg,
    sheetUrl: $('#cfg-sheet-url').value.trim(),
    sheetName: $('#cfg-sheet-name').value.trim(),
    rooms,
    rates: [1, 2, 3].map((i) => Number($(`#cfg-rate-${i}`).value) || 0),
    payDays: $$('.cfg-payday').filter((c) => c.checked).map((c) => +c.value),
    afterHours: $('#cfg-after-hours').value || '17:00',
    sources: { YHDP: list($('#cfg-src-yhdp').value), RHM: list($('#cfg-src-rhm').value) },
    abbreviations,
  };
}

$('#btn-add-room').addEventListener('click', () => $('#rooms-table tbody').appendChild(roomRow()));
$('#btn-paste-rooms').addEventListener('click', () => { $('#paste-rooms').value = ''; $('#paste-dialog').showModal(); });
$('#paste-dialog').addEventListener('close', () => {
  if ($('#paste-dialog').returnValue !== 'ok') return;
  const tbody = $('#rooms-table tbody');
  for (const line of $('#paste-rooms').value.split('\n')) {
    const m = line.trim().match(/^(.+?)[\s,;\t]+(\d+)\s*$/);
    if (m) tbody.appendChild(roomRow({ room: m[1].trim(), capacity: +m[2] }));
  }
});

$('#btn-test-sheet').addEventListener('click', async () => {
  const st = $('#test-sheet-status');
  setStatus(st, 'Đang thử…');
  try {
    const rows = await fetchSchedule($('#cfg-sheet-url').value.trim(), $('#cfg-sheet-name').value.trim());
    const dates = [...new Set(rows.filter((r) => r.date).map((r) => formatDate(r.date)))];
    setStatus(st, `✓ Đọc được ${rows.length} môn thi, ${dates.length} ngày (${dates[0] || ''} … ${dates[dates.length - 1] || ''}).`, 'ok');
  } catch (e) {
    setStatus(st, e.message, 'err');
  }
});

$('#btn-save-cfg').addEventListener('click', () => {
  cfg = readSettingsForm();
  persist();
  renderSettings();
  renderScheduleSource();
  recompute();
  if (pay.report) computePay();
  setStatus($('#cfg-status'), '✓ Đã lưu cài đặt.', 'ok');
});

$('#btn-export-cfg').addEventListener('click', () => {
  download(JSON.stringify(readSettingsForm(), null, 2), 'cems-cau-hinh.json', 'application/json');
});

$('#cfg-import').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    cfg = parseConfigText(await f.text(), DEFAULTS);
    persist();
    renderSettings();
    renderScheduleSource();
    setStatus($('#cfg-status'), `✓ Đã nhập cấu hình từ ${f.name}.`, 'ok');
  } catch (err) {
    setStatus($('#cfg-status'), err.message, 'err');
  }
});

$('#btn-reset-cfg').addEventListener('click', () => {
  if (!window.confirm('Khôi phục toàn bộ cài đặt về mặc định? Bảng công suất phòng và các cặp ghép đã nhớ sẽ bị xóa.')) return;
  cfg = structuredClone(DEFAULTS);
  persist();
  renderSettings();
  renderScheduleSource();
  setStatus($('#cfg-status'), 'Đã khôi phục mặc định.', 'ok');
});

$('#btn-clear-alias').addEventListener('click', () => {
  cfg.aliases = {};
  persist();
  renderSettings();
  recompute();
});

$('#template-input').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const buf = await f.arrayBuffer();
    const test = new ExcelJS.Workbook();
    await test.xlsx.load(buf);
    let bin = '';
    new Uint8Array(buf).forEach((b) => { bin += String.fromCharCode(b); });
    localStorage.setItem(TEMPLATE_KEY, JSON.stringify({ name: f.name, data: btoa(bin) }));
    renderSettings();
    setStatus($('#cfg-status'), `✓ Đã dùng file mẫu ${f.name}.`, 'ok');
  } catch (err) {
    setStatus($('#cfg-status'), `File mẫu không hợp lệ: ${err.message}`, 'err');
  }
});
$('#btn-reset-template').addEventListener('click', () => { localStorage.removeItem(TEMPLATE_KEY); renderSettings(); });

// ---------------- Khởi động ----------------
await initConfig();
renderScheduleSource();
renderSettings();
$('#check-date').value = dateToInput({ d: new Date().getDate(), m: new Date().getMonth() + 1, y: new Date().getFullYear() });
