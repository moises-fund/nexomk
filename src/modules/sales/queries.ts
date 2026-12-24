import { keepPreviousData, queryOptions, type QueryClient } from "@tanstack/react-query";
import { foundationOptions } from "@/modules/foundation/queries";
import { can } from "@/modules/foundation/navigation";
import {
  salesClient,
  salesClients,
  salesHome,
  salesOptions,
  salesOrder,
  salesOrders,
  salesPortfolio,
  salesPrices,
  salesProducts,
} from "./sales.functions";
import { SALES_MODULE } from "./config";
import type { OrdersInput } from "./validation";
// Every seller query lives under ["sales", companyId] so one invalidation refreshes all screens.
export const salesKey = (companyId: string) => ["sales", companyId] as const;
export const homeOptions = (companyId: string) =>
  queryOptions({
    queryKey: [...salesKey(companyId), "home"],
    queryFn: () => salesHome({ data: { companyId } }),
  });
export const clientsOptions = (companyId: string, q: string, page: number) =>
  queryOptions({
    queryKey: [...salesKey(companyId), "clientes", q, page],
    queryFn: () => salesClients({ data: { companyId, q, page } }),
    placeholderData: keepPreviousData,
  });
export const clientOptions = (companyId: string, id: string) =>
  queryOptions({
    queryKey: [...salesKey(companyId), "cliente", id],
    queryFn: () => salesClient({ data: { companyId, id } }),
  });
export const productsOptions = (
  companyId: string,
  cliente: string,
  q: string,
  categoria: string,
  page: number,
) =>
  queryOptions({
    queryKey: [...salesKey(companyId), "produtos", cliente, q, categoria, page],
    queryFn: () => salesProducts({ data: { companyId, cliente, q, categoria, page } }),
    placeholderData: keepPreviousData,
  });
export const pricesOptions = (
  companyId: string,
  cliente: string,
  itens: { produto_id: string; quantidade: string }[],
) =>
  queryOptions({
    queryKey: [...salesKey(companyId), "precos", cliente, itens],
    queryFn: () => salesPrices({ data: { companyId, cliente, itens } }),
    staleTime: 10_000,
  });
export const optionsOptions = (companyId: string) =>
  queryOptions({
    queryKey: [...salesKey(companyId), "opcoes"],
    queryFn: () => salesOptions({ data: { companyId } }),
    staleTime: 30_000,
  });
export const ordersOptions = (input: OrdersInput) =>
  queryOptions({
    queryKey: [...salesKey(input.companyId), "pedidos", input],
    queryFn: () => salesOrders({ data: input }),
    placeholderData: keepPreviousData,
  });
export const orderOptions = (companyId: string, id: string) =>
  queryOptions({
    queryKey: [...salesKey(companyId), "pedido", id],
    queryFn: () => salesOrder({ data: { companyId, id } }),
  });
// Lives under ["access", companyId] so the user screens refresh it with the rest of the user.
export const portfolioOptions = (companyId: string, roleId: string) =>
  queryOptions({
    queryKey: ["access", companyId, "carteira", roleId],
    queryFn: () => salesPortfolio({ data: { companyId, roleId } }),
  });
/** Company of a user allowed to open Nexo MK Vendas; null otherwise (the screen then shows the denial). */
export async function salesScope(queryClient: QueryClient) {
  const foundation = await queryClient.ensureQueryData(foundationOptions());
  return foundation.company && can(foundation.permissions, SALES_MODULE)
    ? foundation.company.id
    : null;
}
