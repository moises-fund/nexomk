import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { OrdersListPage } from "@/modules/orders/orders-list-page";
import { OrderRouteError } from "@/modules/orders/order-links";
import { loadOrders } from "@/modules/orders/queries";
import { orderSearchSchema, type OrderSearch } from "@/modules/orders/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/pedidos/saida/")({
  validateSearch: (search: Partial<OrderSearch> & SearchSchemaInput) =>
    orderSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadOrders(context.queryClient, "saida", deps),
  head: () =>
    pageHead(
      "Pedidos de saída",
      "Pedidos de saída por empresa no Nexo MK, com itens, parcelas e status.",
    ),
  pendingComponent: LoadingState,
  errorComponent: OrderRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <OrdersListPage
      kind="saida"
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
