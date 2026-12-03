import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { OrdersListPage } from "@/modules/orders/orders-list-page";
import { OrderRouteError } from "@/modules/orders/order-links";
import { loadOrders } from "@/modules/orders/queries";
import { orderSearchSchema, type OrderSearch } from "@/modules/orders/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/pedidos/entrada/")({
  validateSearch: (search: Partial<OrderSearch> & SearchSchemaInput) =>
    orderSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadOrders(context.queryClient, "entrada", deps),
  head: () =>
    pageHead(
      "Pedidos de entrada",
      "Pedidos de entrada por empresa no Nexo MK, com itens, parcelas e status.",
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
      kind="entrada"
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
