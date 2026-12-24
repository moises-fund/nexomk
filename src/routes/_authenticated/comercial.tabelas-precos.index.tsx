import { createFileRoute } from "@tanstack/react-router";
import { PriceTablesPage } from "@/modules/pricing/tables-page";
import { PricingRouteError } from "@/modules/pricing/pricing-ui";
import { loadTables } from "@/modules/pricing/queries";
import { tablesSearch } from "@/modules/pricing/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/comercial/tabelas-precos/")({
  validateSearch: tablesSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadTables(context.queryClient, deps),
  head: () => pageHead("Tabelas de preços", "Tabelas de preços da empresa no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: PricingRouteError,
  notFoundComponent: () => <div className="state-panel">Página não encontrada.</div>,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <PriceTablesPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
