import { z } from "zod";
import { parseAmount, toCanonical } from "@/modules/orders/money";
import { searchText } from "@/modules/catalogs/validation";
import { modes } from "./config";
const companyId = z.uuid();
const page = z.number().int().min(1).max(100000).default(1);
const optionalDate = z.union([z.literal(""), z.iso.date("Informe uma data válida.")]);
const reason = z.string().trim().max(500, "Use no máximo 500 caracteres.").default("");
const positive = (scale: number, message: string) =>
  z
    .string()
    .refine((value) => (parseAmount(value, scale) ?? 0n) > 0n, message)
    .transform((value) => toCanonical(parseAmount(value, scale) ?? 0n, scale));
const price = positive(2, "Informe um preço maior que zero, com até 2 casas decimais.");
export const scopeSchema = z.object({ companyId });
export const idSchema = z.object({ companyId, id: z.uuid() });
const validity = {
  nome: z.string().trim().min(2, "Informe o nome da tabela.").max(100, "Use no máximo 100 caracteres."),
  inicio: z.iso.date("Informe o início da validade."),
  fim: optionalDate,
};
const endsAfter = (value: { inicio: string; fim: string }) => !value.fim || value.fim >= value.inicio;
const endIssue = { path: ["fim"], message: "O fim da validade não pode ser anterior ao início." };
const links = {
  modalidade: z.enum(modes),
  vendedores: z.array(z.uuid()).max(500),
  clientes: z.array(z.uuid()).max(5000),
};
type Links = { modalidade: string; vendedores: string[]; clientes: string[] };
const hasTarget = (value: Links) =>
  (value.modalidade !== "vendedor" || value.vendedores.length > 0) &&
  (value.modalidade !== "cliente" || value.clientes.length > 0);
const targetIssue = { path: ["modalidade"], message: "Selecione ao menos um vendedor ou cliente." };
export const tableSchema = z
  .object({
    companyId,
    id: z.uuid().nullable(),
    ...validity,
    descricao: z.string().trim().max(300, "Use no máximo 300 caracteres."),
    observacoes: z.string().trim().max(2000, "Use no máximo 2000 caracteres."),
    ...links,
    motivo: reason,
  })
  .refine(endsAfter, endIssue)
  .refine((value) => value.id !== null || hasTarget(value), targetIssue);
export const linksSchema = z
  .object({ companyId, id: z.uuid(), ...links, motivo: reason })
  .refine(hasTarget, targetIssue);
export const statusSchema = z
  .object({ companyId, id: z.uuid(), status: z.enum(["ativa", "inativa"]), motivo: reason })
  .refine((value) => value.status === "ativa" || value.motivo.length >= 5, {
    path: ["motivo"],
    message: "Informe a justificativa (mínimo de 5 caracteres).",
  });
export const duplicateSchema = z
  .object({ companyId, id: z.uuid(), ...validity, produtos: z.boolean(), faixas: z.boolean() })
  .refine(endsAfter, endIssue);
