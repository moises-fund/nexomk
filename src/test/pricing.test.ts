import { describe, expect, it } from "vitest";
import { readPriceRows, tierText } from "@/modules/pricing/config";
import { adjustSchema, itemsSchema, linksSchema, tableSchema } from "@/modules/pricing/validation";
import { isIntact, needsReason, quoteMap, repricedLines, type PricedLine } from "@/modules/orders/order-prices";
import type { Quote } from "@/modules/pricing/pricing.functions";
import {
  aboveLimit,
  addItem,
  applyQuotes,
  draftIssue,
  draftPayload,
  draftTotals,
  emptyDraft,
  quoteIssue,
  resetPrice,
  setPrice,
  setReason,
} from "@/modules/sales/cart";
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const quote = (preco: string | null, extra: Partial<Quote> = {}): Quote => ({
  produto_id: id(1),
  quantidade: "2.000",
  situacao: "ok",
  mensagem: "",
  preco,
  origem: "geral",
  ...extra,
});
const line = (extra: Partial<PricedLine> = {}): PricedLine => ({
  produto_id: id(1),
  quantidade: "2",
  preco_unitario: "30,00",
  preco_manual: false,
  preco_justificativa: "",
  recalcular: false,
  salvo: null,
  ...extra,
});
const saved = {
  produto_id: id(1),
  quantidade: "2.000",
  preco_unitario: "30.00",
  preco_origem: "geral" as const,
  preco_tabela: "30.00",
  tabela_preco_nome: "Geral",
  faixa_quantidade: null,
  preco_justificativa: "",
  preco_alterado_por_nome: "",
};
describe("Gestão de preços: cadastro", () => {
  it("refuses tiers that start at the same quantity", () => {
    const tiers = (second: string) =>
      itemsSchema.safeParse({
        companyId: id(9),
        id: id(8),
        itens: [
          {
            produto_id: id(1),
            preco: "30,00",
            faixas: [
              { a_partir: "10", preco: "28" },
              { a_partir: second, preco: "26" },
            ],
          },
        ],
      }).success;
    expect(tiers("50")).toBe(true);
    expect(tiers("10,000")).toBe(false);
  });
  it("describes each tier until the next one", () => {
    const tiers = [{ a_partir: "10.000" }, { a_partir: "50.000" }];
    expect(tierText(tiers, 0)).toBe("de 10 até menos de 50");
    expect(tierText(tiers, 1)).toBe("50 ou mais");
  });
  it("refuses an end before the start and a link without targets", () => {
    const table = { companyId: id(9), id: null, nome: "Atacado", descricao: "", observacoes: "", inicio: "2026-02-01", fim: "2026-01-01", modalidade: "avulsa", vendedores: [], clientes: [] };
    expect(tableSchema.safeParse(table).success).toBe(false);
    expect(tableSchema.safeParse({ ...table, fim: "" }).success).toBe(true);
    expect(linksSchema.safeParse({ companyId: id(9), id: id(8), modalidade: "vendedor", vendedores: [], clientes: [] }).success).toBe(false);
  });
  it("requires a percentage above zero for an adjustment", () => {
    const adjust = (percentual: string) =>
      adjustSchema.safeParse({ companyId: id(9), id: id(8), tipo: "aumento", percentual, passo: "0.01", faixas: true, produtos: null, aplicar: false }).success;
    expect(adjust("10")).toBe(true);
    expect(adjust("0")).toBe(false);
  });
  it("reads a sheet by its header and reports what cannot be imported", () => {
    const { lines, invalid } = readPriceRows([
      ["Descrição", "Código", "Preço de venda", "Quantidade mínima"],
      ["Doce", "60010", "R$ 1.030,50", "5"],
      ["Requeijão", "50040", "abc", ""],
      ["Doce", "60010", "10", ""],
    ]);
    expect(lines).toEqual([{ codigo: "60010", preco: "1030.50", minimo: "5.000" }]);
    expect(invalid).toHaveLength(2);
  });
});
describe("Gestão de preços: pedido", () => {
  it("keeps an untouched saved line and releases it when the quantity changes", () => {
    expect(isIntact(line({ salvo: saved }))).toBe(true);
    expect(isIntact(line({ salvo: saved, quantidade: "3" }))).toBe(false);
    expect(isIntact(line({ salvo: saved, recalcular: true }))).toBe(false);
  });
  it("asks for a reason only when a typed price differs from a table", () => {
    const typed = line({ preco_manual: true, preco_unitario: "25,00" });
    expect(needsReason(typed, quote("30.00"))).toBe(true);
    expect(needsReason(typed, quote("25.00"))).toBe(false);
    expect(needsReason(typed, quote("0.00", { origem: "cadastro" }))).toBe(false);
  });
  it("finds the lines another customer's table would reprice", () => {
    const before = quoteMap([quote("30.00")]);
    expect(repricedLines([line()], before, quoteMap([quote("28.00")]))).toHaveLength(1);
    expect(repricedLines([line()], before, quoteMap([quote("30.00")]))).toHaveLength(0);
  });
});
describe("Gestão de preços: Nexo MK Vendas", () => {
  const cart = () => ({
    ...addItem(emptyDraft(id(7)), { produto_id: id(1), codigo: "P1", descricao: "Doce", unidade: "UN", preco_venda: "30.00" }, "2"),
    cliente: { id: id(2), nome: "Padaria", prazo: "" },
  });
  it("uses the price resolved by the server", () => {
    expect(draftTotals(applyQuotes(cart(), [quote("28.00")])).total).toBe(5600n);
    expect(draftPayload(cart(), "2026-12-24").itens[0]?.preco_manual).toBe(false);
  });
  it("blocks a product without a valid price", () => {
    expect(quoteIssue(cart(), [quote(null, { situacao: "conflito", mensagem: "Conflito" })])).toContain("Conflito");
  });
  it("keeps the typed price of an authorised seller, with a reason, and can go back", () => {
    const typed = setPrice(cart(), id(1), "25,00");
    expect(quoteIssue(typed, [quote("30.00")])).toContain("justificativa");
    const explained = setReason(typed, id(1), "campanha");
    expect(quoteIssue(explained, [quote("30.00")])).toBe("");
    expect(draftPayload(explained, "2026-12-24").itens[0]).toMatchObject({ preco_manual: true, preco_justificativa: "campanha" });
    expect(resetPrice(explained, id(1)).itens[0]?.preco_venda).toBe("30.00");
  });
  it("counts a price below the table against the discount limit", () => {
    const typed = setPrice(cart(), id(1), "25,00");
    const rules = { permitir_desconto: true, limite_desconto: 10 };
    expect(aboveLimit(typed, rules)).toBe(true);
    expect(draftIssue(typed, rules)).toContain("limite de 10%");
    expect(draftIssue(typed, { ...rules, acima_limite: "autorizar" })).toBe("");
  });
});
