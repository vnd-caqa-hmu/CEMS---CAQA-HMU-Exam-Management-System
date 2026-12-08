# Thiết kế: Web tĩnh Công cụ Khảo thí HMU (CEMS)

*Ngày: 08/12/2026 · TT Khảo thí & ĐBCLGD · Trạng thái: đã duyệt 08/12/2026*

## 1. Mục đích

Hiện công cụ kiểm tra danh sách thi và tính thù lao coi thi chạy bằng Python/Streamlit trên một máy. Mục tiêu là chuyển sang **web tĩnh chạy hoàn toàn trên trình duyệt**, host miễn phí trên GitHub Pages, để nhiều cán bộ cùng dùng qua một đường link. Trang **không lưu và không gửi dữ liệu đi đâu**: PDF và Excel được xử lý ngay trên máy người dùng, kết quả tải về dưới dạng Excel.

Mỗi lần làm việc tương ứng **một ngày thi**.

## 2. Mục tiêu / Không làm / Điều tuyệt đối tránh

**Mục tiêu**
- Giữ toàn bộ chức năng bản Python: đọc PDF danh sách thi, thống kê theo phòng/ca, kiểm tra trùng mã SV, xuất Excel theo mẫu, tính thù lao.
- Bổ sung: đọc lịch thi từ Google Sheet và ghép với PDF; kiểm tra công suất phòng (gộp cửa A/B); tính thù lao theo buổi, tách 3 nguồn thanh toán; chỉ tính thứ 7 và ngoài giờ.
- Cấu trúc GitHub Pages chuẩn: `index.html` ở thư mục gốc, `style.css`, `app.js`.
- Footer: **"Phát triển bởi VND - Trung tâm Khảo thí & Đảm bảo chất lượng giáo dục, Trường ĐH Y HN"**.

**Không làm**
- Kiểm tra trùng số máy: PDF đăng trên mạng không có cột số máy (người dùng xác nhận bỏ).
- Lưu dữ liệu thi trên máy chủ, tài khoản đăng nhập.
- Tự động tải PDF từ hmu.edu.vn ngay trong web (bị chặn CORS). Thay bằng bookmarklet, làm sau cùng (mục 9).

**Tuyệt đối tránh**
- Đưa PDF/danh sách sinh viên lên repo GitHub công khai.
- Ghép sai môn mà không báo: mọi ghép không chắc chắn phải được tô màu để người dùng xác nhận.
- Làm hỏng định dạng/công thức của file Excel mẫu.

## 3. Ràng buộc
- Chỉ HTML + CSS + JavaScript thuần, không cần build. Sửa trực tiếp trên GitHub là chạy.
- Chạy tốt trên Chrome/Edge máy văn phòng. Không phụ thuộc máy chủ riêng.
- Google Sheet phải được chia sẻ "Bất kỳ ai có đường liên kết đều xem được" thì web mới đọc được.
- Cấu hình (link Sheet, công suất phòng, nhóm nguồn, mức tiền) lưu trong trình duyệt (localStorage) của từng máy; có nút Xuất/Nhập file cấu hình `.json` để chia sẻ cho đồng nghiệp, và một file cấu hình mặc định trong repo.

## 4. Các hướng đã cân nhắc

| Hướng | Ưu | Nhược |
|---|---|---|
| **1. Web tĩnh 3 file + thư viện JS (pdf.js, ExcelJS)** ✅ *người dùng chọn* | Đơn giản, không build, tự sửa được trên GitHub | Phải viết lại logic Python sang JS |
| 2. Dựng bằng Vite/công cụ build | Code tách module gọn | Mỗi lần sửa phải build, khó tự bảo trì |
| 3. Chạy Python trong trình duyệt (Pyodide) | Giữ code cũ | Tải >20MB mỗi lần mở, chậm |

## 5. Cấu trúc repo

Repo có sẵn trên máy người dùng: `D:\6. Phan mem Github\CEMS - CAQA HMU Exam Management System`. Mọi chỉnh sửa làm trong thư mục này; hỏi trước khi commit/push.

