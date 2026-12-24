import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, FileUp, FolderOpen, Pencil, Percent, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { moneyText, quantityText } from "@/modules/orders/money";
import { tierText } from "./config";
import { AddProductsDialog, AdjustDialog, CopyDialog, EditItemDialog, ImportDialog } from "./item-dialogs";
import { removePriceItems, type TableDetail, type TableItem } from "./pricing.functions";
import { FilterSelect, Pager, ReasonDialog, SearchBox, usePriceWrite } from "./pricing-ui";
import { itemsOptions } from "./queries";
type Dialog = "add" | "import" | "copy" | "adjust" | "remove" | null;
export function ItemsSection({
  companyId,
  table,
  canPrice,
  canAdjust,
}: {
  companyId: string;
  table: TableDetail;
  canPrice: boolean;
  canAdjust: boolean;
}) {
  const [filters, setFilters] = useState({ q: "", status: "", ordem: "descricao", pagina: 1 });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState<Dialog>(null);
  const [editing, setEditing] = useState<TableItem | null>(null);
  const query = useQuery(itemsOptions({ companyId, id: table.id, ...filters }));
  const rows = query.data?.itens ?? [];
  const removing = usePriceWrite(useServerFn(removePriceItems), companyId, "Produtos removidos.", () => {
    setSelected(new Set());
    setDialog(null);
  });
  const update = (values: Partial<typeof filters>) => setFilters({ ...filters, pagina: 1, ...values });
  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(selected);
    for (const id of ids) if (on) next.add(id); else next.delete(id);
    setSelected(next);
  };
  const close = () => setDialog(null);
  const picking = canPrice || canAdjust;
  const all = rows.length > 0 && rows.every((row) => selected.has(row.produto_id));
  return (
    <>
      <div className="catalog-toolbar">
        <SearchBox
          value={filters.q}
          onChange={(q) => update({ q })}
          label="Pesquisar produtos da tabela"
          placeholder="Código ou descrição..."
        />
        <FilterSelect
          id="item-status"
          label="Situação"
          empty="Todos"
          value={filters.status}
          onChange={(status) => update({ status })}
          options={[
            { value: "ativo", label: "Ativos" },
            { value: "inativo", label: "Inativos" },
          ]}
        />
        <FilterSelect
          id="item-order"
          label="Ordenar por"
          empty={null}
          value={filters.ordem}
          onChange={(ordem) => update({ ordem })}
          options={[
            { value: "descricao", label: "Descrição" },
            { value: "codigo", label: "Código" },
            { value: "preco", label: "Menor preço" },
            { value: "preco_desc", label: "Maior preço" },
          ]}
        />
      </div>
      {picking && (
        <div className="price-actions">
          {canPrice && (
            <>
              <Button size="sm" onClick={() => setDialog("add")}>
                <Plus />
                Adicionar produtos
              </Button>
              <Button size="sm" variant="outline" onClick={() => setDialog("import")}>
                <FileUp />
                Importar planilha
              </Button>
              <Button size="sm" variant="outline" onClick={() => setDialog("copy")}>
                <Copy />
                Copiar de outra tabela
              </Button>
            </>
          )}
          {canAdjust && table.produtos > 0 && (
            <Button size="sm" variant="outline" onClick={() => setDialog("adjust")}>
              <Percent />
              {selected.size ? `Reajustar ${selected.size} selecionado(s)` : "Reajustar preços"}
            </Button>
          )}
          {canPrice && selected.size > 0 && (
            <Button size="sm" variant="outline" className="text-destructive" onClick={() => setDialog("remove")}>
              <Trash2 />
              Remover {selected.size}
            </Button>
          )}
        </div>
      )}
      {query.error && (
        <p className="error-message" role="alert">
          {query.error.message}
        </p>
      )}
      <div className="data-table-wrap catalog-table-wrap" aria-busy={query.isFetching}>
        <table className="data-table catalog-table">
          <thead>
            <tr>
              {picking && (
                <th>
                  <input
                    type="checkbox"
                    aria-label="Selecionar todos desta página"
                    checked={all}
                    onChange={(e) => toggle(rows.map((row) => row.produto_id), e.target.checked)}
                  />
                </th>
              )}
              <th>Código</th>
              <th>Produto</th>
              <th>Unidade</th>
              <th className="order-num">Preço</th>
              <th>Faixas de quantidade</th>
              <th className="order-num">Mínimo</th>
              <th>Situação</th>
              {canPrice && <th className="catalog-actions-heading">Ações</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                {picking && (
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Selecionar ${row.descricao}`}
                      checked={selected.has(row.produto_id)}
                      onChange={(e) => toggle([row.produto_id], e.target.checked)}
                    />
                  </td>
                )}
                <td>{row.codigo}</td>
                <td className="catalog-primary-cell">
                  {row.descricao}
                  {row.produto_status !== "ativo" && " (produto inativo)"}
                  {row.observacao && <small className="order-hint">{row.observacao}</small>}
                </td>
                <td>{row.unidade || "—"}</td>
                <td className="order-num order-strong">{moneyText(row.preco)}</td>
                <td className="price-tiers">
                  {row.faixas.length
                    ? row.faixas.map((tier, index) => (
                        <span key={tier.a_partir}>
                          {tierText(row.faixas, index)}: {moneyText(tier.preco)}
                        </span>
                      ))
                    : "—"}
                </td>
                <td className="order-num">
                  {row.quantidade_minima ? quantityText(row.quantidade_minima) : "—"}
                </td>
                <td>
                  <span className={`status-tag ${row.status === "ativo" ? "active" : ""}`}>
                    <span className="catalog-status-dot" />
                    {row.status === "ativo" ? "Ativo" : "Inativo"}
                  </span>
                </td>
                {canPrice && (
                  <td>
                    <div className="catalog-row-actions">
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Editar"
                        aria-label={`Editar preço de ${row.descricao}`}
                        onClick={() => setEditing(row)}
                      >
                        <Pencil />
                      </Button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {query.data && !rows.length && (
          <div className="catalog-empty">
            <FolderOpen size={34} />
            <h2>
              {filters.q || filters.status ? "Nenhum produto encontrado" : "Nenhum produto nesta tabela"}
            </h2>
          </div>
        )}
      </div>
      <Pager
        page={filters.pagina}
        pageSize={25}
        total={query.data?.total ?? 0}
        busy={query.isFetching}
        onPage={(pagina) => setFilters({ ...filters, pagina })}
      />
      {dialog === "add" && <AddProductsDialog companyId={companyId} tableId={table.id} onClose={close} />}
      {dialog === "import" && <ImportDialog companyId={companyId} tableId={table.id} onClose={close} />}
      {dialog === "copy" && <CopyDialog companyId={companyId} tableId={table.id} onClose={close} />}
      {dialog === "adjust" && (
        <AdjustDialog
          companyId={companyId}
          tableId={table.id}
          total={table.produtos}
          selected={[...selected]}
          onClose={close}
        />
      )}
      {dialog === "remove" && (
        <ReasonDialog
          title={`Remover ${selected.size} produto(s) da tabela?`}
          description="Só a tabela de preços muda; o cadastro do produto e os pedidos já registrados ficam como estão."
          label="Remover"
          destructive
          busy={removing.isPending}
          onClose={close}
          onConfirm={(motivo) =>
            removing.mutate({ data: { companyId, id: table.id, produtos: [...selected], motivo } })
          }
        />
      )}
      {editing && (
        <EditItemDialog companyId={companyId} tableId={table.id} item={editing} onClose={() => setEditing(null)} />
      )}
    </>
  );
}
