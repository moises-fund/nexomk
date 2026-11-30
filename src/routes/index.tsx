import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/modules/auth/auth-page";
import { pageHead } from "@/modules/foundation/metadata";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => pageHead("Acesso", "Acesse sua conta no Nexo MK, seu sistema de gestão empresarial."),
  component: Index,
});

// IMPORTANT: Replace this placeholder. See ./README.md for routing conventions.
function Index() {
  return <AuthPage />;
}
