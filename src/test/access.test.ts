import { describe, expect, it } from "vitest";
import {
  effectiveIds,
  overridesFromSelection,
  permissionOrigin,
  type CatalogItem,
} from "@/modules/access/catalog";
import {
  strongPasswordSchema,
  userCreateSchema,
  usernameSchema,
} from "@/modules/access/validation";
const catalog: CatalogItem[] = [
  { id: "a", modulo: "pedidos-saida", acao: "visualizar" },
  { id: "b", modulo: "pedidos-saida", acao: "criar" },
  { id: "c", modulo: "contas-pagar", acao: "baixar" },
];
describe("precedência das permissões", () => {
  it("sem permissões individuais vale exatamente o perfil", () =>
    expect([...effectiveIds(["a", "b"], [])]).toEqual(["a", "b"]));
  it("a permissão individual concedida soma ao perfil", () =>
    expect(effectiveIds(["a"], [{ permissao_id: "c", efeito: "conceder" }]).has("c")).toBe(true));
  it("a permissão individual retirada prevalece sobre o perfil", () =>
    expect(effectiveIds(["a", "b"], [{ permissao_id: "b", efeito: "negar" }]).has("b")).toBe(
      false,
    ));
  it("identifica a origem de cada permissão", () => {
    const profile = new Set(["a", "b"]);
    const selected = new Set(["a", "c"]);
    expect(permissionOrigin("a", profile, selected)).toBe("perfil");
    expect(permissionOrigin("c", profile, selected)).toBe("individual");
    expect(permissionOrigin("b", profile, selected)).toBe("retirada");
  });
  it("grava como individual somente a diferença em relação ao perfil", () =>
    expect(overridesFromSelection(new Set(["a", "b"]), new Set(["a", "c"]), catalog)).toEqual([
      { permissao_id: "b", efeito: "negar" },
      { permissao_id: "c", efeito: "conceder" },
    ]));
});
describe("cadastro de usuário", () => {
  const valid = {
    companyId: "3b5cf98b-e53d-4e5e-a71a-b18373a28e28",
    nome: "Maria Souza",
    username: "maria.souza",
    email: "Maria@Empresa.com",
    perfil_id: "3b5cf98b-e53d-4e5e-a71a-b18373a28e28",
    status: "ativo",
    observacoes: "",
    password: "senha1234",
    confirmation: "senha1234",
    trocar_senha: true,
  };
  it("aceita dados completos e normaliza o e-mail", () =>
    expect(userCreateSchema.parse(valid).email).toBe("maria@empresa.com"));
  it("exige e-mail em formato válido", () =>
    expect(userCreateSchema.safeParse({ ...valid, email: "maria@" }).success).toBe(false));
  it("exige confirmação igual à senha", () =>
    expect(userCreateSchema.safeParse({ ...valid, confirmation: "outra1234" }).success).toBe(
      false,
    ));
  it("exige perfil de acesso", () =>
    expect(userCreateSchema.safeParse({ ...valid, perfil_id: "" }).success).toBe(false));
  it("exige senha com 8 caracteres, letra e número", () => {
    expect(strongPasswordSchema.safeParse("abc1234").success).toBe(false);
    expect(strongPasswordSchema.safeParse("abcdefgh").success).toBe(false);
    expect(strongPasswordSchema.safeParse("12345678").success).toBe(false);
    expect(strongPasswordSchema.safeParse("abcd1234").success).toBe(true);
  });
  it("nome de usuário tem de 3 a 30 caracteres sem espaços", () => {
    expect(usernameSchema.safeParse("ab").success).toBe(false);
    expect(usernameSchema.safeParse("maria souza").success).toBe(false);
    expect(usernameSchema.parse("Maria.Souza")).toBe("maria.souza");
  });
});
