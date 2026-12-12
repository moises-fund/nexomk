// Excel and PDF of the balance report, built in the browser from values the database already computed.
import { dateText } from "@/modules/orders/money";
import { groupLabels, type BalanceGroup, type BalanceMove, type BalanceSummary } from "./balance";
import type { ChartImage } from "./balance-charts";
import { moneyValue, percentText, periodText } from "./format";
export type BalanceExport = {
  company: string;
  system: string;
  title: string;
  period: string;
  comparison: string;
  generatedAt: string;
  filters: string[];
  notes: string[];
  headerNote: string;
  footerNote: string;
  logo: string;
  summary: BalanceSummary;
  moves: BalanceMove[];
  charts: ChartImage[];
};
const sections: { group: BalanceGroup; title: string }[] = [
  { group: "receita", title: "Receitas" },
  { group: "despesa", title: "Despesas" },
  { group: "investimento", title: "Investimentos" },
];
const pct = (value: string | null) => (value == null ? "—" : percentText(value));
const signed = (value: string | null) =>
  value == null ? "Indisponível" : `${value.startsWith("-") ? "" : "+"}${percentText(value)}`;
/** Indicator rows shared by both files: label, value, compared value and variation. */
function indicators(data: BalanceSummary) {
  const { totais: t, anterior: a } = data;
  const prior = (value: string) => (a.disponivel ? moneyValue(value) : "Indisponível");
  return [
    ["Total de Receitas", moneyValue(t.receitas), prior(a.receitas), signed(a.var_receitas)],
    ["Total de Despesas", moneyValue(t.despesas), prior(a.despesas), signed(a.var_despesas)],
    ["Resultado Financeiro", moneyValue(t.resultado), prior(a.resultado), signed(a.var_resultado)],
    [
      "Margem Financeira",
      t.margem == null ? "Não aplicável" : percentText(t.margem),
      a.disponivel && a.margem != null ? percentText(a.margem) : "Indisponível",
      a.dif_margem == null ? "Indisponível" : `${a.dif_margem.startsWith("-") ? "" : "+"}${percentText(a.dif_margem).replace("%", " p.p.")}`,
    ],
    ["Investimentos", moneyValue(t.investimentos), prior(a.investimentos), signed(a.var_investimentos)],
    ["Transferências entre contas", moneyValue(t.transferencias), "—", "—"],
  ] as const;
}
const header = (data: BalanceExport) => [
  data.system,
  data.company,
  data.title,
  ...(data.headerNote ? [data.headerNote] : []),
  `Período: ${data.period}`,
  `Comparado com: ${data.comparison}`,
  `Gerado em: ${data.generatedAt}`,
  `Filtros: ${data.filters.length ? data.filters.join(" · ") : "nenhum"}`,
];
const day = (value: string) => {
  const [year = 1970, month = 1, date = 1] = value.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date));
};
export async function buildBalanceXlsx(data: BalanceExport) {
  const { default: ExcelJS } = await import("exceljs/dist/exceljs.min.js");
  const book = new ExcelJS.Workbook();
  book.creator = data.system;
  const s = data.summary;
  const head = (sheet: import("exceljs").Worksheet, labels: string[], widths: number[]) => {
    const row = sheet.addRow(labels);
    row.font = { bold: true };
    row.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
      cell.border = { bottom: { style: "thin" } };
    });
    widths.forEach((width, index) => (sheet.getColumn(index + 1).width = width));
    return row;
  };
  const money = (sheet: import("exceljs").Worksheet, ...columns: number[]) =>
    columns.forEach((column) => (sheet.getColumn(column).numFmt = "#,##0.00"));
  const resumo = book.addWorksheet("Resumo");
  header(data).forEach((line, index) => {
    resumo.addRow([line]).font = { bold: index < 3, size: index === 2 ? 13 : 11 };
  });
  resumo.addRow([]);
  head(resumo, ["Indicador", "Período", "Período comparado", "Variação"], [34, 20, 22, 18]);
  for (const row of indicators(s)) resumo.addRow([...row]);
  resumo.addRow([]);
  resumo.addRow(["Regras de cálculo"]).font = { bold: true };
  for (const note of data.notes) resumo.addRow([note]);
  if (data.footerNote) resumo.addRow([data.footerNote]);
  const cats = book.addWorksheet("Categorias");
  const catHead = head(
    cats,
    ["Grupo", "Categoria", "Subcategoria", "Movimentações", "Valor realizado", "% do grupo"],
    [16, 34, 34, 16, 18, 14],
  );
  money(cats, 5);
  cats.getColumn(6).numFmt = '0.00"%"';
  const names = new Map(s.categorias.map((item) => [`${item.grupo}:${item.raiz}`, item.categoria]));
  for (const item of s.subcategorias)
    cats.addRow([
      groupLabels[item.grupo],
      names.get(`${item.grupo}:${item.raiz}`) ?? "",
      item.subcategoria ?? "(sem subcategoria)",
      item.qtd,
      Number(item.valor),
      item.pct == null ? null : Number(item.pct),
    ]);
  cats.views = [{ state: "frozen", ySplit: 1 }];
  cats.autoFilter = { from: { row: catHead.number, column: 1 }, to: { row: catHead.number, column: 6 } };
  const transfers = book.addWorksheet("Transferências");
  head(transfers, ["Conta de origem", "Conta de destino", "Transferências", "Valor transferido"], [30, 30, 16, 20]);
  money(transfers, 4);
  for (const item of s.transferencias)
    transfers.addRow([item.origem, item.destino, item.qtd, Number(item.valor)]);
  const serie = book.addWorksheet("Evolução");
  head(serie, ["Período", "Receitas", "Despesas", "Investimentos"], [24, 18, 18, 18]);
  money(serie, 2, 3, 4);
  for (const item of s.serie)
    serie.addRow([
      periodText(item.periodo, s.visao),
      Number(item.receitas),
      Number(item.despesas),
      Number(item.investimentos),
    ]);
  const moves = book.addWorksheet("Movimentações");
  const moveHead = head(
    moves,
    ["Data", "Descrição", "Tipo", "Categoria", "Subcategoria", "Conta financeira", "Cliente ou fornecedor", "Documento de origem", "Valor realizado"],
    [13, 48, 22, 28, 28, 26, 30, 30, 18],
  );
  moves.getColumn(1).numFmt = "dd/mm/yyyy";
  money(moves, 9);
  for (const item of data.moves)
    moves.addRow([
      day(item.data),
      item.descricao,
      groupLabels[item.grupo] + (item.estorno ? " (estorno)" : ""),
      item.categoria,
      item.subcategoria,
      item.conta,
      item.parceiro,
      item.documento,
      Number(item.valor),
    ]);
  moves.views = [{ state: "frozen", ySplit: 1 }];
  moves.autoFilter = { from: { row: moveHead.number, column: 1 }, to: { row: moveHead.number, column: 9 } };
  const buffer = await book.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
