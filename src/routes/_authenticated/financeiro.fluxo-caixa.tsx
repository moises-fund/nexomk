import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { CashFlowPage } from "@/modules/finance/cash-flow-page";
import { FinanceRouteError } from "@/modules/finance/finance-ui";
import { loadCashFlow } from "@/modules/finance/queries";
import { cashFlowSearchSchema, type CashFlowSearch } from "@/modules/finance/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/financeiro/fluxo-caixa")({
  validateSearch: (search: Partial<CashFlowSearch> & SearchSchemaInput) =>
    cashFlowSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadCashFlow(context.queryClient, deps),
  head: () => pageHead("Fluxo de caixa", "Fluxo de caixa realizado e previsto no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: FinanceRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <CashFlowPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
