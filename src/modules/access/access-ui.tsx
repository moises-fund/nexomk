import { useQueryClient, useQueryErrorResetBoundary } from "@tanstack/react-query";
import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { FileWarning, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { can, type Permission } from "@/modules/foundation/navigation";
import {
  actionLabel,
  moduleGroups,
  permissionOrigin,
  sortedActions,
  type CatalogItem,
} from "./catalog";
import { accessKey } from "./queries";
export {
  ErrorList,
  Pager,
  StockDialog as AccessDialog,
  StockGate as AccessGate,
  type StockScope as AccessScope,
} from "@/modules/stock/stock-ui";
/** After an access change, the access screens and the signed-in user's own permissions reload. */
export function useAccessRefresh(companyId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: accessKey(companyId) }),
      queryClient.invalidateQueries({ queryKey: ["foundation"] }),
    ]);
}
export function AccessRouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  const { reset } = useQueryErrorResetBoundary();
  return (
    <div className="state-panel">
      <FileWarning size={30} />
      <h3>Não foi possível abrir esta página</h3>
      <p role="alert">{error instanceof Error ? error.message : "Tente novamente."}</p>
      <Button
        variant="outline"
        onClick={() => {
          reset();
          void router.invalidate();
        }}
      >
        <RotateCcw />
        Tentar novamente
      </Button>
    </div>
  );
}
export function ActiveTag({ status, feminine }: { status: string; feminine?: boolean }) {
  const active = status === "ativo";
  return (
    <span className={`status-tag ${active ? "active" : ""}`}>
      <span className="catalog-status-dot" />
      {active ? (feminine ? "Ativa" : "Ativo") : feminine ? "Inativa" : "Inativo"}
    </span>
  );
}
/** Permissions the signed-in user holds; only these may be granted or changed for others. */
export function heldIds(permissions: readonly Permission[], catalog: readonly CatalogItem[]) {
  return new Set(
    catalog.filter((item) => can(permissions, item.modulo, item.acao)).map((item) => item.id),
  );
}
const originLabels = { perfil: "Perfil", individual: "Individual", retirada: "Retirada" } as const;
/**
 * Modules with their actions as checkboxes. With `profileIds` each action shows whether it comes
 * from the profile, was granted individually or was removed individually.
 */
export function PermissionMatrix({
  catalog,
  selected,
  onChange,
  allowed,
  profileIds,
  disabled,
}: {
  catalog: readonly CatalogItem[];
  selected: ReadonlySet<string>;
  onChange?: ((next: Set<string>) => void) | undefined;
  allowed?: ReadonlySet<string> | undefined;
  profileIds?: ReadonlySet<string> | undefined;
  disabled?: boolean | undefined;
}) {
  const editable = Boolean(onChange) && !disabled;
  const mayToggle = (id: string) => editable && (!allowed || allowed.has(id));
  function setMany(ids: readonly string[], checked: boolean) {
    const next = new Set(selected);
    for (const id of ids) if (mayToggle(id)) checked ? next.add(id) : next.delete(id);
    onChange?.(next);
  }
  return (
    <div className="access-matrix">
      {moduleGroups.map((group) => {
        const modules = group.modules
          .map((module) => ({
            ...module,
            items: sortedActions(catalog.filter((item) => item.modulo === module.key)),
          }))
          .filter((module) => module.items.length);
        if (!modules.length) return null;
        return (
          <section key={group.label} className="access-group" aria-label={group.label}>
            <h3>{group.label}</h3>
            <div className="access-modules">
              {modules.map((module) => {
                const ids = module.items.map((item) => item.id);
                return (
                  <fieldset key={module.key} className="access-module">
                    <legend>{module.title}</legend>
                    {editable && ids.some(mayToggle) && (
                      <div className="access-module-actions">
                        <Button
                          variant="link"
                          type="button"
                          aria-label={`Selecionar todas de ${module.title}`}
                          onClick={() => setMany(ids, true)}
                        >
                          Selecionar todas
                        </Button>
                        <Button
                          variant="link"
                          type="button"
                          aria-label={`Remover todas de ${module.title}`}
                          onClick={() => setMany(ids, false)}
                        >
                          Remover todas
                        </Button>
                      </div>
                    )}
                    {module.items.map((item) => {
                      const origin = profileIds
                        ? permissionOrigin(item.id, profileIds, selected)
                        : "nenhuma";
                      return (
                        <label key={item.id} className="access-check">
                          <input
                            type="checkbox"
                            checked={selected.has(item.id)}
                            disabled={!mayToggle(item.id)}
                            title={
                              editable && !mayToggle(item.id)
                                ? "Você não possui esta permissão e por isso não pode alterá-la."
                                : undefined
                            }
                            onChange={(event) => setMany([item.id], event.target.checked)}
                          />
                          <span>{actionLabel(item.modulo, item.acao)}</span>
                          {origin !== "nenhuma" && (
                            <em className={`access-origin ${origin}`}>{originLabels[origin]}</em>
                          )}
                        </label>
                      );
                    })}
                  </fieldset>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
export function formatDateTime(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}
