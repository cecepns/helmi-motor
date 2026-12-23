import * as XLSX from 'xlsx';

export const exportToExcel = (rows, filename = 'laporan-hmfs.xlsx', sheetName = 'Data') => {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, filename);
};
