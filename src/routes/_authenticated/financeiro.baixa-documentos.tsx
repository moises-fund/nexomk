import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/financeiro/baixa-documentos")({
  head: () =>
    pageHead(
      "Baixa de documentos",
      "Baixa de documentos no ambiente de gestão empresarial Nexo MK.",
    ),
  component: () => <ModulePage title="Baixa de documentos" module="baixa-documentos" />,
});
