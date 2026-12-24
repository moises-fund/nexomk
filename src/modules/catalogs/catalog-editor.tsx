import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Save, LoaderCircle, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { catalogs, type CatalogKind, type CatalogRow, type Field } from "./config";
import { saveSchema } from "./validation";
import { saveCatalog } from "./catalogs.functions";
import { RelationPicker } from "./relation-picker";
import { useSettings } from "@/modules/settings/appearance";
import { ClientPriceInfo } from "@/modules/pricing/client-price";
export type EditorState = { mode: "new" | "edit" | "view"; row: CatalogRow | null };
export function CatalogEditor({
  kind,
  companyId,
  state,
  onClose,
  canEdit,
  canOpenPrices = false,
}: {
  kind: CatalogKind;
  companyId: string;
  state: EditorState;
  onClose: () => void;
  canEdit: boolean;
  /** The user may open the price tables from the customer. */
  canOpenPrices?: boolean;
}) {
  const config = catalogs[kind];
  const stock = useSettings().estoque;
  // New products start with the company's default stock limits.
  const preset: Record<string, number> =
    kind === "produtos" && !state.row
      ? { estoque_minimo: stock.estoque_minimo_padrao, estoque_maximo: stock.estoque_maximo_padrao }
      : {};
  const [mode, setMode] = useState(state.mode);
  const [values, setValues] = useState<Record<string, string | number | boolean | null>>(() =>
    Object.fromEntries(
      config.fields.map((f) => [f.key, state.row?.[f.key] ?? preset[f.key] ?? config.defaults[f.key] ?? ""]),
    ),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const client = useQueryClient();
  const save = useServerFn(saveCatalog);
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["catalogs", companyId] }),
        client.invalidateQueries({ queryKey: ["catalog-options", companyId] }),
        client.invalidateQueries({ queryKey: ["admin", companyId, "auditoria"] }),
      ]);
      toast.success(
        mode === "new" ? "Cadastro criado com sucesso." : "Alterações salvas com sucesso.",
      );
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });
  const readOnly = mode === "view";
  const disabled = readOnly || mutation.isPending;
  const groups: { title: string; fields: Field[] }[] = [];
  for (const field of config.fields) {
    if (field.group || !groups.length)
      groups.push({ title: field.group ?? "Informações", fields: [] });
    groups.at(-1)?.fields.push(field);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = saveSchema.safeParse({ companyId, kind, id: state.row?.id ?? null, values });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path.at(-1))] = issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    mutation.mutate({ data: parsed.data });
  }
  const setValue = (key: string, value: string | number | boolean | null) =>
    setValues((prev) => ({ ...prev, [key]: value }));
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose();
      }}
    >
      <DialogContent className="catalog-dialog">
        <DialogHeader>
          <DialogTitle>
            {mode === "new"
              ? `Cadastrar ${config.singular}`
              : mode === "edit"
                ? `Editar ${config.singular}`
                : `Visualizar ${config.singular}`}
          </DialogTitle>
          <DialogDescription>
            {state.row ? String(state.row[config.primary]) : config.title}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="catalog-editor-form">
          <div className="catalog-editor-body">
            {groups.map((group) => (
              <section className="catalog-form-section" key={group.title}>
                <h2>{group.title}</h2>
                <div className="form-grid">
                  {group.fields.map((field) => {
                    const id = `catalog-${field.key}`;
                    const fieldError = errors[field.key];
                    const type = field.type ?? "text";
                    const fallbackKey =
                      field.key === "categoria_pai_id"
                        ? "categoria_pai_nome"
                        : field.key === "categoria_id"
                          ? "categoria_nome"
                          : "unidade_nome";
                    return (
                      <div
                        className={`field ${type === "textarea" || type === "switch" ? "catalog-field-wide" : ""}`}
                        key={field.key}
                      >
                        <label htmlFor={id}>
                          {field.label}
                          {field.required ? " *" : ""}
                        </label>
                        {type === "relation" && field.relation ? (
                          <RelationPicker
                            id={id}
                            companyId={companyId}
                            kind={field.relation}
                            value={
                              typeof values[field.key] === "string"
                                ? String(values[field.key]) || null
                                : null
                            }
                            onChange={(v) => setValue(field.key, v)}
                            label={field.label}
                            disabled={disabled}
                            exclude={kind === "categorias" ? (state.row?.id ?? null) : null}
                            fallback={String(state.row?.[fallbackKey] ?? "")}
                          />
                        ) : type === "switch" ? (
                          <Switch
                            id={id}
                            checked={values[field.key] === true}
                            onCheckedChange={(v) => setValue(field.key, v)}
                            disabled={disabled}
                          />
                        ) : type === "select" ? (
                          <select
                            id={id}
                            value={String(values[field.key] ?? "")}
                            onChange={(e) => setValue(field.key, e.target.value)}
                            disabled={disabled}
                            aria-invalid={!!fieldError}
                            aria-describedby={fieldError ? `${id}-error` : undefined}
                          >
                            {field.options?.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        ) : type === "textarea" ? (
                          <textarea
                            id={id}
                            rows={3}
                            value={String(values[field.key] ?? "")}
                            maxLength={field.max}
                            disabled={disabled}
                            onChange={(e) => setValue(field.key, e.target.value)}
                            aria-invalid={!!fieldError}
                          />
                        ) : (
                          <input
                            id={id}
                            type={type}
                            value={String(values[field.key] ?? "")}
                            maxLength={field.max}
                            step={field.step}
                            placeholder={field.placeholder}
                            required={field.required}
                            disabled={disabled}
                            onChange={(e) => setValue(field.key, e.target.value)}
                            aria-invalid={!!fieldError}
                            aria-describedby={fieldError ? `${id}-error` : undefined}
                          />
                        )}
                        {fieldError && (
                          <span id={`${id}-error`} className="catalog-field-error" role="alert">
                            {fieldError}
                          </span>
                        )}
                        {field.hint && !fieldError && (
                          <span className="order-hint">{field.hint}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
            {kind === "clientes" && state.row && (
              <ClientPriceInfo companyId={companyId} clientId={state.row.id} canOpen={canOpenPrices} />
            )}
          </div>
          <div className="catalog-editor-footer">
            {mutation.isError && (
              <p className="error-message" role="alert">
                {mutation.error.message}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={mutation.isPending}
                onClick={onClose}
              >
                {readOnly ? "Fechar" : "Cancelar"}
              </Button>
              {readOnly ? (
                canEdit && (
                  <Button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault();
                      setMode("edit");
                    }}
                  >
                    <Pencil />
                    Editar
                  </Button>
                )
              ) : (
                <Button disabled={mutation.isPending} type="submit">
                  {mutation.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}Salvar
                </Button>
              )}
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
