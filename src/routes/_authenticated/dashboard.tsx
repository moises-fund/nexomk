import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/modules/foundation/dashboard";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => pageHead("Dashboard", "Visão geral do seu espaço de trabalho Nexo MK."),
  component: Dashboard,
});
