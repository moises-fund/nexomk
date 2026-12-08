import { describe, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { findReport } from "@/modules/reports/config";
import { buildPdf, buildXlsx, type ExportData } from "@/modules/reports/export";
const report = findReport("vendas-pedidos")!;
const data: ExportData = {
  company: "SOFTWARES MK",
  title: report.title,
  period: "01/12/2026 a 31/12/2026",
  filters: ["Status: Concluído"],
  notes: report.notes ?? [],
  columns: report.columns,
  rows: [
    {
      id: "a",
      numero: "12",
      data: "2026-12-08",
      parceiro: "Cliente São João",
      status: "concluido",
      itens: "2",
      valor_total: "80.00",
      desconto: "5.00",
      acrescimo: "0.00",
      valor_liquido: "75.00",
    },
  ],
  totals: { valor_total: "80.00", desconto: "5.00", acrescimo: "0.00", valor_liquido: "75.00" },
  total: 1,
  visao: "month",
  generatedAt: "08/12/2026, 10:00",
};
const bytes = (blob: Blob) =>
  new Promise<Uint8Array>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.readAsArrayBuffer(blob);
  });
describe("exportação de relatórios", () => {
  it("o Excel traz cabeçalho, filtros e valores com tipo de número e de data", async () => {
    const file = await bytes(await buildXlsx(data));
    writeFileSync("/tmp/relatorio-teste.xlsx", file);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(file.buffer as ArrayBuffer);
    const sheet = book.worksheets[0]!;
    expect(sheet.getCell("A1").value).toBe("Nexo MK");
    expect(sheet.getCell("A2").value).toBe("SOFTWARES MK");
    expect(sheet.getCell("A3").value).toBe("Relação de pedidos de saída");
    expect(String(sheet.getCell("A4").value)).toContain("01/12/2026 a 31/12/2026");
    expect(String(sheet.getCell("A6").value)).toContain("Status: Concluído");
    const head = 9;
    expect(sheet.getRow(head).getCell(1).value).toBe("Número");
    const row = sheet.getRow(head + 1);
    expect(row.getCell(1).value).toBe(12);
    expect(row.getCell(2).value).toBeInstanceOf(Date);
    expect(row.getCell(4).value).toBe("Concluído");
    expect(row.getCell(9).value).toBe(75);
    expect(row.getCell(9).numFmt).toBe("#,##0.00");
    const totals = sheet.getRow(head + 2);
    expect(totals.getCell(1).value).toBe("Totais");
    expect(totals.getCell(9).value).toBe(75);
  });
  it("o PDF é gerado com conteúdo", async () => {
    const file = await bytes(await buildPdf(data));
    writeFileSync("/tmp/relatorio-teste.pdf", file);
    expect(new TextDecoder().decode(file.slice(0, 5))).toBe("%PDF-");
    expect(file.length).toBeGreaterThan(2000);
  });
});