const tierSchema = z.object({
  a_partir: positive(3, "Informe a quantidade inicial de cada faixa."),
  preco: price,
});
export const itemSchema = z.object({
  produto_id: z.uuid("Selecione o produto."),
  preco: price,
  quantidade_minima: z
    .string()
    .refine((value) => !value.trim() || parseAmount(value, 3) !== null, "Quantidade mínima inválida.")
    .transform((value) => (value.trim() ? toCanonical(parseAmount(value, 3) ?? 0n, 3) : ""))
    .optional(),
  observacao: z.string().trim().max(300, "Use no máximo 300 caracteres.").optional(),
  status: z.enum(["ativo", "inativo"]).optional(),
  faixas: z
    .array(tierSchema)
    .max(20, "Use no máximo 20 faixas.")
    .refine((list) => new Set(list.map((tier) => tier.a_partir)).size === list.length, {
      message: "Há faixas sobrepostas: duas começam na mesma quantidade.",
    })
    .optional(),
});
export const itemsSchema = z.object({
  companyId,
  id: z.uuid(),
  itens: z
    .array(itemSchema)
    .min(1, "Selecione ao menos um produto.")
    .max(2000, "Envie no máximo 2.000 produtos por vez."),
  motivo: reason,
});
export const removeSchema = z.object({
  companyId,
  id: z.uuid(),
  produtos: z.array(z.uuid()).min(1).max(2000),
  motivo: reason,
});
export const copySchema = z.object({
  companyId,
  id: z.uuid(),
  origem: z.uuid("Selecione a tabela de origem."),
  substituir: z.boolean(),
});
export const adjustSchema = z.object({
  companyId,
  id: z.uuid(),
  tipo: z.enum(["aumento", "reducao"]),
  percentual: z
    .string()
    .refine((value) => (parseAmount(value, 2) ?? 0n) > 0n, "Informe um percentual maior que zero.")
    .transform((value) => toCanonical(parseAmount(value, 2) ?? 0n, 2)),
  passo: z.enum(["0.01", "0.05", "0.10", "0.50", "1.00"]),
  faixas: z.boolean(),
  /** null adjusts every product of the table. */
  produtos: z.array(z.uuid()).max(2000).nullable(),
  aplicar: z.boolean(),
  versao: z.string().max(60).default(""),
  motivo: reason,
});
export const productsSchema = z.object({
  companyId,
  id: z.uuid(),
  q: searchText.default(""),
  page,
  codigos: z.array(z.string().max(60)).max(2000).nullable().default(null),
});
export const clientsSchema = z.object({ companyId, q: searchText.default(""), page });
const filter = z.string().max(40).default("");
const uuidFilter = z.union([z.literal(""), z.uuid()]).default("");
export const listSchema = z.object({
  companyId,
  q: searchText.default(""),
  situacao: filter,
  modalidade: filter,
  ordem: filter,
  desc: z.boolean().default(false),
  pagina: page,
  limite: z.number().int().min(1).max(200).default(10),
});
export const itemListSchema = z.object({
  companyId,
  id: z.uuid(),
  q: searchText.default(""),
  status: filter,
  ordem: filter,
  pagina: page,
});
export const linkListSchema = z.object({
  companyId,
  q: searchText.default(""),
  tabela: uuidFilter,
  vendedor: uuidFilter,
  cliente: uuidFilter,
  situacao: filter,
  modalidade: filter,
  pagina: page,
});
export const historySchema = z.object({
  companyId,
  q: searchText.default(""),
  tabela: uuidFilter,
  operacao: filter,
  de: optionalDate.default(""),
  ate: optionalDate.default(""),
  pagina: page,
});
/** Prices of the lines being typed in an ERP order; the database resolves the table. */
export const quoteSchema = z.object({
  companyId,
  orderId: z.uuid().nullable(),
  parceiro_id: z.string().max(36),
  parceiro_origem: z.enum(["clientes", "fornecedores"]),
  data_pedido: optionalDate,
  tabela_preco_id: uuidFilter,
  itens: z.array(z.object({ produto_id: z.uuid(), quantidade: z.string().max(20) })).max(200),
});
export type QuoteInput = z.infer<typeof quoteSchema>;
export const orderTablesSchema = z.object({ companyId, data: optionalDate });
export const authorizeSchema = z.object({ companyId, id: z.uuid(), motivo: reason });
// URL state of the pricing screens: every field is optional and falls back to its default.
const s = (max: number) => z.string().max(max).optional().catch(undefined);
const n = z.number().int().optional().catch(undefined);
export const tablesSearch = z.object({
  q: s(100),
  situacao: s(20),
  modalidade: s(20),
  ordem: s(20),
  desc: z.boolean().optional().catch(undefined),
  p: n,
});
export type TablesSearch = z.infer<typeof tablesSearch>;
export const tableSearch = z.object({ aba: s(20) });
export const linksSearch = z.object({
  q: s(100),
  situacao: s(20),
  modalidade: s(20),
  vendedor: s(36),
  cliente: s(36),
  nome: s(200),
  p: n,
});
export type LinksSearch = z.infer<typeof linksSearch>;
export const historySearch = z.object({ q: s(100), operacao: s(30), de: s(10), ate: s(10), p: n });
export type HistorySearch = z.infer<typeof historySearch>;
