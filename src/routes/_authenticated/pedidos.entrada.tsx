import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/pedidos/entrada")({
  head: () =>
    pageHead("Pedidos de entrada", "Pedidos de entrada no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Pedidos de entrada" module="pedidos-entrada" />,
});
