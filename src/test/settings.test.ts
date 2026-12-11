import { describe, expect, it } from "vitest";
import {
  defaultPeriod,
  defaultSettings,
  financeDefaults,
  lateCharges,
  normalizePreferences,
  normalizeSettings,
  orderDefaults,
  orderNumber,
  passwordIssue,
} from "@/modules/settings/config";
import { idleExpired } from "@/modules/settings/session";
import { saveSchema, sectionSchemas } from "@/modules/settings/validation";
import { canTransition, transitionPermission } from "@/modules/orders/config";
const company = "bf71ac88-0ca3-4e17-9a3e-14a32e97fead";
describe("configurações: numeração dos pedidos", () => {
  it("mostra o número puro quando não há prefixo nem dígitos", () =>
    expect(orderNumber(orderDefaults, 123)).toBe("123"));
  it("aplica prefixo e completa com zeros sem alterar o número", () => {
    expect(orderNumber({ ...orderDefaults, prefixo: "PV-", digitos: 6 }, 123)).toBe("PV-000123");
    expect(orderNumber({ ...orderDefaults, digitos: 2 }, "12345")).toBe("12345");
  });
});
describe("configurações: política de senhas", () => {
  const base = { senha_minimo: 8, senha_maiuscula: false, senha_simbolo: false };
  it("mantém a regra básica mesmo com um mínimo menor informado", () => {
    expect(passwordIssue({ ...base, senha_minimo: 4 }, "abc123")).toContain("8 caracteres");
    expect(passwordIssue(base, "abcdefgh")).toContain("número");
    expect(passwordIssue(base, "abcd1234")).toBe("");
  });
  it("aplica o que a empresa exige a mais", () => {
    expect(passwordIssue({ ...base, senha_minimo: 12 }, "abcd1234")).toContain("12 caracteres");
    expect(passwordIssue({ ...base, senha_maiuscula: true }, "abcd1234")).toContain("maiúscula");
    expect(passwordIssue({ ...base, senha_simbolo: true }, "Abcd1234")).toContain("símbolo");
    expect(
      passwordIssue({ senha_minimo: 10, senha_maiuscula: true, senha_simbolo: true }, "Abcd1234!x"),
    ).toBe("");
  });
});
describe("configurações: juros e multa sugeridos", () => {
  const rules = { ...financeDefaults, juros_padrao: 3, multa_padrao: 2 };
  it("não sugere nada para parcela em dia", () =>
    expect(lateCharges(10000n, "2026-12-10", "2026-12-10", rules)).toEqual({
      juros: 0n,
      multa: 0n,
      dias: 0,
    }));
  it("calcula multa sobre o saldo e juros proporcionais aos dias de atraso", () =>
    // R$ 100,00 com 10 dias: multa 2% = 2,00; juros 3% a.m. / 30 * 10 = 1,00.
    expect(lateCharges(10000n, "2026-12-01", "2026-12-11", rules)).toEqual({
      juros: 100n,
      multa: 200n,
      dias: 10,
    }));
  it("respeita juros ou multa desligados", () =>
    expect(
      lateCharges(10000n, "2026-12-01", "2026-12-11", { ...rules, permitir_juros: false }),
    ).toMatchObject({ juros: 0n, multa: 200n }));
});
describe("configurações: período padrão dos relatórios", () => {
  it("resolve cada opção a partir da data de hoje", () => {
    expect(defaultPeriod("mes", "2026-12-11")).toEqual({ de: "2026-12-01", ate: "2026-12-11" });
    expect(defaultPeriod("ano", "2026-12-11")).toEqual({ de: "2026-01-01", ate: "2026-12-11" });
    expect(defaultPeriod("30dias", "2026-12-11")).toEqual({ de: "2026-11-12", ate: "2026-12-11" });
    expect(defaultPeriod("mes_anterior", "2026-01-15")).toEqual({
      de: "2025-12-01",
      ate: "2025-12-31",
    });
  });
});
describe("configurações: leitura e validação", () => {
  it("usa os padrões quando a empresa ainda não salvou nada", () =>
    expect(normalizeSettings(null)).toEqual(defaultSettings));
  it("ignora valores de tipo errado ou chaves desconhecidas", () => {
    const value = normalizeSettings({
      empresa: { nome_sistema: 5, cor_principal: "verde", outro: true },
      estoque: { controle_ativo: false },
      limite_desconto: 10,
    });
    expect(value.empresa.nome_sistema).toBe("Nexo MK");
    expect(value.empresa.cor_principal).toBe("verde");
    expect(value.estoque.controle_ativo).toBe(false);
    expect(value.limite_desconto).toBe(10);
    expect("outro" in value.empresa).toBe(false);
  });
  it("normaliza as preferências do usuário", () =>
    expect(normalizePreferences({ tema: "rosa", dashboard_ocultos: ["fluxo", "x"] })).toEqual({
      tema: "claro",
      densidade: "confortavel",
      dashboard_ocultos: ["fluxo"],
    }));
  it("não aceita enfraquecer a senha nem valores fora da faixa", () => {
    const security = {
      sessao_inatividade_min: 30,
      sessao_unica: false,
      senha_minimo: 6,
      senha_maiuscula: false,
      senha_simbolo: false,
    };
    expect(sectionSchemas.seguranca.safeParse(security).success).toBe(false);
    expect(sectionSchemas.seguranca.safeParse({ ...security, senha_minimo: 10 }).success).toBe(true);
    expect(
      sectionSchemas.seguranca.safeParse({ ...security, senha_minimo: 10, sessao_inatividade_min: 7 })
        .success,
    ).toBe(false);
    expect(
      saveSchema.safeParse({ companyId: company, section: "personalizacao", values: { cor_principal: "rosa" } })
        .success,
    ).toBe(false);
    expect(
      saveSchema.safeParse({ companyId: company, section: "inexistente", values: {} }).success,
    ).toBe(false);
  });
  it("exige estoque máximo padrão maior ou igual ao mínimo", () =>
    expect(
      sectionSchemas.estoque.safeParse({
        controle_ativo: true,
        permitir_estoque_negativo: false,
        permitir_movimentacao_manual: true,
        permitir_transferencia: true,
        estoque_minimo_padrao: 10,
        estoque_maximo_padrao: 5,
      }).success,
    ).toBe(false));
});
describe("configurações: sessão e pedidos", () => {
  it("encerra a sessão só depois do tempo de inatividade configurado", () => {
    expect(idleExpired(0, 31 * 60_000, 30)).toBe(true);
    expect(idleExpired(0, 29 * 60_000, 30)).toBe(false);
    expect(idleExpired(0, 999 * 60_000, 0)).toBe(false);
  });
  it("reabrir um pedido confirmado usa a permissão de editar e só parte de confirmado", () => {
    expect(canTransition("confirmado", "rascunho")).toBe(true);
    expect(canTransition("em_processamento", "rascunho")).toBe(false);
    expect(canTransition("concluido", "rascunho")).toBe(false);
    expect(transitionPermission("rascunho")).toBe("editar");
  });
});
