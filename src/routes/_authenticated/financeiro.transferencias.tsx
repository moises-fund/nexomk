import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { FinanceTransfersPage } from "@/modules/finance/transfers-page";
import { FinanceRouteError } from "@/modules/finance/finance-ui";
import { loadFinanceTransfers } from "@/modules/finance/queries";
import { pageSearchSchema, type PageSearch } from "@/modules/finance/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/financeiro/transferencias")({
  validateSearch: (search: Partial<PageSearch> & SearchSchemaInput) =>
    pageSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadFinanceTransfers(context.queryClient, deps.page),
  head: () =>
    pageHead("Transferências entre contas", "Transferências entre contas bancárias no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: FinanceRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <FinanceTransfersPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
