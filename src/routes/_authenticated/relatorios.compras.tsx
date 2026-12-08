import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { ReportGroupPage } from "@/modules/reports/report-page";
import { reportSearchSchema, type ReportSearch } from "@/modules/reports/validation";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/relatorios/compras")({
  validateSearch: (search: Partial<ReportSearch> & SearchSchemaInput) =>
    reportSearchSchema.parse(search),
  head: () =>
    pageHead(
      "Relatórios de compras",
      "Relatórios de compras do Nexo MK, com filtros, totais e exportação.",
    ),
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ReportGroupPage
      group="compras"
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
