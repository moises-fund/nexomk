import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/modules/auth/auth-page";
import { safeRedirect } from "@/modules/foundation/navigation";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/auth")({
  head: () => pageHead("Login", "Entre com segurança no seu ambiente Nexo MK."),
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: safeRedirect(search["redirect"]),
  }),
  component: Auth,
});
function Auth() {
  const { redirect } = Route.useSearch();
  return <AuthPage redirect={redirect} />;
}
