import { z } from "zod";
import { searchText } from "@/modules/catalogs/validation";
import { orderValuesSchema } from "@/modules/orders/validation";
const companyId = z.uuid();
const page = z.number().int().min(1).max(100000).default(1);
const dateFilter = z.union([z.literal(""), z.iso.date()]);
export const scopeSchema = z.object({ companyId });
export const idSchema = z.object({ companyId, id: z.uuid() });
export const clientsSchema = z.object({ companyId, q: searchText.default(""), page });
export const productsSchema = z.object({
  companyId,
  q: searchText.default(""),
  categoria: z.union([z.literal(""), z.uuid()]).default(""),
  /** Prices are the ones of this customer. */
  cliente: z.union([z.literal(""), z.uuid()]).default(""),
  page,
});
export const pricesSchema = z.object({
  companyId,
  cliente: z.uuid(),
  itens: z.array(z.object({ produto_id: z.uuid(), quantidade: z.string().max(20) })).max(200),
});
export const ordersSchema = z.object({
  companyId,
  q: searchText.default(""),
  status: z
    .enum(["todos", "rascunho", "confirmado", "em_processamento", "concluido", "cancelado"])
    .default("todos"),
  de: dateFilter.default(""),
  ate: dateFilter.default(""),
  ordem: z.enum(["data_desc", "data_asc", "valor_desc", "valor_asc"]).default("data_desc"),
  page,
});
export type OrdersInput = z.infer<typeof ordersSchema>;
/** Same payload as an ERP order plus the key that makes a repeated send harmless. */
export const submitSchema = z.object({ companyId, chave: z.uuid(), values: orderValuesSchema });
export const portfolioSchema = z.object({ companyId, roleId: z.uuid() });
export const portfolioSetSchema = z.object({
  companyId,
  roleId: z.uuid(),
  clienteId: z.uuid(),
  vincular: z.boolean(),
});
// URL state of the seller screens: every field is optional and falls back to its default.
const s = (max: number) => z.string().max(max).optional().catch(undefined);
export const clientsSearch = z.object({ q: s(100), p: z.number().int().optional().catch(undefined) });
export const ordersSearch = z.object({
  q: s(100),
  status: s(20),
  de: s(10),
  ate: s(10),
  ordem: s(12),
  p: z.number().int().optional().catch(undefined),
});
export type OrdersSearch = z.infer<typeof ordersSearch>;
export const newOrderSearch = z.object({ cliente: s(36) });
/** Turns loose URL values into a valid list request (invalid values fall back to defaults). */
export function ordersInput(companyId: string, search: OrdersSearch): OrdersInput {
  const parsed = ordersSchema.safeParse({
    companyId,
    q: search.q ?? "",
    status: search.status ?? "todos",
    de: search.de ?? "",
    ate: search.ate ?? "",
    ordem: search.ordem ?? "data_desc",
    page: Math.max(search.p ?? 1, 1),
  });
  return parsed.success ? parsed.data : ordersSchema.parse({ companyId });
}
