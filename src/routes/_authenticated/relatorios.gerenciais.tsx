import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { ReportGroupPage } from "@/modules/reports/report-page";
import { reportSearchSchema, type ReportSearch } from "@/modules/reports/validation";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/relatorios/gerenciais")({
  validateSearch: (search: Partial<ReportSearch> & SearchSchemaInput) =>
    reportSearchSchema.parse(search),
  head: () =>
    pageHead(
      "Relatórios gerenciais",
      "Relatórios gerenciais do Nexo MK, com filtros, totais e exportação.",
    ),
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ReportGroupPage
      group="gerenciais"
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
