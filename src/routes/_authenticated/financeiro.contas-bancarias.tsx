import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { AccountsPage } from "@/modules/finance/accounts-page";
import { FinanceRouteError } from "@/modules/finance/finance-ui";
import { loadAccounts } from "@/modules/finance/queries";
import { statementSearchSchema, type StatementSearch } from "@/modules/finance/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/financeiro/contas-bancarias")({
  validateSearch: (search: Partial<StatementSearch> & SearchSchemaInput) =>
    statementSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadAccounts(context.queryClient),
  head: () =>
    pageHead("Contas bancárias — Financeiro", "Saldos e extrato das contas bancárias no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: FinanceRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <AccountsPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
