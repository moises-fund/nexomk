import { describe, expect, it } from "vitest";
import { catalogs, catalogKinds } from "@/modules/catalogs/config";
import {
  saveSchema,
  personSchema,
  productSchema,
  bankSchema,
  validDocument,
  searchText,
  listSchema,
} from "@/modules/catalogs/validation";
import { can } from "@/modules/foundation/navigation";
const companyId = "00000000-0000-4000-8000-000000000001";
const id = "00000000-0000-4000-8000-000000000002";
const person = {
  ...catalogs.clientes.defaults,
  nome: "Maria Silva",
  tipo_pessoa: "fisica",
  cpf_cnpj: "529.982.247-25",
};
describe("Cadastros: regras de dados", () => {
  it("accepts valid CPF for a natural person and normalizes it", () =>
    expect(personSchema.parse(person).cpf_cnpj).toBe("52998224725"));
  it("accepts valid CNPJ for a legal person", () =>
    expect(
      personSchema.safeParse({ ...person, tipo_pessoa: "juridica", cpf_cnpj: "04.252.011/0001-10" })
        .success,
    ).toBe(true));
  it("rejects a document for the wrong person type", () =>
    expect(personSchema.safeParse({ ...person, tipo_pessoa: "juridica" }).success).toBe(false));
  it("rejects invalid check digits", () =>
    expect(validDocument("52998224726", "fisica")).toBe(false));
  it("allows optional document while fiscal data is not implemented", () =>
    expect(personSchema.safeParse({ ...person, cpf_cnpj: "" }).success).toBe(true));
  it("rejects invalid CEP", () =>
    expect(personSchema.safeParse({ ...person, cep: "123" }).success).toBe(false));
  it("rejects invalid email", () =>
    expect(personSchema.safeParse({ ...person, email: "not-email" }).success).toBe(false));
  it("rejects negative product cost", () =>
    expect(
      productSchema.safeParse({
        ...catalogs.produtos.defaults,
        codigo_interno: "P001",
        descricao: "Produto",
        preco_custo: -1,
      }).success,
    ).toBe(false));
  it("rejects stock maximum below minimum", () =>
    expect(
      productSchema.safeParse({
        ...catalogs.produtos.defaults,
        codigo_interno: "P001",
        descricao: "Produto",
        estoque_minimo: 10,
        estoque_maximo: 9,
      }).success,
    ).toBe(false));
  it("allows equal minimum and maximum", () =>
    expect(
      productSchema.safeParse({
        ...catalogs.produtos.defaults,
        codigo_interno: "P001",
        descricao: "Produto",
        estoque_minimo: 10,
        estoque_maximo: 10,
      }).success,
    ).toBe(true));
  it("requires the opening balance date for nonzero balance", () =>
    expect(
      bankSchema.safeParse({
        ...catalogs["contas-bancarias"].defaults,
        descricao: "Banco",
        saldo_inicial: 100,
      }).success,
    ).toBe(false));
  it("allows a dated negative opening balance", () =>
    expect(
      bankSchema.safeParse({
        ...catalogs["contas-bancarias"].defaults,
        descricao: "Banco",
        saldo_inicial: -100,
        data_saldo_inicial: "2026-12-01",
      }).success,
    ).toBe(true));
  it("allows hierarchy but rejects self-parent", () =>
    expect(
      saveSchema.safeParse({
        kind: "categorias",
        companyId,
        id,
        values: { nome: "Categoria", descricao: "", status: "ativo", categoria_pai_id: id },
      }).success,
    ).toBe(false));
  it("preserves the automatic financial movement setting as a boolean", () => {
    const result = saveSchema.parse({
      kind: "formas-pagamento",
      companyId,
      id: null,
      values: {
        ...catalogs["formas-pagamento"].defaults,
        nome: "PIX",
        tipo: "pix",
        gera_movimento_financeiro: true,
      },
    });
    expect(result.kind === "formas-pagamento" && result.values.gera_movimento_financeiro).toBe(
      true,
    );
  });
  it.each(catalogKinds)("requires explicit create/edit/delete permission for %s", (kind) => {
    const permissions = [{ modulo: kind, acao: "visualizar" }];
    expect(can(permissions, kind, "criar")).toBe(false);
    expect(can(permissions, kind, "editar")).toBe(false);
    expect(can(permissions, kind, "excluir")).toBe(false);
  });
  it("rejects filter expression injection in search", () =>
    expect(searchText.safeParse("x),empresa_id.eq.any").success).toBe(false));
  it("bounds pagination", () =>
    expect(listSchema.safeParse({ companyId, kind: "clientes", pageSize: 1000 }).success).toBe(
      false,
    ));
  it("prevents updating company and fiscal data through catalog fields", () => {
    const result = saveSchema.parse({
      kind: "clientes",
      companyId,
      id,
      values: { ...person, empresa_id: id, dados_fiscais: { cfop: "5102" } },
    });
    expect("empresa_id" in result.values).toBe(false);
    expect("dados_fiscais" in result.values).toBe(false);
  });
});
