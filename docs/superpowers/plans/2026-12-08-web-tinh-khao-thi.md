# Web tĩnh Công cụ Khảo thí HMU — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang web tĩnh (GitHub Pages) đọc PDF danh sách thi + lịch thi Google Sheet, kiểm tra công suất phòng / trùng mã SV, xuất báo cáo Excel theo mẫu, và tính thù lao CBCT tách 3 nguồn.

**Architecture:** HTML/CSS/JS thuần, ES modules, không build. Logic thuần (không đụng DOM) nằm ở `js/*.js` để test bằng `node --test`; `app.js` chỉ lo giao diện. Thư viện để sẵn trong `lib/`.

**Tech Stack:** pdf.js 4.x (`lib/pdf.min.mjs` + worker), ExcelJS 4.4 (`lib/exceljs.min.js`, gắn `window.ExcelJS`), Node 22 `node:test` cho kiểm thử (devDependencies: `pdfjs-dist@4`, `exceljs@4`).

**Spec:** `docs/superpowers/specs/2026-12-08-web-tinh-khao-thi-design.md`

## Global Constraints

- `index.html` ở gốc repo; `style.css`, `app.js` ở gốc.
- Footer đúng chữ: `Phát triển bởi VND - Trung tâm Khảo thí & Đảm bảo chất lượng giáo dục, Trường ĐH Y HN`
- Giao diện tiếng Việt. Không gửi PDF/Excel ra ngoài; chỉ fetch Google Sheet (gviz CSV).
- Không commit dữ liệu SV thật: file mẫu dùng trong test để ở `tests/fixtures/` và được `.gitignore` bỏ qua (trừ `templates/Mau_Bao_cao.xlsx` đã xóa dữ liệu).
- Mức tiền mặc định: 1 ca 200000, 2 ca 400000, ≥3 ca 500000; ngày tính cả ngày: T7, CN; ngoài giờ: bắt đầu ≥ 17:00.
- Nhóm YHDP mặc định: `YHDP, YTCC, QLBV, QLYT, DTH, Dinh dưỡng`; RHM: `RHM`; còn lại: Trường.
- Buổi: Sáng < 12:00, Chiều 12:00–16:59, Tối ≥ 17:00.
- Báo cáo: dòng dữ liệu 19–123; ngày vào W1/W2/W3; không ghi đè cột M, Q, R, S (công thức).
- Cấu hình ở `localStorage` khóa `cems.config.v1`; mặc định từ `config/default.json`.

## Review Focus

1. Tên phòng dạng `402 A`, `402A`, `402-B`, `A402`? → phòng gốc là cụm số đầu tiên (`402`); không có số → giữ nguyên chuỗi. *(test trong Task 3)*
2. Giờ thi viết `08h30`, `8h30`, `08:30`, số thập phân Excel `0.354…`, `Date` → đều chuẩn hóa `08:30`. *(Task 1)*
3. Ô CBCT có dòng trống, số thứ tự `1,`/`1.`/`2. `, tên có hậu tố `A`/`B` (Trần Thị Hà A) → giữ nguyên hậu tố, bỏ số thứ tự, bỏ dòng trống. *(Task 5)*
4. Google Sheet có ô NGÀY THI gộp (trống ở dòng dưới), ngày dạng `01/12/2026` hoặc `T3 01/12` hoặc `Date(2026,11,1)` → điền tiếp và nhận đúng ngày. *(Task 2)*
5. Hai PDF cùng môn, khác đối tượng cùng ca → không gộp nhầm thành một dòng báo cáo. *(Task 3)*

---

### Task 0: Khung repo

**Files:** Create `package.json` (type: module, script `test: node --test tests/`), `.gitignore` (`node_modules/`, `tests/fixtures/`), `lib/` (copy `pdf.min.mjs`, `pdf.worker.min.mjs` từ `pdfjs-dist/legacy/build/`, `exceljs.min.js` từ `exceljs/dist/`), `config/default.json` (giá trị ở Global Constraints + `rooms: []`, `sheetUrl`, `sheetName: "HKI 26-27"`, `abbreviations`, `aliases: {}`), `templates/Mau_Bao_cao.xlsx` (file mẫu chỉ giữ sheet `Mau`).