// The PDF's built-in font has no long dash, arrow or minus sign.
const plain = (text: string) =>
  text.replaceAll("—", "-").replaceAll("−", "-").replaceAll("→", "->").replaceAll("›", ">");
export async function buildBalancePdf(data: BalanceExport) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const s = data.summary;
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
  doc.setFont("helvetica", "bold").setFontSize(9).text(lines[0] ?? "", 40, 34);
  doc.setFont("helvetica", "normal").text(lines[1] ?? "", 40, 46);
  doc.setFont("helvetica", "bold").setFontSize(15).text(lines[2] ?? "", 40, 68);
  doc.setFont("helvetica", "normal").setFontSize(8.5);
  let y = 84;
  for (const line of lines.slice(3)) {
    const wrapped = doc.splitTextToSize(line, width - 80) as string[];
    doc.text(wrapped, 40, y);
    y += wrapped.length * 11;
  }
  const last = () => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
  const room = (needed: number) => {
    if (y + needed > height - 50) {
      doc.addPage();
      y = 48;
    }
  };
  const title = (text: string) => {
    room(40);
    doc.setFont("helvetica", "bold").setFontSize(10.5).setTextColor(20).text(plain(text), 40, y + 12);
    y += 20;
  };
  const table = (headRow: string[], body: string[][], foot?: string[], right: number[] = []) => {
    autoTable(doc, {
      startY: y,
      margin: { left: 40, right: 40, bottom: 44 },
      head: [headRow],
      body: body.map((row) => row.map(plain)),
      ...(foot && { foot: [foot.map(plain)], showFoot: "lastPage" as const }),
      styles: { fontSize: 8, cellPadding: 3.5, overflow: "linebreak" },
      headStyles: { fillColor: [30, 41, 59], textColor: 255 },
      footStyles: { fillColor: [226, 232, 240], textColor: 20, fontStyle: "bold" },
      columnStyles: Object.fromEntries(right.map((index) => [index, { halign: "right" as const }])),
      didParseCell: (cell) => {
        if (cell.section !== "body" && right.includes(cell.column.index)) cell.cell.styles.halign = "right";
      },
    });
    y = last() + 14;
  };
  title("Indicadores principais");
  table(
    ["Indicador", "Período", "Período comparado", "Variação"],
    indicators(s).map((row) => [...row]),
    undefined,
    [1, 2, 3],
  );
  if (data.charts.length) {
    title("Gráficos");
    const w = (width - 80 - 16) / 2;
    for (let index = 0; index < data.charts.length; index += 2) {
      const pair = data.charts.slice(index, index + 2);
      // Charts keep their proportions; square ones (the distribution rings) are limited in height.
      const fit = (chart: ChartImage) => {
        const ch = Math.min(170, (chart.height / chart.width) * w);
        return { cw: (chart.width / chart.height) * ch, ch };
      };
      const h = Math.max(...pair.map((chart) => fit(chart).ch));
      room(h + 22);
      pair.forEach((chart, column) => {
        const x = 40 + column * (w + 16);
        const { cw, ch } = fit(chart);
        doc.setFont("helvetica", "bold").setFontSize(8).text(plain(chart.title), x, y + 8);
        doc.addImage(chart.data, "JPEG", x, y + 12, cw, ch);
      });
      y += h + 24;
    }
  }
  const totals = { receita: s.totais.receitas, despesa: s.totais.despesas, investimento: s.totais.investimentos };
  for (const section of sections) {
    const roots = s.categorias.filter((item) => item.grupo === section.group);
    if (!roots.length) continue;
    title(`${section.title} por categoria e subcategoria`);
    const body: string[][] = [];
    for (const root of roots) {
      body.push([root.categoria, String(root.qtd), moneyValue(root.valor), pct(root.pct)]);
      for (const sub of s.subcategorias.filter(
        (item) => item.grupo === section.group && item.raiz === root.raiz && item.sub !== "-",
      ))
        body.push([`    ${sub.subcategoria ?? ""}`, String(sub.qtd), moneyValue(sub.valor), pct(sub.pct)]);
    }
    const key = section.group as keyof typeof totals;
    table(
      ["Categoria / subcategoria", "Mov.", "Valor realizado", "% do grupo"],
      body,
      [`Total de ${section.title.toLowerCase()}`, "", moneyValue(totals[key]), ""],
      [1, 2, 3],
    );
  }
  if (s.transferencias.length) {
    title("Transferências entre contas próprias");
    table(
      ["Conta de origem", "Conta de destino", "Qtd.", "Valor transferido"],
      s.transferencias.map((item) => [item.origem, item.destino, String(item.qtd), moneyValue(item.valor)]),
      ["Total transferido", "", String(s.totais.qtd_transferencias), moneyValue(s.totais.transferencias)],
      [2, 3],
    );
  }
  title("Resultado do período");
  table(
    ["Descrição", "Valor"],
    [
      ["Total de receitas realizadas", moneyValue(s.totais.receitas)],
      ["(-) Total de despesas realizadas", moneyValue(s.totais.despesas)],
      ["(=) Resultado financeiro, antes dos investimentos", moneyValue(s.totais.resultado)],
      ["Investimentos realizados (análise separada)", moneyValue(s.totais.investimentos)],
    ],
    undefined,
    [1],
  );
  const notes = doc.splitTextToSize(
    data.notes.map((note) => `- ${plain(note)}`).join("\n"),
    width - 80,
  ) as string[];
  room(16 + notes.length * 9.5);
  doc.setFont("helvetica", "bold").setFontSize(8).setTextColor(20).text("Regras de cálculo", 40, y + 8);
  doc.setFont("helvetica", "normal").setFontSize(7.5).text(notes, 40, y + 20);
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(100);
    doc.text(
      plain([data.system, data.title, data.footerNote].filter(Boolean).join(" · ")).slice(0, 150),
      40,
      height - 22,
    );
    doc.text(`Página ${page} de ${pages}`, width - 40, height - 22, { align: "right" });
  }
  return doc.output("blob");
}
export const balancePeriodText = (de: string, ate: string) => `${dateText(de)} a ${dateText(ate)}`;
