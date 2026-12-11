// Excel and PDF files are generated in the browser from rows the database already filtered and totalled.
import type { Column, Visao } from "./config";
import { cellText, numeric, type Row } from "./format";
export type ExportData = {
  company: string;
  title: string;
  period: string;
  filters: string[];
  notes: string[];
  columns: Column[];
  rows: Row[];
  totals: Row;
  total: number;
  visao: Visao;
  generatedAt: string;
  /** Company presentation settings; all optional so a plain export still works. */
  system?: string;
  headerNote?: string;
  footerNote?: string;
  /** Logo as a data URL (PNG or JPEG), for the PDF header. */
  logo?: string;
};
const systemName = (data: ExportData) => data.system || "Nexo MK";
const header = (data: ExportData) => [
  systemName(data),
  data.company,
  data.title,
  ...(data.headerNote ? [data.headerNote] : []),
  `Período: ${data.period}`,
  `Gerado em: ${data.generatedAt}`,
  `Filtros: ${data.filters.length ? data.filters.join(" · ") : "nenhum"}`,
  `Registros: ${data.total}`,
];
const hasTotals = (data: ExportData) => data.columns.some((c) => data.totals[c.key] != null);
/** Typed spreadsheet value: numbers and dates stay numbers and dates for later analysis. */
function sheetValue(column: Column, value: string | null | undefined) {
  if (value == null || value === "") return null;
  if (numeric(column)) return Number(value);
  if (column.type === "date" || column.type === "period") {
    const [year = 1970, month = 1, day = 1] = value.slice(0, 10).split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day));
  }
  if (column.type === "enum") return column.labels?.[value] ?? value;
  return value;
}
const formats: Partial<Record<NonNullable<Column["type"]>, string>> = {
  money: "#,##0.00",
  qty: "#,##0.###",
  percent: '0.00"%"',
  int: "0",
  date: "dd/mm/yyyy",
  period: "dd/mm/yyyy",
};
export async function buildXlsx(data: ExportData) {
  const { default: ExcelJS } = await import("exceljs/dist/exceljs.min.js");
  const book = new ExcelJS.Workbook();
  book.creator = systemName(data);
  const sheet = book.addWorksheet("Relatório");
  header(data).forEach((line, index) => {
    const row = sheet.addRow([line]);
    row.font = { bold: index < 3, size: index === 2 ? 13 : 11 };
  });
  sheet.addRow([]);
  const head = sheet.addRow(
    data.columns.map((c) => (c.type === "period" ? `${c.label} (início)` : c.label)),
  );
  head.font = { bold: true };
  head.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
    cell.border = { bottom: { style: "thin" } };
  });
  sheet.views = [{ state: "frozen", ySplit: head.number }];
  sheet.autoFilter = {
    from: { row: head.number, column: 1 },
    to: { row: head.number, column: data.columns.length },
  };
  const style = (row: import("exceljs").Row) =>
    data.columns.forEach((column, index) => {
      const format = column.type ? formats[column.type] : undefined;
      if (format) row.getCell(index + 1).numFmt = format;
    });
  for (const item of data.rows)
    style(sheet.addRow(data.columns.map((column) => sheetValue(column, item[column.key]))));
  if (hasTotals(data)) {
    const row = sheet.addRow(
      data.columns.map((column, index) =>
        data.totals[column.key] != null
          ? sheetValue(column, data.totals[column.key])
          : index === 0
            ? "Totais"
            : null,
      ),
    );
    row.font = { bold: true };
    row.eachCell((cell) => {
      cell.border = { top: { style: "thin" } };
    });
    style(row);
  }
  if (data.notes.length) {
    sheet.addRow([]);
    sheet.addRow(["Regras de cálculo"]).font = { bold: true };
    for (const note of data.notes) sheet.addRow([note]);
  }
  data.columns.forEach((column, index) => {
    sheet.getColumn(index + 1).width =
      column.type === "money" || column.type === "date" || column.type === "period"
        ? 16
        : numeric(column)
          ? 13
          : Math.min(42, Math.max(14, column.label.length + 4));
  });
  if (data.footerNote) {
    sheet.addRow([]);
    sheet.addRow([data.footerNote]);
  }
  const buffer = await book.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
