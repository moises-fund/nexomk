import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/relatorios/estoque")({
  head: () => pageHead("Estoque", "Estoque no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Estoque" module="relatorios-estoque" />,
});
