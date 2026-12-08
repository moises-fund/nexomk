import { queryOptions, type QueryClient } from "@tanstack/react-query";
import {
  getOrder,
  getOrderTrace,
  listOrders,
  orderStockAvailable,
  paymentMethods,
} from "./orders.functions";
import { orderMeta, type OrderKind } from "./config";
import { orderSearchSchema, type OrderListInput, type OrderSearch } from "./validation";
import { foundationOptions } from "@/modules/foundation/queries";
import { can } from "@/modules/foundation/navigation";
export const defaultOrderSearch = orderSearchSchema.parse({});
export const orderListOptions = (input: OrderListInput) =>
  queryOptions({
    queryKey: ["orders", input.companyId, input.kind, "list", input],
    queryFn: () => listOrders({ data: input }),
  });
export const orderDetailOptions = (companyId: string, kind: OrderKind, id: string) =>
  queryOptions({
    queryKey: ["orders", companyId, kind, "detail", id],
    queryFn: () => getOrder({ data: { companyId, kind, id } }),
  });
// Lives under ["orders", companyId] so every order, stock or finance write refreshes it.
export const orderTraceOptions = (companyId: string, kind: OrderKind, id: string) =>
  queryOptions({
    queryKey: ["orders", companyId, kind, "trace", id],
    queryFn: () => getOrderTrace({ data: { companyId, kind, id } }),
  });
// Lives under ["stock", companyId] so every stock write refreshes it.
export const orderStockOptions = (companyId: string, kind: OrderKind, produtos: string[]) =>
  queryOptions({
    queryKey: ["stock", companyId, "order-available", kind, produtos],
    queryFn: () => orderStockAvailable({ data: { companyId, kind, produtos } }),
    staleTime: 10_000,
  });
export const paymentMethodOptions = (companyId: string) =>
  queryOptions({
    queryKey: ["catalog-options", companyId, "formas-pagamento-ativas"],
    queryFn: () => paymentMethods({ data: { companyId } }),
    staleTime: 30_000,
  });
export async function loadOrders(queryClient: QueryClient, kind: OrderKind, search: OrderSearch) {
  const foundation = await queryClient.ensureQueryData(foundationOptions());
  if (foundation.company && can(foundation.permissions, orderMeta[kind].module))
    await queryClient.ensureQueryData(
      orderListOptions({ ...search, kind, companyId: foundation.company.id }),
    );
}
export async function loadOrder(queryClient: QueryClient, kind: OrderKind, id: string) {
  const foundation = await queryClient.ensureQueryData(foundationOptions());
  if (id !== "novo" && foundation.company && can(foundation.permissions, orderMeta[kind].module))
    await queryClient.ensureQueryData(orderDetailOptions(foundation.company.id, kind, id));
}
