# CEMS – Hệ thống Công cụ Khảo thí HMU

Trang web tĩnh (chạy hoàn toàn trên trình duyệt, host trên GitHub Pages) giúp Trung tâm Khảo thí & ĐBCLGD, Trường ĐH Y Hà Nội:

1. **Kiểm tra danh sách thi PDF** của một ngày thi: so với **file Tổ chức thi** (Excel theo mẫu báo cáo) do người dùng tải lên, cảnh báo phòng vượt công suất (gộp cửa A/B), sinh viên trùng mã trong cùng ca, môn thiếu PDF; xuất **Báo cáo tổ chức thi** theo file Excel mẫu.
2. **Tính thù lao coi thi** theo buổi, tách 3 nguồn thanh toán: Viện YHDP, Viện RHM, Trường. Chỉ tính thứ 7, Chủ nhật và ca bắt đầu từ 17h.

Mọi file PDF/Excel được xử lý ngay trên máy người dùng, không gửi lên máy chủ nào.

## File Tổ chức thi

Phần mềm chỉ đọc **sheet đầu tiên** của file (tên sheet đặt gì cũng được), dữ liệu từ dòng 19 tới dòng `TỔNG SỐ`, các cột theo mẫu báo cáo:
`B GIỜ THI | C TÊN MÔN | D KHỐI | E ĐỐI TƯỢNG | F LẦN | G SL CBCT | H Họ tên CBCT`. Ngày thi lấy theo tên sheet (`dd.mm.yy`) hoặc ô W1–W3 nếu có, không có thì lấy theo PDF.
Chỉ cần tải file **một lần** ở tab ①: tab ② Thù lao dùng luôn file đó (cột Họ tên CBCT). Người không cần tính thù lao chỉ dùng tab ①.

## Bật GitHub Pages

1. Đẩy code lên GitHub (nhánh `main`).
2. Vào **Settings → Pages**, mục *Build and deployment* chọn **Deploy from a branch**, nhánh `main`, thư mục `/ (root)`, bấm **Save**.
3. Sau 1–2 phút, trang có địa chỉ `https://<tên-tài-khoản>.github.io/<tên-repo>/`.

> GitHub Pages miễn phí cần repo **công khai** (Public) với tài khoản GitHub Free. Repo này không chứa dữ liệu sinh viên.

## Cấu hình chung (chỉ quản trị)

Người dùng không thấy tab cài đặt. Mọi người dùng chung `config/default.json` (công suất phòng, mức tiền, ngày tính tiền, từ khóa nguồn thanh toán, từ viết tắt, cặp ghép tên môn) và `templates/Mau_Bao_cao.xlsx`.

- Mở trang quản trị: thêm `?admin` vào cuối địa chỉ, ví dụ `https://vnd-caqa-hmu.github.io/CEMS-CAQA-HMU/?admin`.
- Sửa **từ viết tắt**, chọn ghép tay ở bảng *Ghép File TC thi ↔ PDF* → **Xuất cấu hình (default.json)** → chép vào `config/` (thay file cũ) → commit + push bằng GitHub Desktop. Sau 1–2 phút mọi người dùng cấu hình mới; bấm **Bỏ bản nháp** trên máy quản trị.
- Đổi file mẫu: **Tải mẫu khác để thử** → kiểm tra → **Tải file mẫu đang dùng** → chép vào `templates/Mau_Bao_cao.xlsx` → commit + push.
- Công suất phòng, mức tiền, nguồn thanh toán: sửa thẳng trong `config/default.json` rồi push.

Chỉ người có quyền push lên repo mới thay đổi được cấu hình cho mọi người. Cặp ghép tay người dùng chọn chỉ lưu trên trình duyệt của họ.

## Cấu trúc

```
index.html, style.css, app.js   Giao diện
js/util.js           Chuẩn hóa chữ, giờ, ngày, phòng
js/pdf-parser.js     Đọc PDF danh sách thi (pdf.js)
js/checks.js         Trùng mã SV, công suất phòng, bảng thống kê
js/matcher.js        Ghép lịch thi với PDF
js/report-export.js  Ghi báo cáo vào file Excel mẫu (ExcelJS)
js/payroll.js        Đọc file Tổ chức thi (mẫu báo cáo, từ dòng 19), tính thù lao
js/config.js         Cấu hình chung + phần lưu riêng trên trình duyệtlib/                 pdf.js 4.10, ExcelJS 4.4 (để sẵn, không cần CDN)
templates/           File Excel mẫu báo cáo
config/default.json  Cấu hình mặc định
tests/               Kiểm thử tự động (Node 20+)
```

## Phát triển

```bash
npm install          # chỉ cần cho kiểm thử
npm test
npx http-server -p 8080   # mở http://localhost:8080
```

Kiểm thử với file thật: đặt `tests/fixtures/sample.pdf` (một PDF danh sách thi) và `tests/fixtures/TC_thi.xlsx` (file báo cáo tháng). Thư mục này không được đưa lên GitHub.

---
Phát triển bởi VND - Trung tâm Khảo thí & Đảm bảo chất lượng giáo dục, Trường ĐH Y HN
