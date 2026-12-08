import { describe, expect, it } from "vitest";
import { canTransition, isEditable, transitionPermission } from "@/modules/orders/config";
import {
  buildInstallments,
  formatMoney,
  itemSubtotal,
  orderTotals,
  parseAmount,
  splitInstallments,
  toCanonical,
} from "@/modules/orders/money";
import { orderValuesSchema, statusSchema } from "@/modules/orders/validation";
const id = "00000000-0000-4000-8000-000000000001";
const order = {
  parceiro_id: id,
  data_pedido: "2026-12-01",
  previsao_entrega: "",
  condicao_pagamento: "",
  observacoes: "",
  desconto: "0",
  acrescimo: "0",
  itens: [
    { produto_id: id, quantidade: "3", preco_unitario: "1000,00", desconto: "0", acrescimo: "0" },
  ],
  parcelas: [] as { vencimento: string; valor: string; forma_pagamento_id: string }[],
};
const parcels = (values: string[]) =>
  values.map((valor, index) => ({
    vencimento: `2027-0${index + 1}-10`,
    valor,
    forma_pagamento_id: "",
  }));
describe("Pedidos: fluxo de status", () => {
  it("follows rascunho → confirmado → em processamento → concluído", () => {
    expect(canTransition("rascunho", "confirmado")).toBe(true);
    expect(canTransition("confirmado", "em_processamento")).toBe(true);
    expect(canTransition("em_processamento", "concluido")).toBe(true);
  });
  it("does not let a cancelled order go back to confirmed", () =>
    expect(canTransition("cancelado", "confirmado")).toBe(false));
  it("lets a concluded order only be cancelled", () => {
    expect(canTransition("concluido", "cancelado")).toBe(true);
    expect(canTransition("concluido", "rascunho")).toBe(false);
    expect(canTransition("concluido", "em_processamento")).toBe(false);
    expect(isEditable("concluido")).toBe(false);
  });
  it("does not skip steps", () => {
    expect(canTransition("rascunho", "concluido")).toBe(false);
    expect(canTransition("confirmado", "concluido")).toBe(false);
  });
  it("allows cancelling before conclusion and editing only drafts", () => {
    expect(canTransition("rascunho", "cancelado")).toBe(true);
    expect(canTransition("em_processamento", "cancelado")).toBe(true);
    expect(isEditable("rascunho")).toBe(true);
    expect(isEditable("confirmado")).toBe(false);
  });
  it("requires the cancel permission to cancel and the confirm permission to confirm", () => {
    expect(transitionPermission("cancelado")).toBe("cancelar");
    expect(transitionPermission("confirmado")).toBe("confirmar");
  });
  it("requires the process permission to start processing", () => {
    expect(transitionPermission("em_processamento")).toBe("processar");
  });
  it("requires the conclude permission to conclude", () => {
    expect(transitionPermission("concluido")).toBe("concluir");
  });
  it("requires a reason to cancel", () => {
    const base = { companyId: id, kind: "saida", id, status: "cancelado" };
    expect(statusSchema.safeParse({ ...base, motivo: "  " }).success).toBe(false);
    expect(statusSchema.safeParse({ ...base, motivo: "Cliente desistiu" }).success).toBe(true);
  });
});
describe("Pedidos: valores exatos", () => {
  it("parses Brazilian and canonical decimals without floating point", () => {
    expect(parseAmount("1.234,56", 2)).toBe(123456n);
    expect(parseAmount("1234.56", 2)).toBe(123456n);
    expect(parseAmount("0,1", 2)! + parseAmount("0,2", 2)!).toBe(30n);
    expect(parseAmount("1,234", 2)).toBeNull();
    expect(toCanonical(123456n, 2)).toBe("1234.56");
    expect(formatMoney(300000n)).toBe("R$ 3.000,00");
  });
  it("computes the item subtotal as quantity × price − discount + increase", () =>
    expect(itemSubtotal(2500n, 1999n, 100n, 50n)).toBe(4948n));
  it("computes total, discount, increase and net value", () => {
    const totals = orderTotals({
      desconto: "100,00",
      acrescimo: "25,50",
      itens: [
        { quantidade: "3", preco_unitario: "1000,00", desconto: "0", acrescimo: "0" },
        { quantidade: "1,5", preco_unitario: "10,00", desconto: "1,00", acrescimo: "0" },
      ],
      parcelas: [],
    });
    expect(totals.total).toBe(301400n);
    expect(totals.net).toBe(293950n);
  });
});
describe("Pedidos: parcelas", () => {
  it("splits R$ 3.000 in 3 monthly installments of R$ 1.000", () =>
    expect(buildInstallments(300000n, 3, "2026-12-10", "mensal")).toEqual([
      { vencimento: "2026-12-10", valor: "1000.00" },
      { vencimento: "2027-01-10", valor: "1000.00" },
      { vencimento: "2027-02-10", valor: "1000.00" },
    ]));
  it("keeps the installment sum exactly equal to the total when cents do not divide", () => {
    const parts = splitInstallments(10000n, 3);
    expect(parts).toEqual([3334n, 3333n, 3333n]);
    expect(parts.reduce((sum, value) => sum + value, 0n)).toBe(10000n);
  });
  it("clamps monthly due dates to the last day of shorter months", () =>
    expect(buildInstallments(200n, 2, "2027-01-31", "mensal")[1]?.vencimento).toBe("2027-02-28"));
  it("accepts installments that sum exactly to the net value", () =>
    expect(
      orderValuesSchema.safeParse({ ...order, parcelas: parcels(["1000", "1000", "1000"]) })
        .success,
    ).toBe(true));
  it("rejects installments that differ from the net value by one cent", () =>
    expect(
      orderValuesSchema.safeParse({ ...order, parcelas: parcels(["1000", "1000", "999,99"]) })
        .success,
    ).toBe(false));
  it("rejects an order without items, a zero quantity and a discount above the total", () => {
    expect(orderValuesSchema.safeParse({ ...order, itens: [] }).success).toBe(false);
    expect(
      orderValuesSchema.safeParse({ ...order, itens: [{ ...order.itens[0], quantidade: "0" }] })
        .success,
    ).toBe(false);
    expect(orderValuesSchema.safeParse({ ...order, desconto: "3000,01" }).success).toBe(false);
  });
  it("sends canonical decimal strings to the server", () => {
    const parsed = orderValuesSchema.parse({ ...order, parcelas: parcels(["3.000,00"]) });
    expect(parsed.itens[0]?.preco_unitario).toBe("1000.00");
    expect(parsed.itens[0]?.quantidade).toBe("3.000");
    expect(parsed.parcelas[0]?.valor).toBe("3000.00");
  });
});
import { traceEventLabel } from "@/modules/orders/order-trace";
describe("rastreio do pedido", () => {
  it("descreve cada registro de auditoria dos documentos gerados", () => {
    expect(traceEventLabel("estoque_documentos", "saida", "movimentacoes")).toBe(
      "Saída lançada no estoque",
    );
    expect(traceEventLabel("estoque_documentos", "estorno", "movimentacoes")).toBe(
      "Movimentação de estoque estornada",
    );
    expect(traceEventLabel("financeiro_titulos", "criar", "contas-receber")).toBe(
      "Conta a receber gerada",
    );
    expect(traceEventLabel("financeiro_titulos", "cancelar", "contas-pagar")).toBe(
      "Conta a pagar cancelada",
    );
    expect(traceEventLabel("financeiro_baixas", "estorno", "contas-pagar")).toBe("Baixa estornada");
  });
});
describe("Pedidos: parceiro cliente ou fornecedor", () => {
  it("accepts a partner picked from either registry", () => {
    expect(orderValuesSchema.safeParse(order).success).toBe(true);
    expect(orderValuesSchema.safeParse({ ...order, parceiro_origem: "clientes" }).success).toBe(true);
    expect(orderValuesSchema.safeParse({ ...order, parceiro_origem: "fornecedores" }).success).toBe(
      true,
    );
  });
  it("rejects any other registry as the partner source", () =>
    expect(orderValuesSchema.safeParse({ ...order, parceiro_origem: "produtos" }).success).toBe(
      false,
    ));
});
