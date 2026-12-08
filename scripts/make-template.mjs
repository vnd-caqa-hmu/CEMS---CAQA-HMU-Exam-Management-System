// Tạo templates/Mau_Bao_cao.xlsx từ file báo cáo tháng: giữ sheet "Mau", xóa tên cán bộ.
// Dùng: node scripts/make-template.mjs <file-bao-cao.xlsx> templates/Mau_Bao_cao.xlsx
import ExcelJS from 'exceljs';

const [src, dst] = process.argv.slice(2);
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(src);
for (const ws of wb.worksheets.slice()) if (ws.name !== 'Mau') wb.removeWorksheet(ws.id);
const ws = wb.getWorksheet('Mau');
for (const a of ['D12', 'D13', 'D14', 'D15', 'D16', 'C135', 'N135']) ws.getCell(a).value = null;
for (let r = 19; r <= 123; r++) ws.getCell(`U${r}`).value = null;
await wb.xlsx.writeFile(dst);
