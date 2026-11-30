import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/cadastros/formas-pagamento")({
  head: () =>
    pageHead(
      "Formas de pagamento",
      "Formas de pagamento no ambiente de gestão empresarial Nexo MK.",
    ),
  component: () => <ModulePage title="Formas de pagamento" module="formas-pagamento" />,
});
