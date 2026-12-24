import { createFileRoute } from "@tanstack/react-router";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
import { SalesHomePage } from "@/modules/sales/home-page";
import { SalesNotFound, SalesRouteError } from "@/modules/sales/route-error";
import { homeOptions, salesScope } from "@/modules/sales/queries";
export const Route = createFileRoute("/_authenticated/vendas/")({
  loader: async ({ context }) => {
    const companyId = await salesScope(context.queryClient);
    if (companyId) await context.queryClient.ensureQueryData(homeOptions(companyId));
  },
  head: () =>
    pageHead("Nexo MK Vendas", "Painel do vendedor no Nexo MK: pedidos do mês e pedidos recentes."),
  pendingComponent: LoadingState,
  errorComponent: SalesRouteError,
  notFoundComponent: SalesNotFound,
  component: SalesHomePage,
});
