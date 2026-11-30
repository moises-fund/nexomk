import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/relatorios/compras")({
  head: () => pageHead("Compras", "Compras no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Compras" module="relatorios-compras" />,
});
