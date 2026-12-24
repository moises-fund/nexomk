import { createFileRoute } from "@tanstack/react-router";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
import { SalesOrderPage } from "@/modules/sales/orders-page";
import { SalesNotFound, SalesRouteError } from "@/modules/sales/route-error";
import { orderOptions, salesScope } from "@/modules/sales/queries";
export const Route = createFileRoute("/_authenticated/vendas/pedidos/$id")({
  loader: async ({ context, params }) => {
    const companyId = await salesScope(context.queryClient);
    if (companyId) await context.queryClient.ensureQueryData(orderOptions(companyId, params.id));
  },
  head: () => pageHead("Pedido | Vendas", "Itens, valores, pagamento e andamento do pedido."),
  pendingComponent: LoadingState,
  errorComponent: SalesRouteError,
  notFoundComponent: SalesNotFound,
  component: Page,
});
function Page() {
  const { id } = Route.useParams();
  return <SalesOrderPage id={id} />;
}
