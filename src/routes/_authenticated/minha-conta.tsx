import { createFileRoute } from "@tanstack/react-router";
import { AccountPage } from "@/modules/auth/account-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/minha-conta")({
  head: () => pageHead("Minha conta", "Gerencie seu perfil e sua senha no Nexo MK."),
  component: AccountPage,
});
