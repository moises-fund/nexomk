import { createFileRoute } from "@tanstack/react-router";
import { ModulePage } from "@/modules/foundation/module-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/administracao/empresa")({
  head: () => pageHead("Empresa", "Empresa no ambiente de gestão empresarial Nexo MK."),
  component: () => <ModulePage title="Empresa" module="empresa" />,
});