```
index.html            Trang chính (bắt buộc ở gốc)
style.css
app.js                Giao diện, điều phối
js/pdf-parser.js      Đọc PDF danh sách thi
js/sheet-reader.js    Đọc Google Sheet
js/matcher.js         Chuẩn hóa tiếng Việt + ghép môn/đối tượng
js/checks.js          Công suất phòng, trùng mã SV
js/report-export.js   Ghi Excel theo mẫu
js/payroll.js         Tính thù lao
lib/                  pdf.js, ExcelJS (để sẵn trong repo, không phụ thuộc CDN)
templates/Mau_Bao_cao.xlsx   File mẫu (lấy từ sheet "Mau")
config/default.json   Cấu hình mặc định: công suất phòng, nhóm nguồn, mức tiền
tests/                Kiểm thử các hàm xử lý (chạy bằng Node)
```
*(Tách thêm thư mục `js/` cho dễ bảo trì; vẫn đúng yêu cầu index.html/style.css/app.js ở gốc.)*

## 6. Giao diện

Thanh trên: logo/ tên "Hệ thống Công cụ Khảo thí HMU". 4 tab: **① Kiểm tra DS thi · ② Thù lao CBCT · ③ Cài đặt · ④ Hướng dẫn**. Footer cố định theo mục 2.

### Tab ① Kiểm tra danh sách thi
```
┌ Bước 1: Lịch thi ───────────────────────────────────────────┐
│ Ngày thi [01/12/2026 📅]  Nguồn: HKI 26-27 (đổi ở Cài đặt)   │
│ [Tải lịch từ Google Sheet]  ✓ Đã tải 16 môn thi trong ngày   │
└─────────────────────────────────────────────────────────────┘
┌ Bước 2: Danh sách thi PDF ──────────────────────────────────┐
│   Kéo thả nhiều file PDF vào đây  (hoặc bấm để chọn)         │
│   ████████░░ Đang đọc 8/10 file…                             │
└─────────────────────────────────────────────────────────────┘
[ ⚠ 3 cảnh báo ]  [ ✓ 14/16 môn có PDF ]  [ 1.245 thí sinh ]

▼ Cảnh báo (đỏ)
  • Phòng 402 – ca 08h30: 92 SV > công suất 80 (402A: 45, 402B: 47)
  • Trùng mã SV 0000000001 – ca 08h30: TA CN NC2 (401A) | Vi sinh (303A)
  • Lịch có "Hóa sinh 3 – Y3" nhưng chưa có PDF

▼ Bảng ghép Lịch thi ↔ PDF
| Giờ  | Tên môn (Sheet) | Khối | Đối tượng | Lần | PDF ghép          | Phòng        | SL | KĐ ĐK |
| 8h30 | Tiếng Anh CN NC2| Y2   | ĐD TT     | 1   | ✓ 01 Upload_…pdf  | 401A,402A,403A| 120| 4 |
| 9h15 | Hóa sinh 1      | Y2   | XNYH      | 1   | 🟡 [chọn PDF ▾]   |              |    |   |

▼ Thống kê phòng theo ca (như bản cũ, thêm cột Công suất, tô đỏ dòng vượt)
▼ Thống kê chi tiết Môn – Phòng – Tổ (như bản cũ)

[💾 Xuất báo cáo Excel theo mẫu]   [Xuất bảng thống kê chi tiết]
```

### Tab ② Thù lao CBCT
```
Tải file báo cáo ngày (đã điền Họ tên CBCT) [Chọn file .xlsx]   Sheet: [01.12.26 ▾]
Ngày: Thứ 7, 06/12/2026  → tính tất cả các ca
┌ Viện YHDP ─┐ ┌ Viện RHM ─┐ ┌ Trường ───────┐ ┌ Tổng ───────┐
│ 1.200.000đ │ │ 200.000đ  │ │ 5.400.000đ    │ │ 6.800.000đ  │
└────────────┘ └───────────┘ └───────────────┘ └─────────────┘
[Tab con: YHDP | RHM | Trường | Chi tiết theo ca | Không tính (trong giờ)]
| Họ tên         | Buổi  | Số ca | Thành tiền |
| Nguyễn Văn A   | Sáng  | 2     | 400.000    |
[📥 Xuất Excel thanh toán]
```

### Tab ③ Cài đặt
- Google Sheet: ô dán link, ô tên sheet (mặc định "HKI 26-27"), nút "Thử kết nối".
- Bảng công suất phòng: Phòng (402) | Công suất | Ghi chú; thêm/sửa/xóa.
- Nhóm nguồn thanh toán: danh sách từ khóa cho Viện YHDP, Viện RHM; còn lại là Trường.
- Mức thù lao: 1 ca / 2 ca / từ 3 ca; ngày được tính (mặc định T7, CN), giờ bắt đầu ngoài giờ (mặc định 17:00).
- File mẫu Excel: dùng mẫu có sẵn hoặc tải mẫu khác lên.
- Bảng "tên đã ghép": các cặp Sheet↔PDF người dùng đã xác nhận, để lần sau tự ghép.
- Nút Xuất / Nhập cấu hình (.json), Khôi phục mặc định.

