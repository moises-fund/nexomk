import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { ReportsHome } from "@/modules/reports/reports-home";
import { homeSearchSchema, type HomeSearch } from "@/modules/reports/validation";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/relatorios/painel")({
  validateSearch: (search: Partial<HomeSearch> & SearchSchemaInput) =>
    homeSearchSchema.parse(search),
  head: () =>
    pageHead("Painel de relatórios", "Indicadores e gráficos gerenciais do Nexo MK por período."),
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ReportsHome
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
