import { describe, expect, it } from "vitest";
import {
  canReverse,
  manualPermission,
  orderCanPostStock,
  stockSituation,
} from "@/modules/stock/config";
import { countDifference, qtyText, signedQty } from "@/modules/stock/amounts";
import {
  countSchema,
  manualSchema,
  reverseSchema,
  transferSchema,
} from "@/modules/stock/validation";
const id = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const manual = {
  companyId: id,
  tipo: "entrada",
  sentido: "entrada",
  local_id: "",
  motivo: "",
  observacao: "",
  chave: id,
  itens: [{ produto_id: id, quantidade: "100", custo_unitario: "" }],
};
describe("Estoque: status do produto", () => {
  it("is SEM ESTOQUE when the balance is zero", () =>
    expect(stockSituation(0n, 10_000n)).toBe("sem_estoque"));
  it("is ESTOQUE BAIXO below the minimum", () =>
    expect(stockSituation(5_000n, 10_000n)).toBe("estoque_baixo"));
  it("is NORMAL at or above the minimum, or without a minimum", () => {
    expect(stockSituation(10_000n, 10_000n)).toBe("normal");
    expect(stockSituation(1n, 0n)).toBe("normal");
  });
});
describe("Estoque: movimentações manuais", () => {
  it("accepts a manual entry of 100 units", () =>
    expect(manualSchema.parse(manual).itens[0]?.quantidade).toBe("100.000"));
  it("rejects a zero quantity", () =>
    expect(
      manualSchema.safeParse({ ...manual, itens: [{ ...manual.itens[0], quantidade: "0" }] })
        .success,
    ).toBe(false));
  it("rejects the same product twice in one movement", () =>
    expect(
      manualSchema.safeParse({ ...manual, itens: [manual.itens[0], manual.itens[0]] }).success,
    ).toBe(false));
  it("requires reason and note for an adjustment", () => {
    expect(manualSchema.safeParse({ ...manual, tipo: "ajuste" }).success).toBe(false);
    expect(
      manualSchema.safeParse({
        ...manual,
        tipo: "ajuste",
        motivo: "Perda ou quebra",
        observacao: "Caixa danificada no transporte",
      }).success,
    ).toBe(true);
  });
  it("needs a separate permission for adjustments", () => {
    expect(manualPermission("entrada")).toBe("entrada");
    expect(manualPermission("saida")).toBe("saida");
    expect(manualPermission("ajuste")).toBe("ajustar");
  });
});
describe("Estoque: estorno em vez de edição", () => {
  const doc = { tipo: "entrada", origem: "manual", estornado: false };
  it("lets an effective movement be reversed once", () => {
    expect(canReverse(doc)).toBe(true);
    expect(canReverse({ ...doc, estornado: true })).toBe(false);
  });
  it("does not reverse a reversal or an approved inventory", () => {
    expect(canReverse({ ...doc, tipo: "estorno", origem: "estorno" })).toBe(false);
    expect(canReverse({ ...doc, tipo: "inventario", origem: "inventario" })).toBe(false);
  });
  it("requires a reason for the reversal", () =>
    expect(reverseSchema.safeParse({ companyId: id, id, motivo: "x" }).success).toBe(false));
});
describe("Estoque: transferência", () => {
  const transfer = {
    companyId: id,
    local_origem_id: id,
    local_destino_id: other,
    data_transferencia: "2026-12-10",
    observacao: "",
    itens: [{ produto_id: id, quantidade: "20" }],
  };
  it("accepts different origin and destination", () =>
    expect(transferSchema.safeParse(transfer).success).toBe(true));
  it("rejects the same location as origin and destination", () =>
    expect(transferSchema.safeParse({ ...transfer, local_destino_id: id }).success).toBe(false));
});
describe("Estoque: inventário", () => {
  it("computes physical minus system", () => {
    expect(countDifference("80", "100.000")).toBe(-20_000n);
    expect(countDifference("100", "100.000")).toBe(0n);
    expect(signedQty(countDifference("105,5", "100.000") ?? 0n)).toBe("+5,5");
  });
  it("has no difference while a product is not counted", () =>
    expect(countDifference("", "100.000")).toBeNull());
  it("keeps an empty count as not counted", () =>
    expect(
      countSchema.parse({ companyId: id, id, contagens: [{ item_id: id, quantidade: "" }] })
        .contagens[0]?.quantidade,
    ).toBe(""));
});
describe("Estoque: integração com pedidos", () => {
  it("posts stock only for confirmed, processing or concluded orders", () => {
    expect(orderCanPostStock("rascunho")).toBe(false);
    expect(orderCanPostStock("cancelado")).toBe(false);
    expect(orderCanPostStock("confirmado")).toBe(true);
    expect(orderCanPostStock("concluido")).toBe(true);
  });
});
describe("Estoque: formatação de quantidades", () => {
  it("shows kardex balances without trailing zeros", () => {
    expect(qtyText("100.000")).toBe("100");
    expect(qtyText("80.500")).toBe("80,5");
    expect(qtyText("-20.000")).toBe("-20");
  });
});
