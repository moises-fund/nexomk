import { createFileRoute } from "@tanstack/react-router";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
import { SalesNewOrderPage } from "@/modules/sales/new-order-page";
import { SalesNotFound, SalesRouteError } from "@/modules/sales/route-error";
import { homeOptions, optionsOptions, salesScope } from "@/modules/sales/queries";
import { newOrderSearch } from "@/modules/sales/validation";
export const Route = createFileRoute("/_authenticated/vendas/novo")({
  validateSearch: newOrderSearch,
  loader: async ({ context }) => {
    const companyId = await salesScope(context.queryClient);
    if (companyId)
      await Promise.all([
        context.queryClient.ensureQueryData(homeOptions(companyId)),
        context.queryClient.ensureQueryData(optionsOptions(companyId)),
      ]);
  },
  head: () => pageHead("Novo pedido | Vendas", "Lançamento de pedido pelo Nexo MK Vendas."),
  pendingComponent: LoadingState,
  errorComponent: SalesRouteError,
  notFoundComponent: SalesNotFound,
  component: Page,
});
function Page() {
  const { cliente } = Route.useSearch();
  return <SalesNewOrderPage clientId={/^[0-9a-f-]{36}$/i.test(cliente ?? "") ? (cliente ?? "") : ""} />;
}
