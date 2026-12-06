import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { ReconciliationPage } from "@/modules/finance/reconciliation-page";
import { FinanceRouteError } from "@/modules/finance/finance-ui";
import { loadReconciliation } from "@/modules/finance/queries";
import {
  reconciliationSearchSchema,
  type ReconciliationSearch,
} from "@/modules/finance/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/financeiro/conciliacao")({
  validateSearch: (search: Partial<ReconciliationSearch> & SearchSchemaInput) =>
    reconciliationSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadReconciliation(context.queryClient, deps),
  head: () =>
    pageHead(
      "Conciliação bancária",
      "Importação de extratos bancários e conciliação com os movimentos do financeiro no Nexo MK.",
    ),
  pendingComponent: LoadingState,
  errorComponent: FinanceRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ReconciliationPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
