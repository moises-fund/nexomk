import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/cadastros/unidades")({
  head: () =>
    pageHead("Unidades de medida", "Unidades de medida no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Unidades de medida" module="unidades" />,
});
