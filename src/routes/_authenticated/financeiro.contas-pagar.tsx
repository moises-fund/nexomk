import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { TitlesPage } from "@/modules/finance/titles-page";
import { FinanceRouteError } from "@/modules/finance/finance-ui";
import { loadTitles } from "@/modules/finance/queries";
import { titlesSearchSchema, type TitlesSearch } from "@/modules/finance/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/financeiro/contas-pagar")({
  validateSearch: (search: Partial<TitlesSearch> & SearchSchemaInput) =>
    titlesSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadTitles(context.queryClient, "pagar", deps),
  head: () => pageHead("Contas a pagar", "Contas a pagar, parcelas e baixas no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: FinanceRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <TitlesPage
      kind="pagar"
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
