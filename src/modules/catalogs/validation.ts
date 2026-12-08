import { z } from "zod";
import { catalogKinds, states } from "./config";
import { normalizeTerm } from "./terms";
const text = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres.`);
const name = (max: number) => text(max).min(2, "Informe pelo menos 2 caracteres.");
const status = z.enum(["ativo", "inativo"]);
const relation = z.preprocess((v) => (v === "" ? null : v), z.uuid().nullable());
const decimal = (scale: number, min = 0) =>
  z.coerce
    .number()
    .finite()
    .min(min, "Valor abaixo do permitido.")
    .max(scale === 2 ? 9999999999999.99 : 999999999999.999, "Valor acima do permitido.")
    .refine(
      (v) => Math.abs(v * 10 ** scale - Math.round(v * 10 ** scale)) < 0.001,
      `Use no máximo ${scale} casas decimais.`,
    );
export function validDocument(document: string, kind: "fisica" | "juridica") {
  if (!document) return true;
  const length = kind === "fisica" ? 11 : 14;
  if (!new RegExp(`^\\d{${length}}$`).test(document) || /^(\d)\1+$/.test(document)) return false;
  const digits = [...document].map(Number);
  for (let pos = length - 2; pos < length; pos++) {
    let sum = 0;
    for (let i = 0; i < pos; i++)
      sum += (digits[i] ?? 0) * (kind === "fisica" ? pos + 1 - i : ((pos - 1 - i) % 8) + 2);
    const expected =
      kind === "fisica" ? ((sum * 10) % 11) % 10 : sum % 11 < 2 ? 0 : 11 - (sum % 11);
    if (digits[pos] !== expected) return false;
  }
  return true;
}
const personShape = {
  tipo_pessoa: z.enum(["fisica", "juridica"]),
  nome: name(200),
  nome_fantasia: text(200),
  cpf_cnpj: text(18)
    .refine((v) => /^[\d.\-/\s]*$/.test(v), "Informe apenas o CPF ou CNPJ.")
    .transform((v) => v.replace(/\D/g, "")),
  inscricao_estadual: text(30),
  telefone: text(30),
  email: text(254).refine((v) => v === "" || z.email().safeParse(v).success, "E-mail inválido."),
  cep: text(9)
    .refine((v) => /^[\d\-\s]*$/.test(v), "CEP inválido.")
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => v === "" || v.length === 8, "O CEP deve ter 8 dígitos."),
  endereco: text(200),
  numero: text(20),
  complemento: text(100),
  bairro: text(100),
  cidade: text(100),
  uf: z.union([z.literal(""), z.enum(states)]),
  observacoes: text(4000),
  status,
};
const validPerson = (v: { cpf_cnpj: string; tipo_pessoa: "fisica" | "juridica" }) =>
  validDocument(v.cpf_cnpj, v.tipo_pessoa);
const documentIssue = {
  path: ["cpf_cnpj"],
  message: "CPF ou CNPJ inválido para o tipo de pessoa.",
};
export const personSchema = z.object(personShape).refine(validPerson, documentIssue);
export const clientSchema = z
  .object({
    ...personShape,
    prazo_pagamento: text(100)
      .refine(
        (v) => normalizeTerm(v) !== null,
        "Informe os dias em ordem crescente, como 30/60/90 (até 24 parcelas).",
      )
      .transform((v) => normalizeTerm(v) ?? ""),
  })
  .refine(validPerson, documentIssue);
export const productSchema = z
  .object({
    codigo_interno: text(50).min(1, "Informe o código interno."),
    codigo_barras: text(50),
    descricao: name(200),
    descricao_reduzida: text(60),
    categoria_id: relation,
    unidade_medida_id: relation,
    preco_custo: decimal(2),
    preco_venda: decimal(2),
    estoque_minimo: decimal(3),
    estoque_maximo: decimal(3),
    observacoes: text(4000),
    status,
  })
  .refine((v) => v.estoque_maximo >= v.estoque_minimo, {
    path: ["estoque_maximo"],
    message: "O estoque máximo deve ser maior ou igual ao mínimo.",
  });
export const categorySchema = z.object({
  nome: name(100),
  descricao: text(500),
  categoria_pai_id: relation,
  status,
});
export const unitSchema = z.object({
  unidade: text(10)
    .min(1, "Informe a unidade.")
    .transform((v) => v.toUpperCase()),
  descricao: name(100),
  simbolo: text(10),
  status,
});
export const paymentSchema = z.object({
  nome: name(100),
  tipo: z.enum([
    "dinheiro",
    "pix",
    "debito",
    "credito",
    "boleto",
    "transferencia",
    "deposito",
    "outros",
  ]),
  gera_movimento_financeiro: z.boolean(),
  status,
});
const date = z.preprocess((v) => (v === "" ? null : v), z.iso.date().nullable());
export const bankSchema = z
  .object({
    banco: text(100),
    agencia: text(20),
    conta: text(30),
    digito: text(5),
    descricao: name(100),
    tipo: z.enum(["corrente", "poupanca", "caixa", "carteira", "outros"]),
    saldo_inicial: decimal(2, -9999999999999.99),
    data_saldo_inicial: date,
    status,
  })
  .refine((v) => v.saldo_inicial === 0 || v.data_saldo_inicial !== null, {
    path: ["data_saldo_inicial"],
    message: "Informe a data do saldo inicial.",
  });
const common = { companyId: z.uuid(), id: z.uuid().nullable() };
export const saveSchema = z
  .discriminatedUnion("kind", [
    z.object({ ...common, kind: z.literal("clientes"), values: clientSchema }),
    z.object({ ...common, kind: z.literal("fornecedores"), values: personSchema }),
    z.object({ ...common, kind: z.literal("produtos"), values: productSchema }),
    z.object({ ...common, kind: z.literal("categorias"), values: categorySchema }),
    z.object({ ...common, kind: z.literal("unidades"), values: unitSchema }),
    z.object({ ...common, kind: z.literal("formas-pagamento"), values: paymentSchema }),
    z.object({ ...common, kind: z.literal("contas-bancarias"), values: bankSchema }),
  ])
  .refine((v) => v.kind !== "categorias" || !v.id || v.values.categoria_pai_id !== v.id, {
    path: ["values", "categoria_pai_id"],
    message: "Uma categoria não pode ser superior de si mesma.",
  });
export const identitySchema = z.object({
  companyId: z.uuid(),
  kind: z.enum(catalogKinds),
  id: z.uuid(),
});
export const searchText = z
  .string()
  .trim()
  .max(100, "Pesquisa muito longa.")
  .regex(
    /^[\p{L}\p{M}\p{N}\s.@/+-]*$/u,
    "Use letras, números, espaços, ponto, @, /, + ou - na pesquisa.",
  );
export const listSchema = z.object({
  companyId: z.uuid(),
  kind: z.enum(catalogKinds),
  q: searchText.default(""),
  status: z.enum(["todos", "ativo", "inativo"]).default("todos"),
  filter: z.string().max(100).default(""),
  sort: z.string().max(40).default(""),
  direction: z.enum(["asc", "desc"]).default("asc"),
  page: z.number().int().min(1).max(100000).default(1),
  pageSize: z.union([z.literal(10), z.literal(25), z.literal(50)]).default(10),
});
export type ListInput = z.infer<typeof listSchema>;
