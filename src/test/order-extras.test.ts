import { describe, expect, it } from "vitest";
import { normalizeTerm, termDays, termLabel } from "@/modules/catalogs/terms";
import { clientSchema } from "@/modules/catalogs/validation";
import { buildTermInstallments, stockAfter } from "@/modules/orders/money";
import { orderMessage, whatsappNumber, whatsappUrl } from "@/modules/orders/share";
const client = {
  tipo_pessoa: "juridica",
  nome: "Cliente Exemplo",
  nome_fantasia: "",
  cpf_cnpj: "",
  inscricao_estadual: "",
  telefone: "",
  email: "",
  cep: "",
  endereco: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  uf: "",
  observacoes: "",
  status: "ativo",
};
describe("prazo de pagamento do cliente", () => {
  it("é opcional", () => {
    expect(normalizeTerm("  ")).toBe("");
    expect(clientSchema.parse({ ...client, prazo_pagamento: "" }).prazo_pagamento).toBe("");
  });
  it("normaliza os dias informados", () => {
    expect(normalizeTerm("30, 60 ,90")).toBe("30/60/90");
    expect(normalizeTerm("0")).toBe("0");
    expect(clientSchema.parse({ ...client, prazo_pagamento: "28 56" }).prazo_pagamento).toBe(
      "28/56",
    );
  });
  it("recusa texto, ordem não crescente e mais de 24 parcelas", () => {
    expect(normalizeTerm("30 dias")).toBeNull();
    expect(normalizeTerm("60/30")).toBeNull();
    expect(normalizeTerm("30/30")).toBeNull();
    expect(normalizeTerm(Array.from({ length: 25 }, (_, i) => i + 1).join("/"))).toBeNull();
    expect(clientSchema.safeParse({ ...client, prazo_pagamento: "abc" }).success).toBe(false);
  });
  it("descreve o prazo", () => {
    expect(termLabel("0")).toBe("À vista");
    expect(termLabel("30")).toBe("30 dias");
    expect(termLabel("30/60/90")).toBe("30/60/90 dias");
    expect(termLabel("")).toBe("");
  });
  it("gera uma parcela por prazo a partir da data do pedido, sem perder centavos", () => {
    expect(buildTermInstallments(10000n, "2026-12-08", termDays("30/60/90"))).toEqual([
      { vencimento: "2027-01-07", valor: "33.34" },
      { vencimento: "2027-02-06", valor: "33.33" },
      { vencimento: "2027-03-08", valor: "33.33" },
    ]);
    expect(buildTermInstallments(5000n, "2026-12-08", termDays("0"))).toEqual([
      { vencimento: "2026-12-08", valor: "50.00" },
    ]);
  });
});
describe("estoque previsto no pedido", () => {
  it("a saída reduz e a entrada aumenta o saldo", () => {
    expect(stockAfter("saida", 10000n, 4000n)).toBe(6000n);
    expect(stockAfter("entrada", 10000n, 4000n)).toBe(14000n);
    expect(stockAfter("saida", 1000n, 2500n)).toBe(-1500n);
  });
});
describe("cópia do pedido no WhatsApp", () => {
  it("usa o telefone do cliente com o código do Brasil", () => {
    expect(whatsappNumber("(35) 99876-5432")).toBe("5535998765432");
    expect(whatsappNumber("035 3291-1234")).toBe("553532911234");
    expect(whatsappNumber("+55 35 99876-5432")).toBe("5535998765432");
    expect(whatsappNumber("")).toBe("");
    expect(whatsappNumber("1234")).toBe("");
  });
  it("monta o resumo com itens, total e parcelas", () => {
    const message = orderMessage("SOFTWARES MK", {
      numero: "12",
      data_pedido: "2026-12-08",
      previsao_entrega: "2026-12-10",
      parceiro_nome: "EMPADA MANIA LTDA",
      condicao_pagamento: "30/60 dias",
      observacoes: "",
      desconto: "5.00",
      acrescimo: "0.00",
      valor_liquido: "95.00",
      itens: [
        {
          produto_descricao: "REQUEIJAO PREMIUM 1,5 KG",
          unidade: "UN",
          quantidade: "2.000",
          preco_unitario: "50.00",
          subtotal: "100.00",
        },
      ],
      parcelas: [
        { numero: 1, vencimento: "2027-01-07", valor: "47.50", forma_pagamento_nome: "BOLETO" },
        { numero: 2, vencimento: "2027-02-06", valor: "47.50", forma_pagamento_nome: "" },
      ],
    });
    expect(message).toContain("Pedido nº 12 — 08/12/2026");
    expect(message).toContain("• 2 UN REQUEIJAO PREMIUM 1,5 KG × R$ 50,00 = R$ 100,00");
    expect(message).toContain("Desconto: R$ 5,00");
    expect(message).not.toContain("Acréscimo");
    expect(message).toContain("*Total: R$ 95,00*");
    expect(message).toContain("• 1/2 — 07/01/2027 — R$ 47,50 (BOLETO)");
    expect(message).toContain("Previsão de entrega: 10/12/2026");
    expect(whatsappUrl("35998765432", "Olá, tudo bem?")).toBe(
      "https://wa.me/5535998765432?text=Ol%C3%A1%2C%20tudo%20bem%3F",
    );
  });
});