- [ ] Tạo file, `npm i`, `npm test` chạy được (0 test). Commit.

### Task 1: Tiện ích chuẩn hóa — `js/util.js`

**Produces:** `normalizeText(s): string` (bỏ dấu, đ→d, chữ thường, ký tự không chữ/số → space, gộp space); `normalizeTime(v): string|null` → `"HH:MM"`; `parseViDate(s): {d,m,y}|null` (nhận `dd/mm/yyyy`, `T3 01/12/2026`, `Date(2026,11,1)`, Date object); `roomBase(room): string`; `similarity(a,b): number` 0..1 (Dice trên bigram ký tự của `normalizeText`).

- [ ] Test `tests/util.test.js`: `normalizeTime('08h30')==='08:30'`, `('8h30')`, `('08:30:00')`, `(0.3541666)==='08:30'`; `roomBase('402 A')==='402'`, `('402B')==='402'`, `('Hội trường')==='Hội trường'`; `parseViDate('T3 01/12/2026')` → `{d:1,m:12,y:2026}`; `similarity('Tiếng anh CN nâng cao 2','Tiếng Anh CN NC2') > 0.5`; `normalizeText('Đối tượng')==='doi tuong'`.
- [ ] Chạy, fail → viết → pass. Commit.

### Task 2: Đọc lịch thi Google Sheet — `js/sheet-reader.js`

**Produces:** `sheetCsvUrl(link, sheetName): string` (lấy ID từ `/d/{ID}/`, trả `https://docs.google.com/spreadsheets/d/{ID}/gviz/tq?tqx=out:csv&sheet={encodeURIComponent(name)}`); `parseCsv(text): string[][]`; `parseSchedule(rows): ScheduleRow[]` với `ScheduleRow = {date:{d,m,y}, time:'HH:MM', subject, khoi, doiTuong, lan}` — tìm dòng tiêu đề chứa `TÊN MÔN` (so bằng `normalizeText`), map cột theo tên, điền tiếp NGÀY THI/GIỜ THI trống từ dòng trên, bỏ dòng không có TÊN MÔN; `filterByDate(rows, {d,m,y})`; `fetchSchedule(link, name): Promise<ScheduleRow[]>` (browser fetch, lỗi → `Error` với thông điệp tiếng Việt "Không đọc được Google Sheet: kiểm tra chia sẻ công khai và tên sheet").

- [ ] Test: URL từ link mẫu của chị (`19THb6…FA`, sheet `HKI 26-27`); CSV có dấu phẩy trong ngoặc kép; tiêu đề ở dòng 3; ngày gộp được điền tiếp (Review Focus 4).
- [ ] Fail → viết → pass. Commit.

### Task 3: Đọc PDF + gom nhóm + kiểm tra — `js/pdf-parser.js`, `js/checks.js`

**Produces:**
- `parsePdfPages(pages): ExamFile` với `pages = Array<Array<{str,x,y,w}>>` (đầu vào thuần, test được). `ExamFile = {subject, doiTuong, lan, date, rows: StudentRow[], warnings: string[]}`; `StudentRow = {stt, msv, name, lop, to, room, time, note}`. Thuật toán: gom item thành dòng theo `y` (±2); dòng đầu trang = tiêu đề; header hai mẫu như `app_xuly_pdf.py` (TRẮC NGHIỆM / "MÔN :") + `Ngày thi:`; bỏ số thứ tự đầu tên môn (`/^\d+\s+/`); dòng bảng tiêu đề chứa STT & MSV → lưu tâm ngang từng cột; mỗi item gán vào cột có tâm gần tâm item nhất; trang không có tiêu đề dùng cột trang trước; dòng có MSV/CA THI rỗng bị bỏ.
- `extractPdf(file: File): Promise<ExamFile>` (browser, pdf.js → `parsePdfPages`).
- `groupExams(files: ExamFile[]): ExamGroup[]` — khóa `(time, subject, doiTuong, lan)`; `ExamGroup = {time, subject, doiTuong, lan, rooms: string[] (sắp xếp), count, kddk (note chứa "KĐ"), sourceFiles}`.
- `checks.js`: `checkDuplicates(files): {time, msv, entries:[{subject,room}]}[]`; `checkCapacity(files, rooms: {room, capacity}[]): {time, base, total, capacity|null, parts:{room:count}, status:'over'|'ok'|'unknown'}[]`; `roomSummary` và `detailSummary` (giờ, môn, đối tượng, tổ đã xử lý, lần, phòng, số MSV, số ghi chú) như bản Python.

