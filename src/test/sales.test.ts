import { describe, expect, it } from "vitest";
import {
  addItem,
  discountPercent,
  draftInstallments,
  draftIssue,
  draftPayload,
  draftTotals,
  emptyDraft,
  parseDraft,
  removeItem,
  setQuantity,
  stepQuantity,
  type Draft,
} from "@/modules/sales/cart";
import { sellerStatus } from "@/modules/sales/config";
import { ordersInput, submitSchema } from "@/modules/sales/validation";
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const product = { produto_id: id(1), codigo: "P1", descricao: "Doce", unidade: "UN", preco_venda: "10.50" };
const rules = { permitir_desconto: true, limite_desconto: 10 as number | null };
const base = (): Draft => ({
  ...addItem(emptyDraft(id(9)), product, "2"),
  cliente: { id: id(2), nome: "Padaria", prazo: "30/60" },
});
describe("Nexo MK Vendas: carrinho", () => {
  it("adds a product, sums a repeated add and removes it", () => {
    let draft = addItem(emptyDraft(id(9)), product);
    draft = addItem(draft, product);
    expect(draft.itens).toHaveLength(1);
    expect(draft.itens[0]?.quantidade).toBe("2");
    expect(removeItem(draft, id(1)).itens).toHaveLength(0);
  });
  it("updates the total when the quantity changes, using the registry price", () => {
    const draft = setQuantity(base(), id(1), "3");
    expect(draftTotals(draft).total).toBe(3150n);
    expect(draftPayload(draft, "2026-12-23").itens[0]?.preco_unitario).toBe("10.50");
  });
  it("steps quantities by one unit and never below zero", () => {
    expect(stepQuantity("1,5", 1)).toBe("2,5");
    expect(stepQuantity("1", -1)).toBe("0");
    expect(stepQuantity("0", -1)).toBe("0");
  });
});
describe("Nexo MK Vendas: regras antes do envio", () => {
  it("requires a customer, a product and a positive quantity", () => {
    expect(draftIssue(emptyDraft(id(9)), rules)).toBe("Selecione o cliente.");
    expect(draftIssue({ ...base(), itens: [] }, rules)).toBe("Adicione ao menos um produto.");
    expect(draftIssue(setQuantity(base(), id(1), "0"), rules)).toContain("quantidade");
  });
  it("accepts a discount inside the profile limit and blocks one above it", () => {
    // R$ 21,00 of products with a 10% limit: R$ 2,10 is the most allowed.
    expect(draftIssue({ ...base(), desconto: "2,10" }, rules)).toBe("");
    expect(draftIssue({ ...base(), desconto: "2,11" }, rules)).toContain("limite de 10%");
    expect(discountPercent(2100n, 500n)).toBe("23,81");
  });
  it("blocks any discount when the company does not allow it", () =>
    expect(
      draftIssue({ ...base(), desconto: "1" }, { permitir_desconto: false, limite_desconto: null }),
    ).toContain("não permite desconto"));
  it("blocks the customer term when the customer has none", () =>
    expect(
      draftIssue(
        { ...base(), cliente: { id: id(2), nome: "Padaria", prazo: "" }, pagamento: "prazo" },
        rules,
      ),
    ).toContain("prazo"));
});
describe("Nexo MK Vendas: condições de pagamento", () => {
  it("à vista is one installment due on the order day", () =>
    expect(draftInstallments(base(), "2026-12-23")).toEqual([
      { vencimento: "2026-12-23", valor: "21.00" },
    ]));
  it("the customer term gives one installment per term day", () =>
    expect(draftInstallments({ ...base(), pagamento: "prazo" }, "2026-12-23")).toEqual([
      { vencimento: "2027-01-22", valor: "10.50" },
      { vencimento: "2027-02-21", valor: "10.50" },
    ]));
  it("installments always sum to the order value after the discount", () => {
    const draft: Draft = { ...base(), pagamento: "parcelado", parcelas: 3, desconto: "1,00" };
    const parcels = draftInstallments(draft, "2026-12-23");
    expect(parcels.map((p) => p.valor)).toEqual(["6.67", "6.67", "6.66"]);
    expect(submitSchema.safeParse({ companyId: id(3), chave: draft.chave, values: draftPayload(draft, "2026-12-23") }).success).toBe(true);
  });
});
describe("Nexo MK Vendas: rascunho e consulta", () => {
  it("restores a stored cart with the same send key and discards a broken one", () => {
    const draft = { ...base(), etapa: 3 };
    expect(parseDraft(JSON.stringify(draft))).toEqual(draft);
    expect(parseDraft("{not json")).toBeNull();
    expect(parseDraft(JSON.stringify({ chave: "x", itens: [] }))).toBeNull();
  });
  it("shows the ERP draft status as waiting for approval", () =>
    expect(sellerStatus.rascunho).toBe("Aguardando aprovação"));
  it("falls back to the default list when the address has invalid filters", () => {
    const input = ordersInput(id(3), { status: "qualquer", ordem: "x", p: -4 });
    expect(input.status).toBe("todos");
    expect(input.ordem).toBe("data_desc");
  });
});
