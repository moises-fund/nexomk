import { createFileRoute } from "@tanstack/react-router";
import { AuditPage } from "@/modules/access/audit-page";
import { AccessRouteError } from "@/modules/access/access-ui";
import { loadAudit } from "@/modules/access/queries";
import { LoadingState } from "@/components/shared/states";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/administracao/auditoria")({
  loader: ({ context }) => loadAudit(context.queryClient),
  head: () => pageHead("Auditoria", "Registro das operações realizadas no Nexo MK."),
  pendingComponent: LoadingState,
  errorComponent: AccessRouteError,
  component: AuditPage,
});
