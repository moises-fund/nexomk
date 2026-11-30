import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/estoque/inventario")({
  head: () => pageHead("Inventário", "Inventário no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Inventário" module="inventario" />,
});
