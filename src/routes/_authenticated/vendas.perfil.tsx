import { createFileRoute } from "@tanstack/react-router";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
import { SalesProfilePage } from "@/modules/sales/profile-page";
import { SalesNotFound, SalesRouteError } from "@/modules/sales/route-error";
import { homeOptions, salesScope } from "@/modules/sales/queries";
export const Route = createFileRoute("/_authenticated/vendas/perfil")({
  loader: async ({ context }) => {
    const companyId = await salesScope(context.queryClient);
    if (companyId) await context.queryClient.ensureQueryData(homeOptions(companyId));
  },
  head: () => pageHead("Perfil | Vendas", "Dados da conta do vendedor e troca de senha."),
  pendingComponent: LoadingState,
  errorComponent: SalesRouteError,
  notFoundComponent: SalesNotFound,
  component: SalesProfilePage,
});
