import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/modules/settings/settings-page";
import { pageHead } from "@/modules/foundation/metadata";
export const Route = createFileRoute("/_authenticated/administracao/configuracoes")({
  validateSearch: (search: Record<string, unknown>): { s?: string } =>
    typeof search["s"] === "string" && /^[a-z]{1,20}$/.test(search["s"]) ? { s: search["s"] } : {},
  head: () => pageHead("Configurações", "Regras operacionais e administrativas da empresa no Nexo MK."),
  component: Page,
});
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <SettingsPage
      section={search.s ?? "geral"}
      onSection={(s) => void navigate({ to: ".", search: { s }, replace: true })}
    />
  );
}
