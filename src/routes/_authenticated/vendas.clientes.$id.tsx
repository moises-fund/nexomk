import { createFileRoute } from "@tanstack/react-router";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
import { SalesClientPage } from "@/modules/sales/clients-page";
import { SalesNotFound, SalesRouteError } from "@/modules/sales/route-error";
import { clientOptions, salesScope } from "@/modules/sales/queries";
export const Route = createFileRoute("/_authenticated/vendas/clientes/$id")({
  loader: async ({ context, params }) => {
    const companyId = await salesScope(context.queryClient);
    if (companyId) await context.queryClient.ensureQueryData(clientOptions(companyId, params.id));
  },
  head: () => pageHead("Cliente | Vendas", "Dados e histórico de pedidos do cliente."),
  pendingComponent: LoadingState,
  errorComponent: SalesRouteError,
  notFoundComponent: SalesNotFound,
  component: Page,
});
function Page() {
  const { id } = Route.useParams();
  return <SalesClientPage id={id} />;
}
