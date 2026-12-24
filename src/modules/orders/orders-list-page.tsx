import { useEffect, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Plus, Search, X, ChevronLeft, ChevronRight, FolderOpen, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { foundationOptions } from "@/modules/foundation/queries";
import { can } from "@/modules/foundation/navigation";
import { CompanyPage } from "@/modules/foundation/company-page";
import { AccessDenied } from "@/components/shared/states";
import { orderMeta, orderStatuses, statusLabels, type OrderKind } from "./config";
import { dateText, moneyText } from "./money";
import { defaultOrderSearch, orderListOptions } from "./queries";
import type { OrderSearch } from "./validation";
import { OrderPicker } from "./order-picker";
import { OrderLink } from "./order-links";
import { orderNumber } from "@/modules/settings/config";
import { useSettings } from "@/modules/settings/appearance";
type Props = { kind: OrderKind; search: OrderSearch; onSearch: (next: OrderSearch) => void };
export function OrdersListPage(props: Props) {
  const { data } = useSuspenseQuery(foundationOptions());
  if (!data.company) return <CompanyPage />;
  if (!can(data.permissions, orderMeta[props.kind].module)) return <AccessDenied />;
  return (
    <OrdersList
      key={data.company.id}
      {...props}
      companyId={data.company.id}
      canCreate={can(data.permissions, orderMeta[props.kind].module, "criar")}
    />
  );
}
function OrdersList({
  kind,
  search,
  onSearch,
  companyId,
  canCreate,
}: Props & { companyId: string; canCreate: boolean }) {
  const meta = orderMeta[kind];
  const rules = useSettings().pedidos[kind];
  const { data, isFetching } = useSuspenseQuery(orderListOptions({ ...search, kind, companyId }));
  const [number, setNumber] = useState(search.numero);
  useEffect(() => setNumber(search.numero), [search.numero]);
  useEffect(() => {
    if (number === search.numero || !/^\d{0,12}$/.test(number)) return;
    const timer = setTimeout(() => onSearch({ ...search, numero: number, page: 1 }), 300);
    return () => clearTimeout(timer);
  }, [number, search, onSearch]);
  const pages = Math.max(1, Math.ceil(data.total / search.pageSize));
  useEffect(() => {
    if (search.page > pages) onSearch({ ...search, page: pages });
  }, [search, pages, onSearch]);
  const update = (values: Partial<OrderSearch>) => onSearch({ ...search, ...values, page: 1 });
  const filtered =
    !!search.numero ||
    search.status !== "todos" ||
    !!search.parceiro ||
    !!search.de ||
    !!search.ate;
  const clear = () => {
    setNumber("");
    onSearch({ ...defaultOrderSearch, pageSize: search.pageSize });
  };
  const newOrder = (
    <Button asChild>
      <OrderLink kind={kind} id="novo">
        <Plus />
        Novo pedido
      </OrderLink>
    </Button>
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Pedidos</div>
          <h1>{meta.title}</h1>
          <p>
            {data.total} {data.total === 1 ? "pedido" : "pedidos"}
          </p>
        </div>
        {canCreate && newOrder}
      </div>
      <div className="catalog-toolbar">
        <div className="catalog-search-block order-number-filter">
          <label className="catalog-search">
            <Search size={17} />
            <input
              aria-label="Pesquisar pelo número do pedido"
              placeholder="Número do pedido..."
              inputMode="numeric"
              value={number}
              maxLength={12}
              onChange={(e) => setNumber(e.target.value.replace(/\D/g, ""))}
            />
          </label>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="order-status-filter">Status</label>
          <select
            id="order-status-filter"
            value={search.status}
            onChange={(e) => update({ status: e.target.value as OrderSearch["status"] })}
          >
            <option value="todos">Todos</option>
            {orderStatuses.map((status) => (
              <option key={status} value={status}>
                {statusLabels[status]}
              </option>
            ))}
          </select>
        </div>
        <div className="field catalog-filter order-partner-filter">
          <label htmlFor="order-partner-filter">{meta.partner}</label>
          <OrderPicker
            id="order-partner-filter"
            companyId={companyId}
            source={meta.source}
            value={search.parceiro || null}
            fallback=""
            label={meta.partner}
            placeholder="Todos"
            clearable
            bothPartners
            onSelect={(option) => update({ parceiro: option?.value ?? "" })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="order-from-filter">Data inicial</label>
          <input
            id="order-from-filter"
            type="date"
            value={search.de}
            max={search.ate || undefined}
            onChange={(e) => update({ de: e.target.value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="order-to-filter">Data final</label>
          <input
            id="order-to-filter"
            type="date"
            value={search.ate}
            min={search.de || undefined}
            onChange={(e) => update({ ate: e.target.value })}
          />
        </div>
        {filtered && (
          <Button
            size="icon"
            variant="ghost"
            aria-label="Limpar filtros"
            title="Limpar filtros"
            onClick={clear}
          >
            <X />
          </Button>
        )}
      </div>
      <div className="data-table-wrap catalog-table-wrap" aria-busy={isFetching}>
        <table className="data-table catalog-table">
          <thead>
            <tr>
              <th>Número</th>
              <th>Data</th>
              <th>{meta.partner}</th>
              <th className="order-num">Itens</th>
              <th className="order-num">Valor</th>
              <th>Status</th>
              <th className="catalog-actions-heading">Ações</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id}>
                <td className="catalog-primary-cell">
                  <OrderLink kind={kind} id={row.id} className="order-number-link">
                    {orderNumber(rules, row.numero)}
                  </OrderLink>
                </td>
                <td>{dateText(row.data_pedido)}</td>
                <td>
                  <span title={row.parceiro_nome}>{row.parceiro_nome}</span>
                  {kind === "saida" && row.vendedor_nome && (
                    <small className="order-seller">
                      Vendedor: {row.vendedor_nome}
                      {row.origem === "mobile" ? " · pelo aplicativo" : ""}
                    </small>
                  )}
                </td>
                <td className="order-num">{row.quantidade_itens}</td>
                <td className="order-num">{moneyText(row.valor_liquido)}</td>
                <td>
                  <span className={`status-tag order-${row.status}`}>
                    <span className="catalog-status-dot" />
                    {statusLabels[row.status]}
                  </span>
                </td>
                <td>
                  <div className="catalog-row-actions">
                    <Button asChild size="sm" variant="ghost">
                      <OrderLink kind={kind} id={row.id} label={`Abrir pedido ${row.numero}`}>
                        Abrir
                      </OrderLink>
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
            <h2>{filtered ? "Nenhum pedido encontrado" : `Nenhum ${meta.singular} registrado`}</h2>
            {filtered ? (
              <Button variant="outline" onClick={clear}>
                <X />
                Limpar filtros
              </Button>
            ) : (
              canCreate && newOrder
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
              aria-label="Pedidos por página"
              value={search.pageSize}
              onChange={(e) =>
                update({ pageSize: Number(e.target.value) as OrderSearch["pageSize"] })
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
    </>
  );
}
