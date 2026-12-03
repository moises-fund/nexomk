import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { TransfersPage } from "@/modules/stock/transfers-page";
import { StockRouteError } from "@/modules/stock/stock-ui";
import { loadTransfers } from "@/modules/stock/queries";
import { pageSearchSchema, type PageSearch } from "@/modules/stock/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/estoque/transferencias")({
  validateSearch: (search: Partial<PageSearch> & SearchSchemaInput) =>
    pageSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadTransfers(context.queryClient, deps.page),
  head: () => pageHead("Transferências", "Transferências entre locais de estoque no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: StockRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <TransfersPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
