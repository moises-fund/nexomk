import { keepPreviousData, queryOptions, type QueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import { foundationOptions } from "@/modules/foundation/queries";
import { can } from "@/modules/foundation/navigation";
import {
  orderPrices,
  orderPriceTables,
  priceClientInfo,
  priceClients,
  priceHistory,
  priceLinks,
  priceProducts,
  priceSellers,
  priceTable,
  priceTableItems,
  priceTables,
} from "./pricing.functions";
import { HISTORY_MODULE, PRICE_MODULE } from "./config";
import {
  historySchema,
  linkListSchema,
  listSchema,
  type HistorySearch,
  type itemListSchema,
  type LinksSearch,
  type QuoteInput,
  type TablesSearch,
} from "./validation";
// Every pricing query lives under ["pricing", companyId] so one invalidation refreshes all screens.
export const pricingKey = (companyId: string) => ["pricing", companyId] as const;
/** After a pricing write, the seller app and the prices of open orders are read again. */
export async function refreshPricing(client: QueryClient, companyId: string) {
  await Promise.all([
    client.invalidateQueries({ queryKey: pricingKey(companyId) }),
    client.invalidateQueries({ queryKey: ["sales", companyId] }),
  ]);
}
type ListInput = z.infer<typeof listSchema>;
/** Turns loose URL values into a valid request (invalid values fall back to defaults). */
export function tablesInput(companyId: string, search: TablesSearch): ListInput {
  const parsed = listSchema.safeParse({
    companyId,
    q: search.q ?? "",
    situacao: search.situacao ?? "",
    modalidade: search.modalidade ?? "",
    ordem: ["nome", "modalidade", "produtos", "inicio", "fim"].includes(search.ordem ?? "")
      ? search.ordem
      : "codigo",
    desc: search.desc ?? false,
    pagina: Math.max(search.p ?? 1, 1),
  });
  return parsed.success ? parsed.data : listSchema.parse({ companyId });
}
export function linksInput(companyId: string, search: LinksSearch) {
  const parsed = linkListSchema.safeParse({
    companyId,
    q: search.q ?? "",
    situacao: search.situacao ?? "",
    modalidade: search.modalidade ?? "",
    vendedor: search.vendedor ?? "",
    cliente: search.cliente ?? "",
    pagina: Math.max(search.p ?? 1, 1),
  });
  return parsed.success ? parsed.data : linkListSchema.parse({ companyId });
}
export function historyInput(companyId: string, search: HistorySearch, tabela = "") {
  const parsed = historySchema.safeParse({
    companyId,
    tabela,
    q: search.q ?? "",
    operacao: search.operacao ?? "",
    de: search.de ?? "",
    ate: search.ate ?? "",
    pagina: Math.max(search.p ?? 1, 1),
  });
  return parsed.success ? parsed.data : historySchema.parse({ companyId, tabela });
}
export const tablesOptions = (input: ListInput) =>
  queryOptions({
    queryKey: [...pricingKey(input.companyId), "tabelas", input],
    queryFn: () => priceTables({ data: input }),
    placeholderData: keepPreviousData,
  });
export const tableOptions = (companyId: string, id: string) =>
  queryOptions({
    queryKey: [...pricingKey(companyId), "tabela", id],
    queryFn: () => priceTable({ data: { companyId, id } }),
  });
export const itemsOptions = (input: z.infer<typeof itemListSchema>) =>
  queryOptions({
    queryKey: [...pricingKey(input.companyId), "itens", input],
    queryFn: () => priceTableItems({ data: input }),
    placeholderData: keepPreviousData,
  });
export const productsOptions = (companyId: string, id: string, q: string, page: number) =>
  queryOptions({
    queryKey: [...pricingKey(companyId), "produtos", id, q, page],
    queryFn: () => priceProducts({ data: { companyId, id, q, page } }),
    placeholderData: keepPreviousData,
  });
export const sellersOptions = (companyId: string) =>
  queryOptions({
    queryKey: [...pricingKey(companyId), "vendedores"],
    queryFn: () => priceSellers({ data: { companyId } }),
  });
export const clientsOptions = (companyId: string, q: string, page: number) =>
  queryOptions({
    queryKey: [...pricingKey(companyId), "clientes", q, page],
    queryFn: () => priceClients({ data: { companyId, q, page } }),
    placeholderData: keepPreviousData,
  });
export const linksOptions = (input: z.infer<typeof linkListSchema>) =>
  queryOptions({
    queryKey: [...pricingKey(input.companyId), "vinculos", input],
    queryFn: () => priceLinks({ data: input }),
    placeholderData: keepPreviousData,
  });
export const historyOptions = (input: z.infer<typeof historySchema>) =>
  queryOptions({
    queryKey: [...pricingKey(input.companyId), "historico", input],
    queryFn: () => priceHistory({ data: input }),
    placeholderData: keepPreviousData,
  });
export const clientInfoOptions = (companyId: string, id: string) =>
  queryOptions({
    queryKey: [...pricingKey(companyId), "cliente", id],
    queryFn: () => priceClientInfo({ data: { companyId, id } }),
  });
export const quoteOptions = (input: QuoteInput) =>
  queryOptions({
    queryKey: [...pricingKey(input.companyId), "pedido", input],
    queryFn: () => orderPrices({ data: input }),
    staleTime: 10_000,
  });
export const orderTablesOptions = (companyId: string, data: string) =>
  queryOptions({
    queryKey: [...pricingKey(companyId), "pedido-tabelas", data],
    queryFn: () => orderPriceTables({ data: { companyId, data } }),
    staleTime: 30_000,
  });
async function scope(queryClient: QueryClient, module: string) {
  const foundation = await queryClient.ensureQueryData(foundationOptions());
  return foundation.company && can(foundation.permissions, module) ? foundation.company.id : null;
}
export async function loadTables(queryClient: QueryClient, search: TablesSearch) {
  const companyId = await scope(queryClient, PRICE_MODULE);
  if (companyId) await queryClient.ensureQueryData(tablesOptions(tablesInput(companyId, search)));
}
export async function loadTable(queryClient: QueryClient, id: string) {
  const companyId = await scope(queryClient, PRICE_MODULE);
  if (companyId) await queryClient.ensureQueryData(tableOptions(companyId, id));
}
export async function loadLinks(queryClient: QueryClient, search: LinksSearch) {
  const companyId = await scope(queryClient, PRICE_MODULE);
  if (companyId) await queryClient.ensureQueryData(linksOptions(linksInput(companyId, search)));
}
export async function loadHistory(queryClient: QueryClient, search: HistorySearch) {
  const companyId = await scope(queryClient, HISTORY_MODULE);
  if (companyId) await queryClient.ensureQueryData(historyOptions(historyInput(companyId, search)));
}
