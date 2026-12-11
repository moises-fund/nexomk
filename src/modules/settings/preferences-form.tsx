import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { foundationOptions } from "@/modules/foundation/queries";
import { dashboardBlocks, type Preferences } from "./config";
import { savePreferences } from "./settings.functions";
/** Personal look of the workspace; it is stored with the user's own profile and affects nobody else. */
export function PreferencesForm() {
  const { data } = useSuspenseQuery(foundationOptions());
  const queryClient = useQueryClient();
  const save = useServerFn(savePreferences);
  const [draft, setDraft] = useState<Preferences>(data.preferences);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(data.preferences);
  async function submit() {
    setBusy(true);
    try {
      await save({ data: draft });
      await queryClient.invalidateQueries({ queryKey: ["foundation"] });
      toast.success("Preferências salvas.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }
  const toggle = (block: Preferences["dashboard_ocultos"][number]) =>
    setDraft({
      ...draft,
      dashboard_ocultos: draft.dashboard_ocultos.includes(block)
        ? draft.dashboard_ocultos.filter((item) => item !== block)
        : [...draft.dashboard_ocultos, block],
    });
  return (
    <section className="form-section">
      <h2>Suas preferências</h2>
      <p className="settings-note">Valem somente para o seu usuário, em qualquer computador.</p>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="pref-theme">Tema</label>
          <select
            id="pref-theme"
            value={draft.tema}
            onChange={(e) => setDraft({ ...draft, tema: e.target.value as Preferences["tema"] })}
          >
            <option value="claro">Claro</option>
            <option value="escuro">Escuro</option>
            <option value="sistema">Seguir o computador</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="pref-density">Densidade da interface</label>
          <select
            id="pref-density"
            value={draft.densidade}
            onChange={(e) =>
              setDraft({ ...draft, densidade: e.target.value as Preferences["densidade"] })
            }
          >
            <option value="confortavel">Confortável</option>
            <option value="compacta">Compacta</option>
          </select>
        </div>
      </div>
      <fieldset className="settings-checks">
        <legend>Informações exibidas no dashboard</legend>
        {dashboardBlocks.map((block) => (
          <label key={block.value}>
            <input
              type="checkbox"
              checked={!draft.dashboard_ocultos.includes(block.value)}
              onChange={() => toggle(block.value)}
            />
            <span>{block.label}</span>
          </label>
        ))}
      </fieldset>
      <div className="form-actions">
        {dirty && <span className="settings-pending">Alterações pendentes</span>}
        <Button type="button" disabled={busy || !dirty} onClick={() => void submit()}>
          <Save />
          Salvar preferências
        </Button>
      </div>
    </section>
  );
}
