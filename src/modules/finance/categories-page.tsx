import { useState } from "react";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FolderOpen, LoaderCircle, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { can } from "@/modules/foundation/navigation";
import { categoryDescendants, categoryTree } from "./calc";
import { categoryTypeLabels, categoryTypes, type CategoryType } from "./config";
import { saveCategory, type financeCategories } from "./finance.functions";
import {
  CategorySelect,
  ErrorList,
  FinanceDialog,
  FinanceGate,
  issueMap,
  useFinanceRefresh,
  type FinanceScope,
} from "./finance-ui";
import { categoriesOptions } from "./queries";
import { categorySchema } from "./validation";
type Category = Awaited<ReturnType<typeof financeCategories>>[number];
type Draft = { category: Category | null; tipo: CategoryType; parent: string };
export function FinanceCategoriesPage() {
  return (
    <FinanceGate module="categorias-financeiras">
      {(scope) => <Categories key={scope.companyId} {...scope} />}
    </FinanceGate>
  );
}
function Categories({ companyId, permissions }: FinanceScope) {
  const { data } = useSuspenseQuery(categoriesOptions(companyId));
  const [draft, setDraft] = useState<Draft | null>(null);
  const canCreate = can(permissions, "categorias-financeiras", "criar");
  const canEdit = can(permissions, "categorias-financeiras", "editar");
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Financeiro</div>
          <h1>Categorias financeiras</h1>
          <p>Receitas, despesas e transferências organizadas em níveis.</p>
        </div>
        {canCreate && (
          <Button onClick={() => setDraft({ category: null, tipo: "despesa", parent: "" })}>
            <Plus />
            Nova categoria
          </Button>
        )}
      </div>
      <div className="fin-groups">
        {categoryTypes.map((type) => {
          const tree = categoryTree(data.filter((item) => item.tipo === type));
          return (
            <section key={type} className="fin-group" aria-label={categoryTypeLabels[type]}>
              <header>
                <h2>{categoryTypeLabels[type]}</h2>
                {canCreate && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Nova categoria em ${categoryTypeLabels[type]}`}
                    onClick={() => setDraft({ category: null, tipo: type, parent: "" })}
                  >
                    <Plus />
                    Adicionar
                  </Button>
                )}
              </header>
              {tree.length ? (
                <ul className="fin-tree">
                  {tree.map((item) => (
                    <li key={item.id} style={{ paddingLeft: `${item.depth * 20}px` }}>
                      <span className={item.status === "ativo" ? undefined : "fin-muted"}>
                        {item.nome}
                        {item.status === "ativo" ? "" : " (inativa)"}
                        {item.investimento && <em className="fin-flag">Investimento</em>}
                      </span>
                      <span className="catalog-row-actions">
                        {canCreate && (
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Adicionar subcategoria"
                            aria-label={`Adicionar subcategoria em ${item.nome}`}
                            onClick={() =>
                              setDraft({ category: null, tipo: type, parent: item.id })
                            }
                          >
                            <Plus />
                          </Button>
                        )}
                        {canEdit && (
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Editar"
                            aria-label={`Editar ${item.nome}`}
                            onClick={() =>
                              setDraft({
                                category: item,
                                tipo: type,
                                parent: item.categoria_pai_id ?? "",
                              })
                            }
                          >
                            <Pencil />
                          </Button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="catalog-empty">
                  <FolderOpen size={28} />
                  <p>Nenhuma categoria.</p>
                </div>
              )}
            </section>
          );
        })}
      </div>
      {draft && (
        <CategoryEditor
          key={draft.category?.id ?? `${draft.tipo}-${draft.parent}`}
          companyId={companyId}
          draft={draft}
          all={data}
          onClose={() => setDraft(null)}
        />
      )}
    </>
  );
}
function CategoryEditor({
  companyId,
  draft,
  all,
  onClose,
}: {
  companyId: string;
  draft: Draft;
  all: readonly Category[];
  onClose: () => void;
}) {
  const refresh = useFinanceRefresh(companyId);
  const [name, setName] = useState(draft.category?.nome ?? "");
  const [type, setType] = useState<CategoryType>(draft.tipo);
  const [parent, setParent] = useState(draft.parent);
  const [description, setDescription] = useState(draft.category?.descricao ?? "");
  const [status, setStatus] = useState(draft.category?.status ?? "ativo");
  const [investment, setInvestment] = useState(draft.category?.investimento ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useServerFn(saveCategory);
  const saving = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await refresh();
      toast.success("Categoria salva.");
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });
  const busy = saving.isPending;
  function submit() {
    const parsed = categorySchema.safeParse({
      companyId,
      id: draft.category?.id ?? null,
      nome: name,
      tipo: type,
      categoria_pai_id: parent,
      descricao: description,
      status,
      investimento: type === "despesa" && investment,
    });
    if (!parsed.success) {
      setErrors(issueMap(parsed.error.issues));
      return;
    }
    setErrors({});
    saving.mutate({ data: parsed.data });
  }
  return (
    <FinanceDialog
      title={draft.category ? "Editar categoria" : "Nova categoria financeira"}
      description="A categoria superior precisa ser do mesmo tipo."
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            {busy && <LoaderCircle className="animate-spin" />}
            Salvar
          </Button>
        </>
      }
    >
      <section className="catalog-form-section">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="fin-category-name">Nome</label>
            <input
              id="fin-category-name"
              maxLength={100}
              value={name}
              disabled={busy}
              aria-invalid={!!errors["nome"]}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="fin-category-type">Tipo</label>
            <select
              id="fin-category-type"
              value={type}
              disabled={busy || !!draft.category}
              onChange={(e) => {
                setType(e.target.value as CategoryType);
                setParent("");
              }}
            >
              {categoryTypes.map((option) => (
                <option key={option} value={option}>
                  {categoryTypeLabels[option]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="fin-category-parent">Categoria superior (opcional)</label>
            <CategorySelect
              companyId={companyId}
              id="fin-category-parent"
              type={type}
              value={parent}
              emptyLabel="Nenhuma (nível principal)"
              disabled={busy}
              {...(draft.category ? { exclude: categoryDescendants(all, draft.category.id) } : {})}
              onChange={setParent}
            />
          </div>
          <div className="field">
            <label htmlFor="fin-category-status">Status</label>
            <select
              id="fin-category-status"
              value={status}
              disabled={busy}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="ativo">Ativa</option>
              <option value="inativo">Inativa</option>
            </select>
          </div>
          {type === "despesa" && (
            <label className="fin-check catalog-field-wide">
              <input
                type="checkbox"
                checked={investment}
                disabled={busy}
                onChange={(e) => setInvestment(e.target.checked)}
              />
              <span>
                Investimento
                <small>
                  No Balanço Financeiro, os pagamentos desta categoria e das subcategorias dela
                  aparecem em Investimentos, fora das despesas.
                </small>
              </span>
            </label>
          )}
          <div className="field catalog-field-wide">
            <label htmlFor="fin-category-description">Descrição (opcional)</label>
            <textarea
              id="fin-category-description"
              rows={2}
              maxLength={500}
              value={description}
              disabled={busy}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        <ErrorList errors={errors} />
      </section>
    </FinanceDialog>
  );
}
