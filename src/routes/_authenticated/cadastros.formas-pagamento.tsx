import { createFileRoute } from "@tanstack/react-router";
import { CatalogPage, CatalogRouteError } from "@/modules/catalogs/catalog-page";
import { listSearchSchema, loadCatalog } from "@/modules/catalogs/queries";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/cadastros/formas-pagamento")({
  validateSearch: (search) => listSearchSchema.parse(search),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadCatalog(context.queryClient, "formas-pagamento", deps),
  head: () =>
    pageHead("Formas de pagamento", "Cadastro de formas de pagamento por empresa no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: CatalogRouteError,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <CatalogPage
      kind="formas-pagamento"
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