### Tab ④ Hướng dẫn
Các bước dùng, cách chia sẻ Google Sheet công khai, cách cài bookmarklet tải PDF.

## 7. Phần 1: Kiểm tra danh sách thi — chi tiết

### 7.1 Đọc Google Sheet
- URL đọc: `https://docs.google.com/spreadsheets/d/{ID}/gviz/tq?tqx=out:csv&sheet={tên sheet}` (lấy ID từ link chị dán).
- Tìm dòng tiêu đề chứa `TÊN MÔN`; lấy các cột **NGÀY THI | GIỜ THI | TÊN MÔN | KHỐI | ĐỐI TƯỢNG | LẦN** theo tên cột (không phụ thuộc vị trí).
- Lọc theo ngày đã chọn. Ô ngày bị gộp (để trống ở dòng dưới) được điền tiếp từ dòng trên.
- Lỗi kết nối → thông báo rõ ("Sheet chưa chia sẻ công khai / sai tên sheet") và web vẫn chạy chỉ với PDF.

### 7.2 Đọc PDF
Viết lại `extract_data_from_pdf` bằng pdf.js:
- Phần đầu trang: 2 mẫu như bản cũ — "DANH SÁCH THÍ SINH DỰ THI TRẮC NGHIỆM …" (Đối tượng / Lần thi) và "DANH SÁCH THÍ SINH DỰ THI MÔN : … ĐỐI TƯỢNG: … - LẦN n". Lấy thêm **Ngày thi** (`T3 01/12/2026`).
- Tên môn bỏ số thứ tự đầu dòng ("01 Tiếng anh…" → "Tiếng anh…").
- Bảng: nhận dòng tiêu đề (STT, MSV, HỌ VÀ TÊN, LỚP, TỔ, PHÒNG, CA THI, GHI CHÚ), xác định cột theo vị trí ngang của từng tiêu đề, gán chữ của mỗi dòng vào cột gần nhất. Trang tiếp theo không có tiêu đề thì dùng lại cột trang trước.
- Xử lý cột Tổ như bản cũ (số thuần → "-", chữ như "CH 33" giữ nguyên).
- Cảnh báo nếu ngày trong PDF khác ngày đang kiểm tra.

### 7.3 Ghép Sheet ↔ PDF
- Chuẩn hóa: bỏ dấu, chữ thường, bỏ ký tự đặc biệt, gộp khoảng trắng; từ điển viết tắt sửa được (TA→tiếng anh, CN→cử nhân/chuyên ngành, ĐD→điều dưỡng, NC→nâng cao, XNYH→xét nghiệm y học…).
- Điểm ghép = giống tên môn (so cụm 2 ký tự) + giống đối tượng + cùng giờ thi + cùng lần. Giờ khác nhau thì không ghép tự động.
- Điểm cao và vượt rõ ứng viên thứ hai → ✓ tự ghép. Còn lại → 🟡 cho chọn tay từ danh sách PDF chưa ghép.
- Lựa chọn tay được ghi nhớ (bảng "tên đã ghép") để lần sau tự ghép.

### 7.4 Kiểm tra
- **Trùng mã SV**: cùng ca (giờ thi), cùng MSV xuất hiện ≥2 lần → liệt kê MSV, môn, phòng. (Như bản cũ, thêm phòng.)
- **Công suất phòng**: mã phòng gốc = phần số đầu (`402A`, `402 A`, `402B` → `402`). Tổng SV theo (ca, phòng gốc) so với công suất trong Cài đặt. Vượt → đỏ; phòng chưa khai công suất → vàng "chưa có công suất".
- **Thiếu/thừa**: môn trong lịch chưa có PDF; PDF không ghép được với lịch.

### 7.5 Xuất báo cáo theo mẫu
Dùng ExcelJS mở file mẫu, ghi vào sheet đổi tên theo ngày `dd.mm.yy`:
- W1/W2/W3 = ngày/tháng/năm (các công thức D6, L129… tự cập nhật).
- Từ dòng 19, mỗi môn thi một dòng, sắp theo giờ: B giờ thi, C tên môn, D khối, E đối tượng, F lần (lấy từ Sheet; không có Sheet thì lấy từ PDF), I phòng (gộp, sắp xếp, cách nhau ", "), J số TS theo DS, K số TS KĐ ĐK.
- Không ghi đè cột có công thức (M, Q, R, S) và các cột G, H, L, N–P, V để chị điền tay.
- Tối đa 105 dòng (19–123), quá thì báo.
- Tên file: `TC_thi_dd.mm.yyyy.xlsx`.