// The PDF's built-in font has no long dash.
const plain = (text: string) => text.replaceAll("—", "-").replaceAll("−", "-");
export async function buildPdf(data: ExportData) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({
    orientation: data.columns.length > 6 ? "landscape" : "portrait",
    unit: "pt",
    format: "a4",
  });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const lines = header(data).map(plain);
  if (data.logo) {
    try {
      const props = doc.getImageProperties(data.logo);
      const h = 40;
      const w = Math.min(160, (props.width / props.height) * h);
      doc.addImage(data.logo, props.fileType, width - 40 - w, 22, w, h);
    } catch {
      /* an unreadable logo never blocks the report */
    }
  }
  doc
    .setFont("helvetica", "bold")
    .setFontSize(9)
    .text(lines[0] ?? "", 40, 34);
  doc.setFont("helvetica", "normal").text(lines[1] ?? "", 40, 46);
  doc
    .setFont("helvetica", "bold")
    .setFontSize(14)
    .text(lines[2] ?? "", 40, 66);
  doc.setFont("helvetica", "normal").setFontSize(8.5);
  let y = 82;
  for (const line of lines.slice(3)) {
    const wrapped = doc.splitTextToSize(line, width - 80) as string[];
    doc.text(wrapped, 40, y);
    y += wrapped.length * 11;
  }
  autoTable(doc, {
    startY: y + 4,
    margin: { left: 40, right: 40, bottom: 44 },
    head: [data.columns.map((c) => c.label)],
    body: data.rows.map((item) =>
      data.columns.map((column) => plain(cellText(column, item[column.key], data.visao))),
    ),
    ...(hasTotals(data) && {
      foot: [
        data.columns.map((column, index) =>
          data.totals[column.key] != null
            ? plain(cellText(column, data.totals[column.key], data.visao))
            : index === 0
              ? "Totais"
              : "",
        ),
      ],
    }),
    showFoot: "lastPage",
    styles: { fontSize: 7.5, cellPadding: 3, overflow: "linebreak" },
    headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    footStyles: { fillColor: [226, 232, 240], textColor: 20, fontStyle: "bold" },
    columnStyles: Object.fromEntries(
      data.columns.map((column, index) => [
        index,
        { halign: numeric(column) ? ("right" as const) : ("left" as const) },
      ]),
    ),
  });
  if (data.notes.length) {
    const table = doc as unknown as { lastAutoTable?: { finalY: number } };
    let top = (table.lastAutoTable?.finalY ?? y) + 18;
    const text = doc.splitTextToSize(
      data.notes.map((note) => `- ${plain(note)}`).join("\n"),
      width - 80,
    ) as string[];
    if (top + 12 + text.length * 9.5 > height - 44) {
      doc.addPage();
      top = 48;
    }
    doc.setFont("helvetica", "bold").setFontSize(8).text("Regras de cálculo", 40, top);
    doc
      .setFont("helvetica", "normal")
      .setFontSize(7.5)
      .text(text, 40, top + 12);
  }
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(100);
    doc.text(
      plain([systemName(data), data.title, data.footerNote].filter(Boolean).join(" · ")).slice(0, 150),
      40,
      height - 22,
    );
    doc.text(`Página ${page} de ${pages}`, width - 40, height - 22, { align: "right" });
  }
  return doc.output("blob");
}
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
/** Must be called directly from a click: phones get the share sheet ("Salvar em Arquivos"). */
export async function deliverFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (error) {
      if ((error as DOMException).name === "AbortError") return;
    }
  }
  downloadBlob(blob, filename);
}
