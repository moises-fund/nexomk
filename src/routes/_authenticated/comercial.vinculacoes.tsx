import { createFileRoute } from "@tanstack/react-router";
import { PriceLinksPage } from "@/modules/pricing/links-page";
import { PricingRouteError } from "@/modules/pricing/pricing-ui";
import { loadLinks } from "@/modules/pricing/queries";
import { linksSearch } from "@/modules/pricing/validation";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/comercial/vinculacoes")({
  validateSearch: linksSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => loadLinks(context.queryClient, deps),
  head: () => pageHead("Vinculações de preços", "A quem cada tabela de preços se aplica no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: PricingRouteError,
  notFoundComponent: () => <div className="state-panel">Página não encontrada.</div>,
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <PriceLinksPage
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
