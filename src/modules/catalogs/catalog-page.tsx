import { useEffect, useState } from "react";
import {
  useMutation,
  useSuspenseQuery,
  useQueryClient,
  useQueryErrorResetBoundary,
} from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import {
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  X,
  FolderOpen,
  LoaderCircle,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { foundationOptions } from "@/modules/foundation/queries";
import { can } from "@/modules/foundation/navigation";
import { CompanyPage } from "@/modules/foundation/company-page";
import { AccessDenied } from "@/components/shared/states";
import { catalogs, displayValue, type CatalogKind, type CatalogRow } from "./config";
import { catalogListOptions, defaultSearch, type CatalogSearch } from "./queries";
import { searchText } from "./validation";
import { deleteCatalog } from "./catalogs.functions";
import { CatalogEditor, type EditorState } from "./catalog-editor";
import { RelationPicker } from "./relation-picker";
export function CatalogPage({
  kind,
  search,
  onSearch,
}: {
  kind: CatalogKind;
  search: CatalogSearch;
  onSearch: (next: CatalogSearch) => void;
}) {
  const { data } = useSuspenseQuery(foundationOptions());
  if (!data.company) return <CompanyPage />;
  if (!can(data.permissions, kind)) return <AccessDenied />;
  return (
    <CatalogList
      key={data.company.id}
      kind={kind}
      companyId={data.company.id}
      search={search}
      onSearch={onSearch}
      permissions={data.permissions}
    />
  );
}
function CatalogList({
  kind,
  companyId,
  search,
  onSearch,
  permissions,
}: {
  kind: CatalogKind;
  companyId: string;
  search: CatalogSearch;
  onSearch: (next: CatalogSearch) => void;
  permissions: { modulo: string; acao: string }[];
}) {
  const config = catalogs[kind];
  const { data, isFetching } = useSuspenseQuery(catalogListOptions({ ...search, kind, companyId }));
  const [text, setText] = useState(search.q);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [deleting, setDeleting] = useState<CatalogRow | null>(null);
  const client = useQueryClient();
  const remove = useServerFn(deleteCatalog);
  const mutation = useMutation({
    mutationFn: remove,
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["catalogs", companyId] }),
        client.invalidateQueries({ queryKey: ["catalog-options", companyId] }),
        client.invalidateQueries({ queryKey: ["admin", companyId, "auditoria"] }),
      ]);
      setDeleting(null);
      toast.success("Registro excluído com sucesso.");
    },
    onError: (error) => toast.error(error.message),
  });
  const validSearch = searchText.safeParse(text);
  useEffect(() => setText(search.q), [search.q]);
  useEffect(() => {
    if (text.trim() === search.q || !searchText.safeParse(text).success) return;
    const timer = setTimeout(() => onSearch({ ...search, q: text.trim(), page: 1 }), 300);
    return () => clearTimeout(timer);
  }, [text, search, onSearch]);
  const pages = Math.max(1, Math.ceil(data.total / search.pageSize));
  useEffect(() => {
    if (search.page > pages) onSearch({ ...search, page: pages });
  }, [search, pages, onSearch]);
  const editAllowed = can(permissions, kind, "editar");
  const createAllowed = can(permissions, kind, "criar");
  const deleteAllowed = can(permissions, kind, "excluir");
  const update = (values: Partial<CatalogSearch>) => onSearch({ ...search, ...values, page: 1 });
  const sortBy = (key: string) =>
    update({
      sort: key,
      direction:
        (search.sort || config.primary) === key && search.direction === "asc" ? "desc" : "asc",
    });
  const sortable = (key: string) =>
    config.fields.some((f) => f.key === key && f.type !== "relation");
  const filtered = !!search.q || search.status !== "todos" || !!search.filter;
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Cadastros</div>
          <h1>{config.title}</h1>
          <p>
            {data.total} {data.total === 1 ? "registro" : "registros"}
          </p>
        </div>
        {createAllowed && (
          <Button onClick={() => setEditor({ mode: "new", row: null })}>
            <Plus />
            Novo cadastro
          </Button>
        )}
      </div>
      <div className="catalog-toolbar">
        <div className="catalog-search-block">
          <label className="catalog-search">
            <Search size={17} />
            <input
              aria-label={`Pesquisar ${config.title.toLowerCase()}`}
              placeholder={
                kind === "produtos"
                  ? "Descrição, código ou código de barras..."
                  : kind === "clientes" || kind === "fornecedores"
                    ? "Nome ou CPF / CNPJ..."
                    : "Pesquisar..."
              }
              value={text}
              maxLength={100}
              onChange={(e) => setText(e.target.value)}
            />
            {text && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Limpar pesquisa"
                title="Limpar pesquisa"
                onClick={() => {
                  setText("");
                  update({ q: "" });
                }}
              >
                <X />
              </Button>
            )}
          </label>
          {!validSearch.success && (
            <p role="alert" className="catalog-field-error">
              {validSearch.error.issues[0]?.message}
            </p>
          )}
        </div>
        <div className="field catalog-filter">
          <label htmlFor="catalog-status-filter">Status</label>
          <select
            id="catalog-status-filter"
            value={search.status}
            onChange={(e) => update({ status: e.target.value as CatalogSearch["status"] })}
          >
            <option value="todos">Todos</option>
            <option value="ativo">Ativos</option>
            <option value="inativo">Inativos</option>
          </select>
        </div>
        {config.filter && (
          <div className="field catalog-filter">
            <label htmlFor="catalog-type-filter">{config.filter.label}</label>
            {config.filter.relation ? (
              <RelationPicker
                id="catalog-type-filter"
                companyId={companyId}
                kind={config.filter.relation}
                label={config.filter.label}
                value={search.filter || null}
                onChange={(value) => update({ filter: value ?? "" })}
              />
            ) : (
              <select
                id="catalog-type-filter"
                value={search.filter}
                onChange={(e) => update({ filter: e.target.value })}
              >
                <option value="">Todos</option>
                {config.filter.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        <div className="field catalog-filter">
          <label htmlFor="catalog-sort">Ordenar por</label>
          <div className="flex items-center gap-1">
            <select
              id="catalog-sort"
              value={search.sort || config.primary}
              onChange={(e) => update({ sort: e.target.value })}
            >
              {config.columns
                .filter((c) => sortable(c.key))
                .map((c) => (
                  <option value={c.key} key={c.key}>
                    {c.label}
                  </option>
                ))}
              <option value="created_at">Data de cadastro</option>
            </select>
            <Button
              variant="outline"
              size="icon"
              aria-label={search.direction === "asc" ? "Ordem crescente" : "Ordem decrescente"}
              title="Inverter ordenação"
              onClick={() => update({ direction: search.direction === "asc" ? "desc" : "asc" })}
            >
              {search.direction === "asc" ? <ArrowUp /> : <ArrowDown />}
            </Button>
          </div>
        </div>
        {filtered && (
          <Button
            size="icon"
            variant="ghost"
            aria-label="Limpar filtros"
            title="Limpar filtros"
            onClick={() => {
              setText("");
              onSearch({ ...defaultSearch, pageSize: search.pageSize });
            }}
          >
            <X />
          </Button>
        )}
      </div>
      <div className="data-table-wrap catalog-table-wrap" aria-busy={isFetching}>
        <table className="data-table catalog-table">
          <thead>
            <tr>
              {config.columns.map((col) => (
                <th
                  key={col.key}
                  aria-sort={
                    (search.sort || config.primary) === col.key
                      ? search.direction === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                >
                  {sortable(col.key) ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="catalog-sort-button"
                      onClick={() => sortBy(col.key)}
                    >
                      {col.label}
                      {(search.sort || config.primary) === col.key &&
                        (search.direction === "asc" ? <ArrowUp /> : <ArrowDown />)}
                    </Button>
                  ) : (
                    col.label
                  )}
                </th>
              ))}
              <th>Status</th>
              <th className="catalog-actions-heading">Ações</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id}>
                {config.columns.map((col) => (
                  <td
                    key={col.key}
                    className={col.key === config.primary ? "catalog-primary-cell" : ""}
                  >
                    <span title={displayValue(kind, col.key, row[col.key], col.format)}>
                      {displayValue(kind, col.key, row[col.key], col.format)}
                    </span>
                  </td>
                ))}
                <td>
                  <span className={`status-tag ${row["status"] === "ativo" ? "active" : ""}`}>
                    <span className="catalog-status-dot" />
                    {row["status"] === "ativo" ? "Ativo" : "Inativo"}
                  </span>
                </td>
                <td>
                  <div className="catalog-row-actions">
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Visualizar"
                      aria-label={`Visualizar ${row[config.primary]}`}
                      onClick={() => setEditor({ mode: "view", row })}
                    >
                      <Eye />
                    </Button>
                    {editAllowed && (
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Editar"
                        aria-label={`Editar ${row[config.primary]}`}
                        onClick={() => setEditor({ mode: "edit", row })}
                      >
                        <Pencil />
                      </Button>
                    )}
                    {deleteAllowed && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-destructive"
                        title="Excluir"
                        aria-label={`Excluir ${row[config.primary]}`}
                        onClick={() => {
                          mutation.reset();
                          setDeleting(row);
                        }}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.rows.length && (
          <div className="catalog-empty">
            <FolderOpen size={34} />
            <h2>
              {filtered ? "Nenhum resultado encontrado" : `Nenhum ${config.singular} cadastrado`}
            </h2>
            {filtered ? (
              <Button
                variant="outline"
                onClick={() => {
                  setText("");
                  onSearch(defaultSearch);
                }}
              >
                <X />
                Limpar filtros
              </Button>
            ) : (
              createAllowed && (
                <Button variant="outline" onClick={() => setEditor({ mode: "new", row: null })}>
                  <Plus />
                  Novo cadastro
                </Button>
              )
            )}
          </div>
        )}
      </div>
      <div className="catalog-pagination">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            {data.total ? (search.page - 1) * search.pageSize + 1 : 0}–
            {Math.min(search.page * search.pageSize, data.total)} de {data.total}
          </span>
          <label className="catalog-page-size">
            Por página
            <select
              aria-label="Registros por página"
              value={search.pageSize}
              onChange={(e) =>
                update({ pageSize: Number(e.target.value) as CatalogSearch["pageSize"] })
              }
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </label>
          {isFetching && (
            <LoaderCircle size={14} className="animate-spin" aria-label="Atualizando" />
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Página anterior"
            title="Página anterior"
            disabled={search.page <= 1}
            onClick={() => onSearch({ ...search, page: search.page - 1 })}
          >
            <ChevronLeft />
          </Button>
          <span>
            Página {search.page} de {pages}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Próxima página"
            title="Próxima página"
            disabled={search.page >= pages}
            onClick={() => onSearch({ ...search, page: search.page + 1 })}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      {editor && (
        <CatalogEditor
          key={`${editor.mode}-${editor.row?.id ?? "new"}`}
          kind={kind}
          companyId={companyId}
          state={editor}
          onClose={() => setEditor(null)}
          canEdit={editAllowed}
          canOpenPrices={can(permissions, "tabelas-precos")}
        />
      )}
      <AlertDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) setDeleting(null);
        }}
      >
        <AlertDialogContent className="max-w-[calc(100vw-32px)] sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {config.singular}?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {String(deleting?.[config.primary] ?? "")} será excluído permanentemente. Registros em
              uso não podem ser excluídos; utilize a inativação.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {mutation.isError && (
            <p className="error-message" role="alert">
              {mutation.error.message}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mutation.isPending}>Cancelar</AlertDialogCancel>
            {mutation.isError && editAllowed && (
              <Button
                variant="outline"
                onClick={() => {
                  if (deleting) {
                    setEditor({ mode: "edit", row: deleting });
                    setDeleting(null);
                  }
                }}
              >
                Editar / inativar
              </Button>
            )}
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={mutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (deleting) mutation.mutate({ data: { kind, companyId, id: deleting.id } });
              }}
            >
              {mutation.isPending ? "Excluindo..." : "Confirmar exclusão"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
export function CatalogRouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  const { reset } = useQueryErrorResetBoundary();
  return (
    <div className="state-panel">
      <FolderOpen size={30} />
      <h3>Não foi possível abrir o cadastro</h3>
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
