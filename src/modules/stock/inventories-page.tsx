import { useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import { FolderOpen, LoaderCircle, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { can } from "@/modules/foundation/navigation";
import { inventoryStatusLabels, statusClass } from "./config";
import { dateTimeText } from "./amounts";
import { categoriesOptions, inventoriesOptions, stockKey } from "./queries";
import { startInventory } from "./stock.functions";
import { inventoryStartSchema, type PageSearch } from "./validation";
import { LocationSelect, Pager, StockDialog, StockGate, type StockScope } from "./stock-ui";
type Props = { search: PageSearch; onSearch: (next: PageSearch) => void };
export function InventoriesPage(props: Props) {
  return (
    <StockGate module="inventario">
      {(scope) => <Inventories key={scope.companyId} {...props} {...scope} />}
    </StockGate>
  );
}
function Inventories({ search, onSearch, companyId, permissions }: Props & StockScope) {
  const { data, isFetching } = useSuspenseQuery(inventoriesOptions(companyId, search.page));
  const [starting, setStarting] = useState(false);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Estoque</div>
          <h1>Inventário</h1>
          <p>
            {data.total} {data.total === 1 ? "inventário" : "inventários"} · os ajustes só são
            aplicados após aprovação
          </p>
        </div>
        {can(permissions, "inventario", "criar") && (
          <Button onClick={() => setStarting(true)}>
            <Plus />
            Iniciar inventário
          </Button>
        )}
      </div>
      <div className="data-table-wrap catalog-table-wrap" aria-busy={isFetching}>
        <table className="data-table catalog-table">
          <thead>
            <tr>
              <th>Número</th>
              <th>Local</th>
              <th className="order-num">Produtos</th>
              <th>Iniciado por</th>
              <th>Aprovado por</th>
              <th>Status</th>
              <th className="catalog-actions-heading">Ações</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id}>
                <td className="catalog-primary-cell">{row.numero}</td>
                <td>{row.local_nome}</td>
                <td className="order-num">{row.quantidade_itens}</td>
                <td>
                  {row.iniciado_por_nome || "—"} · {dateTimeText(row.iniciado_em)}
                </td>
                <td>
                  {row.aprovado_em
                    ? `${row.aprovado_por_nome || "—"} · ${dateTimeText(row.aprovado_em)}`
                    : "—"}
                </td>
                <td>
                  <span className={`status-tag ${statusClass[row.status] ?? ""}`}>
                    <span className="catalog-status-dot" />
                    {inventoryStatusLabels[row.status]}
                  </span>
                </td>
                <td>
                  <div className="catalog-row-actions">
                    <Button asChild size="sm" variant="ghost">
                      <Link
                        to="/estoque/inventario/$id"
                        params={{ id: row.id }}
                        aria-label={`Abrir inventário ${row.numero}`}
                      >
                        Abrir
                      </Link>
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.rows.length && (
          <div className="catalog-empty">
            <FolderOpen size={34} />
            <h2>Nenhum inventário iniciado</h2>
          </div>
        )}
      </div>
      <Pager
        page={search.page}
        pageSize={data.pageSize}
        total={data.total}
        busy={isFetching}
        onPage={(page) => onSearch({ page })}
      />
      {starting && <StartDialog companyId={companyId} onClose={() => setStarting(false)} />}
    </>
  );
}
function StartDialog({ companyId, onClose }: { companyId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const categories = useQuery(categoriesOptions(companyId));
  const [local, setLocal] = useState("");
  const [category, setCategory] = useState("");
  const [note, setNote] = useState("");
  const start = useServerFn(startInventory);
  const starting = useMutation({
    mutationFn: start,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: stockKey(companyId) });
      toast.success("Inventário iniciado.");
      await navigate({ to: "/estoque/inventario/$id", params: { id: result.id } });
    },
    onError: (error) => toast.error(error.message),
  });
  function submit() {
    const parsed = inventoryStartSchema.safeParse({
      companyId,
      local_id: local,
      categoria_id: category,
      observacao: note,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Confira os dados.");
      return;
    }
    starting.mutate({ data: parsed.data });
  }
  return (
    <StockDialog
      title="Iniciar inventário"
      description="Os produtos do local são listados para contagem; nada é ajustado até a aprovação."
      busy={starting.isPending}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="outline" disabled={starting.isPending} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={starting.isPending}>
            {starting.isPending && <LoaderCircle className="animate-spin" />}
            Iniciar contagem
          </Button>
        </>
      }
    >
      <section className="catalog-form-section">
        <h2>Escopo</h2>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="inventory-location">Local de estoque</label>
            <LocationSelect
              companyId={companyId}
              id="inventory-location"
              value={local}
              emptyLabel="Selecione"
              disabled={starting.isPending}
              onChange={setLocal}
            />
          </div>
          <div className="field">
            <label htmlFor="inventory-category">Categoria</label>
            <select
              id="inventory-category"
              value={category}
              disabled={starting.isPending}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Todas</option>
              {categories.data?.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field catalog-field-wide">
            <label htmlFor="inventory-note">Observação (opcional)</label>
            <textarea
              id="inventory-note"
              rows={2}
              maxLength={1000}
              value={note}
              disabled={starting.isPending}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
      </section>
    </StockDialog>
  );
}
