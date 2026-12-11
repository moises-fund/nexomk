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
export const reportSearchSchema = z.object({
  r: key.default(""),
  ...filters,
  ordem: key.default(""),
  dir: z.enum(["asc", "desc"]).default("asc"),
  pagina: z.number().int().min(1).max(100000).default(1),
  // 0 means "use the company's default page size".
  tamanho: z.union([z.literal(0), z.literal(25), z.literal(50), z.literal(100)]).default(0),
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
