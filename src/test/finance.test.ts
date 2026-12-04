import { describe, expect, it } from "vitest";
import {
  cashFlowRows,
  categoryDescendants,
  categoryTree,
  periodLabel,
  settlementTotals,
} from "@/modules/finance/calc";
import { deriveSituation, situationLabel } from "@/modules/finance/config";
import { settleSchema, transferSchema } from "@/modules/finance/validation";
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
describe("baixa", () => {
  it("baixa parcial de R$ 400 em conta de R$ 1.000 deixa saldo de R$ 600", () => {
    const result = settlementTotals({
      saldo: "1000.00",
      valor: "400,00",
      juros: "",
      multa: "",
      desconto: "",
    });
    expect(result).toEqual({ ok: true, cash: 40000n, remaining: 60000n, full: false });
  });
  it("segunda baixa de R$ 600 quita a conta", () => {
    const result = settlementTotals({
      saldo: "600.00",
      valor: "600,00",
      juros: "",
      multa: "",
      desconto: "",
    });
    expect(result).toEqual({ ok: true, cash: 60000n, remaining: 0n, full: true });
  });
  it("juros e multa aumentam e desconto reduz o movimento, sem mudar o saldo baixado", () => {
    const result = settlementTotals({
      saldo: "1000.00",
      valor: "1000,00",
      juros: "10,00",
      multa: "5,50",
      desconto: "20,00",
    });
    expect(result).toEqual({ ok: true, cash: 99550n, remaining: 0n, full: true });
  });
  it("recusa baixa acima do saldo, zerada ou com desconto que zera o movimento", () => {
    expect(
      settlementTotals({ saldo: "600.00", valor: "600,01", juros: "", multa: "", desconto: "" }).ok,
    ).toBe(false);
    expect(
      settlementTotals({ saldo: "600.00", valor: "0", juros: "", multa: "", desconto: "" }).ok,
    ).toBe(false);
    expect(
      settlementTotals({ saldo: "600.00", valor: "100", juros: "", multa: "", desconto: "100" }).ok,
    ).toBe(false);
  });
  it("exige conta bancária na baixa", () => {
    const parsed = settleSchema.safeParse({
      companyId: id(1),
      parcelaId: id(2),
      values: {
        chave: id(3),
        data_baixa: "2026-12-03",
        conta_bancaria_id: "",
        forma_pagamento_id: "",
        valor: "10",
        juros: "",
        multa: "",
        desconto: "",
        observacao: "",
      },
    });
    expect(parsed.success).toBe(false);
  });
});
describe("status", () => {
  it("parcela pendente com vencimento passado fica vencida; quitada e cancelada não", () => {
    expect(deriveSituation("aberto", "2026-12-01", "2026-12-03")).toBe("vencido");
    expect(deriveSituation("parcial", "2026-12-01", "2026-12-03")).toBe("vencido");
    expect(deriveSituation("aberto", "2026-12-03", "2026-12-03")).toBe("aberto");
    expect(deriveSituation("quitado", "2026-12-01", "2026-12-03")).toBe("quitado");
    expect(deriveSituation("cancelado", "2026-12-01", "2026-12-03")).toBe("cancelado");
  });
  it("usa os nomes de status de cada tipo de conta", () => {
    expect(situationLabel("pagar", "quitado")).toBe("Pago");
    expect(situationLabel("pagar", "parcial")).toBe("Parcialmente pago");
    expect(situationLabel("receber", "quitado")).toBe("Recebido");
    expect(situationLabel("receber", "parcial")).toBe("Parcialmente recebido");
  });
});
describe("transferência", () => {
  it("recusa origem igual ao destino", () => {
    const parsed = transferSchema.safeParse({
      companyId: id(1),
      chave: id(2),
      conta_origem_id: id(3),
      conta_destino_id: id(3),
      valor: "300,00",
      data_transferencia: "2026-12-03",
      categoria_id: "",
      descricao: "",
    });
    expect(parsed.success).toBe(false);
  });
});
describe("fluxo de caixa", () => {
  it("realizado usa só movimentos; projetado soma o que ainda está em aberto", () => {
    const flow = cashFlowRows("1000.00", [
      {
        inicio: "2026-12-01",
        entradas: "400.00",
        saidas: "300.00",
        previsto_entradas: "600.00",
        previsto_saidas: "0.00",
      },
      {
        inicio: "2026-12-02",
        entradas: "0.00",
        saidas: "50.00",
        previsto_entradas: "0.00",
        previsto_saidas: "200.00",
      },
    ]);
    expect(flow.rows.map((row) => row.saldoRealizado)).toEqual([110000n, 105000n]);
    expect(flow.rows.map((row) => row.saldoProjetado)).toEqual([170000n, 145000n]);
    expect(flow.totals).toEqual({
      entradas: 40000n,
      saidas: 35000n,
      previstoEntradas: 60000n,
      previstoSaidas: 20000n,
    });
    expect(flow.realized).toBe(105000n);
  });
  it("rotula os períodos por visão", () => {
    expect(periodLabel("2026-12-01", "mensal")).toBe("12/2026");
    expect(periodLabel("2026-12-03", "diaria")).toBe("03/12/2026");
    expect(periodLabel("2026-11-30", "semanal")).toBe("30/11 a 06/12/2026");
  });
});
describe("categorias financeiras", () => {
  const list = [
    { id: "a", nome: "Operacionais", tipo: "despesa", categoria_pai_id: null, status: "ativo" },
    { id: "b", nome: "Energia", tipo: "despesa", categoria_pai_id: "a", status: "ativo" },
    { id: "c", nome: "Impostos", tipo: "despesa", categoria_pai_id: null, status: "ativo" },
  ];
  it("ordena a hierarquia com o pai antes dos filhos", () => {
    expect(categoryTree(list).map((item) => [item.path, item.depth])).toEqual([
      ["Impostos", 0],
      ["Operacionais", 0],
      ["Operacionais › Energia", 1],
    ]);
  });
  it("uma categoria não pode ser colocada dentro de si mesma ou de uma filha", () => {
    expect([...categoryDescendants(list, "a")].sort()).toEqual(["a", "b"]);
  });
});
