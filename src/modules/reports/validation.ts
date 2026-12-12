import { z } from "zod";
const date = z.union([z.literal(""), z.iso.date()]);
const id = z.union([z.literal(""), z.uuid()]);
const filters = {
  de: date.default(""),
  ate: date.default(""),
  visao: z.enum(["day", "week", "month"]).default("month"),
  cliente: id.default(""),
  fornecedor: id.default(""),
  produto: id.default(""),
  categoria: id.default(""),
  conta: id.default(""),
  status: z
    .string()
    .regex(/^[a-z_]{0,30}$/)
    .default(""),
};
const key = z.string().regex(/^[a-z_-]{0,40}$/);
/** A category id, or "-" for movements without one. */
const scope = z.union([z.literal(""), z.literal("-"), z.uuid()]);
export const reportSearchSchema = z.object({
  r: key.default(""),
  ...filters,
  ordem: key.default(""),
  dir: z.enum(["asc", "desc"]).default("asc"),
  pagina: z.number().int().min(1).max(100000).default(1),
  // 0 means "use the company's default page size".
  tamanho: z.union([z.literal(0), z.literal(25), z.literal(50), z.literal(100)]).default(0),
  // Balance report only: subcategory, movement type, comparison, drill-down scope and search.
  sub: id.default(""),
  tipo: key.default(""),
  comp: key.default(""),
  dg: key.default(""),
  dr: scope.default(""),
  ds: scope.default(""),
  q: z.string().max(100).default(""),
});
export type ReportSearch = z.infer<typeof reportSearchSchema>;
export const runSchema = z.object({
  companyId: z.uuid(),
  report: key.min(3),
  filters: z.object(filters),
  ordem: key.default(""),
  desc: z.boolean().default(false),
  pagina: z.number().int().min(1).max(100000).default(1),
  tamanho: z.number().int().min(1).max(200).default(25),
  exportar: z.boolean().default(false),
});
export type RunInput = z.input<typeof runSchema>;
/** Several small reads at once, for the reports panel. */
export const batchSchema = z.object({
  companyId: z.uuid(),
  items: z
    .array(
      z.object({
        source: key.min(3),
        filters: z.object(filters),
        ordem: key.default(""),
        desc: z.boolean().default(false),
        tamanho: z.number().int().min(1).max(200).default(1),
      }),
    )
    .min(1)
    .max(20),
});
export const optionsSchema = z.object({
  companyId: z.uuid(),
  source: z.enum([
    "clientes",
    "fornecedores",
    "produtos",
    "categorias",
    "categorias-financeiras",
    "contas",
  ]),
  q: z.string().trim().max(100).default(""),
  selected: z.uuid().nullable().default(null),
});
export const homeSearchSchema = z.object({ de: date.default(""), ate: date.default("") });
export type HomeSearch = z.infer<typeof homeSearchSchema>;
export const balanceGroups = ["receita", "despesa", "investimento", "transferencia"] as const;
export const balanceStatuses = ["aberto", "parcial", "quitado", "cancelado"] as const;
const balanceFilters = z.object({
  de: z.iso.date(),
  ate: z.iso.date(),
  visao: z.enum(["day", "week", "month"]).default("month"),
  conta: id.default(""),
  categoria: id.default(""),
  sub: id.default(""),
  tipo: z.enum(["", ...balanceGroups]).default(""),
  status: z.enum(["", ...balanceStatuses]).default(""),
  comp: z.enum(["anterior", "ano"]).default("anterior"),
});
export const balanceSchema = z.object({ companyId: z.uuid(), filters: balanceFilters });
export type BalanceInput = z.input<typeof balanceSchema>;
export const balanceMovesSchema = z.object({
  companyId: z.uuid(),
  filters: balanceFilters.extend({
    dg: z.enum(["", ...balanceGroups]).default(""),
    dr: scope.default(""),
    ds: scope.default(""),
    q: z.string().trim().max(100).default(""),
  }),
  ordem: z
    .enum(["", "data", "descricao", "grupo", "categoria", "subcategoria", "conta", "parceiro", "documento", "valor"])
    .default(""),
  desc: z.boolean().default(false),
  pagina: z.number().int().min(1).max(100000).default(1),
  tamanho: z.number().int().min(1).max(200).default(25),
  exportar: z.boolean().default(false),
});
export type BalanceMovesInput = z.input<typeof balanceMovesSchema>;
