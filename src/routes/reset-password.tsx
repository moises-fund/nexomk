import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/modules/auth/auth-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/reset-password")({
  head: () => pageHead("Recuperação de senha", "Redefina sua senha de acesso ao Nexo MK."),
  component: () => <AuthPage recovery />,
});
