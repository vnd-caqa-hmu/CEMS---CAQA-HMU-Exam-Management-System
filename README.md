# CEMS – Hệ thống Công cụ Khảo thí HMU

Trang web tĩnh (chạy hoàn toàn trên trình duyệt, host trên GitHub Pages) giúp Trung tâm Khảo thí & ĐBCLGD, Trường ĐH Y Hà Nội:

1. **Kiểm tra danh sách thi PDF** của một ngày thi: ghép với lịch thi trên Google Sheet, cảnh báo phòng vượt công suất (gộp cửa A/B), sinh viên trùng mã trong cùng ca, môn thiếu PDF; xuất **Báo cáo tổ chức thi** theo file Excel mẫu.
2. **Tính thù lao coi thi** theo buổi, tách 3 nguồn thanh toán: Viện YHDP, Viện RHM, Trường. Chỉ tính thứ 7, Chủ nhật và ca bắt đầu từ 17h.

Mọi file PDF/Excel được xử lý ngay trên máy người dùng, không gửi lên máy chủ nào. Trang chỉ đọc Google Sheet lịch thi.

## Bật GitHub Pages

1. Đẩy code lên GitHub (nhánh `main`).
2. Vào **Settings → Pages**, mục *Build and deployment* chọn **Deploy from a branch**, nhánh `main`, thư mục `/ (root)`, bấm **Save**.
3. Sau 1–2 phút, trang có địa chỉ `https://<tên-tài-khoản>.github.io/<tên-repo>/`.

> GitHub Pages miễn phí cần repo **công khai** (Public) với tài khoản GitHub Free. Repo này không chứa dữ liệu sinh viên.

## Đổi lịch thi mỗi học kỳ

Vào tab **Cài đặt** → dán link Google Sheet và tên sheet mới (ví dụ `HKII 26-27`) → **Thử kết nối** → **Lưu cài đặt**.
Sheet phải chia sẻ *Bất kỳ ai có đường liên kết → Người xem* và có các cột `NGÀY THI | GIỜ THI | TÊN MÔN | KHỐI | ĐỐI TƯỢNG | LẦN`.

Muốn đổi mặc định cho mọi người: sửa `config/default.json` (link, tên sheet, công suất phòng, mức tiền, từ khóa nguồn thanh toán).

## Cấu trúc

```
index.html, style.css, app.js   Giao diện
js/util.js           Chuẩn hóa chữ, giờ, ngày, phòng
js/sheet-reader.js   Đọc lịch thi Google Sheet (CSV)
js/pdf-parser.js     Đọc PDF danh sách thi (pdf.js)
js/checks.js         Trùng mã SV, công suất phòng, bảng thống kê
js/matcher.js        Ghép lịch thi với PDF
js/report-export.js  Ghi báo cáo vào file Excel mẫu (ExcelJS)
js/payroll.js        Tính thù lao
js/config.js         Lưu/nhập/xuất cấu hình
lib/                 pdf.js 4.10, ExcelJS 4.4 (để sẵn, không cần CDN)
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
