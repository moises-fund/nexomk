import { createFileRoute } from "@tanstack/react-router";
import { PriceHistoryPage } from "@/modules/pricing/history-page";
import { PricingRouteError } from "@/modules/pricing/pricing-ui";
import { loadHistory } from "@/modules/pricing/queries";
import { historySearch } from "@/modules/pricing/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/comercial/historico-precos")({
  validateSearch: historySearch,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadHistory(context.queryClient, deps),
  head: () => pageHead("Histórico de preços", "Alterações nas tabelas de preços no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: PricingRouteError,
  notFoundComponent: () => <div className="state-panel">Página não encontrada.</div>,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <PriceHistoryPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
