import { useEffect, useState } from "react";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FolderOpen, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { searchText } from "@/modules/catalogs/validation";
import { situationLabels, situations } from "./config";
import { costText, qtyText } from "./amounts";
import { categoriesOptions, positionOptions } from "./queries";
import { positionSearchSchema, type PositionSearch } from "./validation";
import { LocationSelect, Pager, StockGate } from "./stock-ui";
type Props = { search: PositionSearch; onSearch: (next: PositionSearch) => void };
export function PositionPage(props: Props) {
  return (
    <StockGate module="estoque-atual">
      {({ companyId }) => <Position key={companyId} {...props} companyId={companyId} />}
    </StockGate>
  );
}
function Position({ search, onSearch, companyId }: Props & { companyId: string }) {
  const { data, isFetching } = useSuspenseQuery(positionOptions(companyId, search));
  const categories = useQuery(categoriesOptions(companyId));
  const [text, setText] = useState(search.q);
  useEffect(() => setText(search.q), [search.q]);
  useEffect(() => {
    if (text.trim() === search.q || !searchText.safeParse(text).success) return;
    const timer = setTimeout(() => onSearch({ ...search, q: text.trim(), page: 1 }), 300);
    return () => clearTimeout(timer);
  }, [text, search, onSearch]);
  const update = (values: Partial<PositionSearch>) => onSearch({ ...search, ...values, page: 1 });
  const filtered =
    !!search.q || !!search.categoria || search.situacao !== "todos" || !!search.local;
  const clear = () => {
    setText("");
    onSearch({ ...positionSearchSchema.parse({}), pageSize: search.pageSize });
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Estoque</div>
          <h1>Estoque atual</h1>
          <p>
            {data.total} {data.total === 1 ? "produto" : "produtos"} · saldos calculados pelas
            movimentações
          </p>
        </div>
      </div>
      <div className="catalog-toolbar">
        <div className="catalog-search-block">
          <label className="catalog-search">
            <Search size={17} />
            <input
              aria-label="Pesquisar produto por descrição ou código"
              placeholder="Produto ou código..."
              value={text}
              maxLength={100}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="stock-category-filter">Categoria</label>
          <select
            id="stock-category-filter"
            value={search.categoria}
            onChange={(e) => update({ categoria: e.target.value })}
          >
            <option value="">Todas</option>
            {categories.data?.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="stock-status-filter">Status</label>
          <select
            id="stock-status-filter"
            value={search.situacao}
            onChange={(e) => update({ situacao: e.target.value as PositionSearch["situacao"] })}
          >
            <option value="todos">Todos</option>
            {situations.map((situation) => (
              <option key={situation} value={situation}>
                {situationLabels[situation]}
              </option>
            ))}
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="stock-location-filter">Local</label>
          <LocationSelect
            companyId={companyId}
            id="stock-location-filter"
            value={search.local}
            emptyLabel="Todos os locais"
            onChange={(local) => update({ local })}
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
              <th>Código</th>
              <th>Produto</th>
              <th>Unidade</th>
              <th className="order-num">Estoque atual</th>
              <th className="order-num">Mínimo</th>
              <th className="order-num">Máximo</th>
              <th className="order-num">Custo médio</th>
              <th>Status</th>
              <th className="catalog-actions-heading">Ações</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.produto_id}>
                <td>{row.codigo}</td>
                <td className="catalog-primary-cell">
                  <span title={row.descricao}>{row.descricao}</span>
                </td>
                <td>{row.unidade || "—"}</td>
                <td className="order-num order-strong">{qtyText(row.quantidade)}</td>
                <td className="order-num">{qtyText(row.estoque_minimo)}</td>
                <td className="order-num">{qtyText(row.estoque_maximo)}</td>
                <td className="order-num">{costText(row.custo_medio)}</td>
                <td>
                  <span className={`status-tag stock-${row.situacao}`}>
                    <span className="catalog-status-dot" />
                    {situationLabels[row.situacao]}
                  </span>
                </td>
                <td>
                  <div className="catalog-row-actions">
                    <Button asChild size="sm" variant="ghost">
                      <Link
                        to="/estoque/kardex/$id"
                        params={{ id: row.produto_id }}
                        aria-label={`Abrir kardex de ${row.descricao}`}
                      >
                        Kardex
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
            <h2>{filtered ? "Nenhum produto encontrado" : "Nenhum produto cadastrado"}</h2>
            {filtered && (
              <Button variant="outline" onClick={clear}>
                <X />
                Limpar filtros
              </Button>
            )}
          </div>
        )}
      </div>
      <Pager
        page={search.page}
        pageSize={search.pageSize}
        total={data.total}
        busy={isFetching}
        onPage={(page) => onSearch({ ...search, page })}
      />
    </>
  );
}