- [ ] Test với PDF mẫu (`tests/fixtures/sample.pdf`, đọc bằng `pdfjs-dist` trong test): 120 dòng, subject `Tiếng anh CN nâng cao 2 (nghe, đọc)`, doiTuong `Y2 ĐD TT`, lan `1`, date 01/12/2026, rooms `401A,402A,403A`, kddk = số ghi chú "KĐ ĐK" (đếm trong PDF: 4 ở trang cuối + các trang khác — lấy số thực từ pdfplumber làm kỳ vọng).
- [ ] Test thuần: hai `ExamFile` cùng giờ+môn khác đối tượng → 2 nhóm (Review Focus 5); `402A`=45 + `402B`=47, capacity 80 → `over`; MSV trùng giữa 2 file cùng giờ → 1 cảnh báo; khác giờ → 0.
- [ ] Fail → viết → pass. Commit.

### Task 4: Ghép lịch ↔ PDF + xuất báo cáo — `js/matcher.js`, `js/report-export.js`

**Produces:**
- `matchSchedule(schedule: ScheduleRow[], groups: ExamGroup[], {aliases, abbreviations}): MatchResult[]`, `MatchResult = {schedule|null, group|null, score, status:'auto'|'review'|'missing-pdf'|'unmatched-pdf'}`. Bắt buộc cùng `time`; điểm = 0.6·sim(môn) + 0.3·sim(đối tượng) + 0.1·(lần bằng nhau); mở rộng viết tắt trước khi so; `auto` khi điểm ≥ 0.55 và hơn ứng viên thứ hai ≥ 0.15, ngược lại `review`; alias đã lưu (`aliases[normalize(pdfSubject|doiTuong)] = scheduleKey`) thắng tuyệt đối. Ghép theo kiểu tham lam điểm cao trước, mỗi bên dùng một lần.
- `aliasKey(group)`, `scheduleKey(row)` để lưu lựa chọn tay.
- `buildReport(templateBuf: ArrayBuffer, date, lines: ReportLine[], ExcelJS): Promise<ArrayBuffer>`; `ReportLine = {time, subject, khoi, doiTuong, lan, rooms, count, kddk}`. Lấy sheet đầu tiên tên `Mau` (hoặc sheet đầu), đổi tên `dd.mm.yy`, xóa sheet khác; W1/W2/W3; dòng 19+: B (giờ dạng phân số ngày, numFmt `h:mm`), C, D, E, F, I (`rooms.join(', ')`), J, K; >105 dòng → throw "Quá 105 môn thi".

- [ ] Test matcher: lịch `{08:30, "Tiếng Anh chuyên ngành nâng cao 2", Y2, "CN Điều dưỡng CT Tiên tiến", 1}` ghép `auto` với nhóm PDF mẫu; khác giờ → `missing-pdf` + `unmatched-pdf`; alias ép ghép.
- [ ] Test export: dùng `exceljs` đọc lại file kết quả → sheet `01.12.26`, `W1=1,W2=12,W3=2026`, `C19` = môn, `I19='401A, 402A, 403A'`, `M19.formula==='J19-K19-L19'`.
- [ ] Fail → viết → pass. Commit.

### Task 5: Tính thù lao — `js/payroll.js`

