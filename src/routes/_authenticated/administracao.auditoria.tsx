import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/administracao/auditoria")({
  head: () => pageHead("Auditoria", "Auditoria no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Auditoria" module="auditoria" />,
});
