import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/cadastros/clientes")({
  head: () => pageHead("Clientes", "Clientes no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Clientes" module="clientes" />,
});
