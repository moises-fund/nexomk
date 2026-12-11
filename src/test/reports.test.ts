import { describe, expect, it } from "vitest";
import { findReport, reportGroups, reportModule, reports, reportsOf } from "@/modules/reports/config";
import { autoVisao, cellText, periodText } from "@/modules/reports/format";
import { reportSearchSchema, runSchema } from "@/modules/reports/validation";
import { can } from "@/modules/foundation/navigation";
describe("catálogo de relatórios", () => {
  it("não repete relatórios e cada grupo tem os seus", () => {
    expect(new Set(reports.map((r) => r.id)).size).toBe(reports.length);
    for (const group of Object.keys(reportGroups))
      expect(reportsOf(group as keyof typeof reportGroups).length).toBeGreaterThan(0);
  });
  it("cada relatório lê uma fonte do grupo a que pertence", () => {
    const prefixes: Record<string, string[]> = {
      vendas: ["vendas-"],
      compras: ["compras-"],
      estoque: ["estoque-"],
      financeiro: ["pagar-", "receber-"],
      "fluxo-caixa": ["fluxo-"],
      gerenciais: ["ger-"],
    };
    for (const report of reports) {
      expect(prefixes[report.group]?.some((p) => report.source.startsWith(p))).toBe(true);
      expect(reportModule(report.source)).toBe(reportGroups[report.group].module);
    }
    expect(reportModule("modulo-desconhecido")).toBeNull();
  });
  it("relatórios de margem deixam claro que não é margem líquida", () => {
    for (const id of ["ger-margem-periodo", "ger-margem-produto", "ger-margem-categoria"])
      expect(findReport(id)?.notes?.join(" ")).toContain("não é margem líquida");
  });
  it("fluxo de caixa separa realizado de previsto", () => {
    const flow = findReport("fluxo-mensal");
    expect(flow?.columns.map((c) => c.label)).toEqual(
      expect.arrayContaining(["Entradas realizadas", "A receber (previsto)"]),
    );
    expect(flow?.notes?.join(" ")).toContain("nunca são somados");
  });
  it("valorização do estoque não usa preço de venda", () => {
    const report = findReport("estoque-valorizacao");
    expect(report?.columns.some((c) => c.key === "custo_medio")).toBe(true);
    expect(report?.notes?.join(" ")).toContain("nunca pelo preço de venda");
  });
});
describe("formatação dos relatórios", () => {
  it("formata dinheiro, quantidade, percentual e período sem usar ponto flutuante", () => {
    expect(cellText({ key: "v", label: "", type: "money" }, "-1234.50", "month")).toBe(
      "R$ -1.234,50",
    );
    expect(cellText({ key: "v", label: "", type: "qty" }, "4.000", "month")).toBe("4");
    expect(cellText({ key: "v", label: "", type: "percent" }, "57.33", "month")).toBe("57,33%");
    expect(periodText("2026-12-01", "month")).toBe("12/2026");
    expect(periodText("2026-12-07", "week")).toBe("07/12 a 13/12/2026");
  });
  it("escolhe a visão pelo tamanho do período", () => {
    expect(autoVisao("2026-12-01", "2026-12-31")).toBe("day");
    expect(autoVisao("2026-10-01", "2026-12-31")).toBe("week");
    expect(autoVisao("2026-01-01", "2026-12-31")).toBe("month");
  });
});
describe("entrada dos relatórios", () => {
  it("recusa filtros e ordenações fora do formato", () => {
    expect(reportSearchSchema.safeParse({ ordem: "valor; drop" }).success).toBe(false);
    expect(reportSearchSchema.safeParse({ cliente: "abc" }).success).toBe(false);
    // 0 = page size from the company settings.
    expect(reportSearchSchema.parse({}).tamanho).toBe(0);
    expect(
      runSchema.safeParse({ companyId: "x", report: "vendas-periodo", filters: {} }).success,
    ).toBe(false);
  });
});
describe("acesso ao painel de relatórios", () => {
  it("abre com qualquer grupo de relatório e não abre sem nenhum", () => {
    expect(can([{ modulo: "relatorios-estoque", acao: "visualizar" }], "relatorios")).toBe(true);
    expect(can([{ modulo: "pedidos-saida", acao: "visualizar" }], "relatorios")).toBe(false);
    expect(can([{ modulo: "relatorios-estoque", acao: "visualizar" }], "relatorios-vendas")).toBe(
      false,
    );
  });
});