**Produces:**
- `readReportSheet(worksheet): {date, rows: DutyRow[]}` — ngày từ W1–W3, fallback tên sheet `dd.mm.yy`; đọc từ dòng 19 tới dòng có C = `TỔNG SỐ`; `DutyRow = {time, subject, khoi, doiTuong, names: string[]}`.
- `splitNames(cell): string[]` (tách `\n`/`,` trừ khi dấu phẩy ngay sau số thứ tự; bỏ `^\d+[.,]?\s*-?\s*`; bỏ rỗng).
- `classifySource(row, groups): 'YHDP'|'RHM'|'Truong'` (so `normalizeText(doiTuong + ' ' + khoi)` chứa từ khóa đã normalize, theo từng từ).
- `session(time): 'Sáng'|'Chiều'|'Tối'`; `isPayable(date, time, cfg): boolean`.
- `computePayroll(date, rows, cfg): {payable: Line[], skipped: DutyRow[], bySource: {YHDP,RHM,Truong: {lines:[{name, session, count, amount}], total}}, total}`; mức theo (tên, buổi, nguồn).
- `buildPayrollWorkbook(result, ExcelJS): Promise<ArrayBuffer>` — sheet `YHDP`, `RHM`, `Truong`, `Chi_tiet_ca`, `Theo_GV`, định dạng `#,##0`, dòng TỔNG CỘNG.

- [ ] Test: `splitNames('1, Trần Văn An\n2. Lê Thị Bình\n')` → 2 tên; `('Trần Thị Hà A\nTrần Thị Hà B')` giữ A/B; thứ 7 sáng cô A: 2 ca Trường + 1 ca `BS YHDP` → 400000 + 200000 = 600000; thứ 3 ca 16:00 → skipped, ca 17:30 → payable buổi Tối; 4 ca Trường cùng buổi → 500000; CN tính; `CH34 / DTH` → YHDP; `Y3RHM / RHM` → RHM.
- [ ] Test đọc file mẫu `báo cáo tháng (tests/fixtures/TC_thi.xlsx)` sheet `28.11.26`: ngày 23/10/2025 (W1–W3) là T5 → chỉ ca ≥17:00 (không có) → payable rỗng; đổi cfg cho phép mọi ngày → có tên `Trần Văn An`.
- [ ] Fail → viết → pass. Commit.

### Task 6: Giao diện — `index.html`, `style.css`, `app.js`, `js/config.js`

**Produces:** `js/config.js`: `loadConfig(): Config` (localStorage gộp với default), `saveConfig(cfg)`, `exportConfig(cfg): Blob`, `importConfig(text): Config` (kiểm tra khóa hợp lệ).

- [ ] `index.html`: header "Hệ thống Công cụ Khảo thí HMU", 4 tab (Kiểm tra DS thi · Thù lao CBCT · Cài đặt · Hướng dẫn) theo phác thảo mục 6 của spec; footer đúng chữ; `<script src="lib/exceljs.min.js">` + `<script type="module" src="app.js">`.
- [ ] `app.js`: luồng tab ①: chọn ngày → tải lịch → kéo thả PDF (thanh tiến trình) → thẻ tóm tắt, khối cảnh báo, bảng ghép (dropdown chọn PDF cho dòng `review`/`missing-pdf`, lưu alias), bảng phòng (tô đỏ `over`, vàng `unknown`), bảng chi tiết, nút xuất báo cáo (template mặc định fetch `templates/Mau_Bao_cao.xlsx` hoặc file người dùng tải ở Cài đặt) và xuất bảng chi tiết. Không có lịch → vẫn xuất từ PDF (khối để trống). Tab ②: chọn file + sheet → 4 thẻ tiền → tab con YHDP/RHM/Trường/Chi tiết/Không tính → xuất Excel. Tab ③: form cấu hình, bảng phòng-công suất sửa được, xuất/nhập/khôi phục. Tab ④: hướng dẫn + chia sẻ Sheet công khai.
- [ ] `style.css`: màu chủ đạo xanh HMU `#0b3d91`, đỏ cảnh báo, vàng cần xem; responsive ≥ 1024px; bảng cuộn ngang.
- [ ] Kiểm tra tay: chạy `npx http-server -p 8080`, mở bằng trình duyệt headless (Playwright) với PDF mẫu → không lỗi console, bảng có 120 SV, xuất được file. Commit.

### Task 7: README + bàn giao

- [ ] `README.md`: dùng thế nào, bật GitHub Pages (Settings → Pages → Branch `main` / root), cập nhật link Sheet mỗi học kỳ, cấu trúc thư mục.
- [ ] `npm test` toàn bộ pass. Chép file vào thư mục repo của chị (không commit/push khi chưa hỏi). Bookmarklet tải PDF hmu.edu.vn để task sau khi có cấu trúc trang.
