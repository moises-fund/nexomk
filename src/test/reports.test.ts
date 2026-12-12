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
import { periodShortcuts, shortcutOf, variationTone } from "@/modules/reports/balance";
import { balanceMovesSchema, balanceSchema } from "@/modules/reports/validation";
describe("balanço financeiro", () => {
  it("entra na lista de relatórios gerenciais, sem grupo ou menu próprio", () => {
    const report = findReport("ger-balanco");
    expect(report?.group).toBe("gerenciais");
    expect(report?.title).toBe("Balanço Financeiro");
    expect(reportsOf("gerenciais").map((r) => r.id)).toContain("ger-balanco");
    expect(reportModule("ger-balanco")).toBe("relatorios-gerenciais");
    expect(Object.keys(reportGroups)).toHaveLength(6);
  });
  it("documenta que o resultado vem antes dos investimentos e que transferências ficam fora", () => {
    const notes = findReport("ger-balanco")?.notes?.join(" ") ?? "";
    expect(notes).toContain("antes da análise separada dos investimentos");
    expect(notes).toContain("não alteram receitas, despesas nem o resultado");
    expect(notes).toContain("valor negativo na data em que foram realizados");
  });
  it("calcula os atalhos de período a partir de hoje", () => {
    const by = Object.fromEntries(periodShortcuts("2026-12-12").map((s) => [s.id, s]));
    expect(by["hoje"]).toMatchObject({ de: "2026-12-12", ate: "2026-12-12" });
    expect(by["semana"]).toMatchObject({ de: "2026-12-07", ate: "2026-12-12" });
    expect(by["mes"]).toMatchObject({ de: "2026-12-01", ate: "2026-12-12" });
    expect(by["mes_anterior"]).toMatchObject({ de: "2026-11-01", ate: "2026-11-30" });
    expect(by["trimestre"]).toMatchObject({ de: "2026-10-01", ate: "2026-12-12" });
    expect(by["semestre"]).toMatchObject({ de: "2026-07-01", ate: "2026-12-12" });
    expect(by["ano"]).toMatchObject({ de: "2026-01-01", ate: "2026-12-12" });
    expect(shortcutOf("2026-12-12", "2026-11-01", "2026-11-30")).toBe("mes_anterior");
    expect(shortcutOf("2026-12-12", "2026-11-02", "2026-11-30")).toBe("personalizado");
  });
  it("lê a variação: mais receita é bom, mais despesa é ruim, sem comparativo fica indisponível", () => {
    expect(variationTone("12.50", true)).toBe("good");
    expect(variationTone("-12.50", true)).toBe("bad");
    expect(variationTone("12.50", false)).toBe("bad");
    expect(variationTone("-12.50", false)).toBe("good");
    expect(variationTone("0.00", true)).toBe("flat");
    expect(variationTone(null, true)).toBe("none");
  });
  it("recusa período, tipo e ordenação inválidos", () => {
    const companyId = "bf71ac88-0ca3-4e17-9a3e-14a32e97fead";
    const filters = { de: "2026-11-01", ate: "2026-11-30" };
    expect(balanceSchema.safeParse({ companyId, filters }).success).toBe(true);
    expect(balanceSchema.safeParse({ companyId, filters: { ...filters, de: "" } }).success).toBe(false);
    expect(balanceSchema.safeParse({ companyId, filters: { ...filters, tipo: "lucro" } }).success).toBe(false);
    expect(balanceMovesSchema.safeParse({ companyId, filters, ordem: "id; drop" }).success).toBe(false);
    expect(balanceMovesSchema.safeParse({ companyId, filters: { ...filters, dr: "-" }, ordem: "valor" }).success).toBe(true);
  });
});