## 8. Phần 2: Tính thù lao — chi tiết

- **Đầu vào**: file báo cáo ngày (đã điền cột H Họ tên CBCT). Chọn sheet nếu file có nhiều sheet. Ngày lấy từ W1–W3, không có thì từ tên sheet.
- Đọc từ dòng 19 tới dòng "TỔNG SỐ": giờ thi (B), môn (C), khối (D), đối tượng (E), danh sách CBCT (H). Tách tên theo xuống dòng/dấu phẩy, bỏ số thứ tự "1." "2," như bản cũ.
- **Được tính**: ngày thuộc danh sách ngày được tính (mặc định T7, CN) → mọi ca; ngày khác → chỉ ca bắt đầu ≥ 17:00. Ca không được tính vẫn hiện ở tab "Không tính" để đối chiếu.
- **Buổi**: Sáng (< 12:00), Chiều (12:00–16:59), Tối (≥ 17:00).
- **Nguồn**: dựa trên Đối tượng + Khối, khớp từ khóa (không phân biệt hoa thường/dấu):
  - Viện YHDP: YHDP, YTCC, QLBV, QLYT, DTH, Dinh dưỡng *(sửa được ở Cài đặt)*
  - Viện RHM: RHM
  - Còn lại: Trường
- **Tiền**: với mỗi (CBCT, buổi, nguồn): 1 ca 200.000 · 2 ca 400.000 · ≥3 ca 500.000. Cộng các nhóm. Ví dụ: sáng thứ 7, 2 ca Trường + 1 ca YHDP = 400k + 200k = 600k.
- **Xuất Excel**: sheet Tổng hợp YHDP / RHM / Trường (Họ tên, Buổi, Số ca, Thành tiền, dòng Tổng), sheet Chi tiết theo ca, sheet Theo dõi theo GV.

## 9. Tải nhanh danh sách thi từ hmu.edu.vn (làm sau cùng)
Bookmarklet: chị kéo nút lên thanh dấu trang. Khi đang ở trang danh sách thi của trường, bấm nút → hiện danh sách link PDF (lọc theo ngày trong tên file, ví dụ `2026.12.01`) → tải tất cả. Cần xem cấu trúc trang trường trước khi viết; nếu không làm được sẽ báo lại.

## 10. Bảo mật & riêng tư
- Không có máy chủ, không gửi PDF/Excel đi đâu. Chỉ gọi ra ngoài để đọc Google Sheet.
- Repo không chứa dữ liệu sinh viên; file test dùng dữ liệu giả hoặc để ngoài repo.

## 11. Kiểm thử
- Hàm xử lý (đọc PDF, ghép, kiểm tra, tính tiền) có test tự động chạy bằng Node với PDF/Excel mẫu.
- Kiểm tra tay trên Chrome/Edge với PDF ngày 01/12/2026 và file báo cáo tháng mẫu.

## 12. Các quyết định do Claude đề xuất (chị kiểm tra giúp)
1. Buổi Tối (từ 17h) tính là buổi riêng, không gộp với buổi chiều *(người dùng xác nhận 08/12/2026)*.
2. Chủ nhật được tính như thứ 7 *(người dùng xác nhận)*.
3. Ca "ngoài giờ" = giờ **bắt đầu** từ 17:00.
4. Từ khóa nhóm YHDP: YHDP, YTCC, QLBV, QLYT, DTH, Dinh dưỡng *(người dùng xác nhận QLYT, DTH thuộc Viện YHDP)*.
5. Cột K (KĐ ĐK) đếm Ghi chú có chữ "KĐ"; cột L (MT/HT/BL) để trống cho nhập tay.
6. Ghi báo cáo từ file mẫu có sẵn trong web; mỗi lần xuất một file một ngày (không ghép vào file tháng).
7. Cấu hình lưu theo từng máy, chia sẻ bằng file .json.

## 13. Để người lập trình tự quyết
Màu sắc và bố cục chi tiết theo phong cách HMU (xanh dương đậm), ngưỡng điểm ghép, cách hiển thị bảng, thông báo lỗi.
