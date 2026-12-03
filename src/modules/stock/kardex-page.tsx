import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, FolderOpen } from "lucide-react";
import { typeLabels } from "./config";
import { costText, dateTimeText, qtyText } from "./amounts";
import { kardexOptions } from "./queries";
import type { KardexSearch } from "./validation";
import { LocationSelect, Pager, StockGate } from "./stock-ui";
type Props = { id: string; search: KardexSearch; onSearch: (next: KardexSearch) => void };
export function KardexPage(props: Props) {
  return (
    <StockGate module="estoque-atual">
      {({ companyId }) => <Kardex key={companyId} {...props} companyId={companyId} />}
    </StockGate>
  );
}
function Kardex({ id, search, onSearch, companyId }: Props & { companyId: string }) {
  const { data, isFetching } = useSuspenseQuery(kardexOptions(companyId, id, search));
  const update = (values: Partial<KardexSearch>) => onSearch({ ...search, ...values, page: 1 });
  return (
    <>
      <div className="page-heading">
        <div>
          <Link to="/estoque/atual" className="order-back">
            <ArrowLeft size={14} />
            Estoque atual
          </Link>
          <h1>Kardex — {data.produto.descricao}</h1>
          <p>
            {data.produto.codigo ? `Código ${data.produto.codigo} · ` : ""}Saldo atual:{" "}
            {qtyText(data.produto.quantidade)} {data.produto.unidade} · Custo médio:{" "}
            {costText(data.produto.custo_medio)}
          </p>
        </div>
      </div>
      <div className="catalog-toolbar">
        <div className="field catalog-filter">
          <label htmlFor="kardex-location">Local</label>
          <LocationSelect
            companyId={companyId}
            id="kardex-location"
            value={search.local}
            emptyLabel="Todos os locais"
            onChange={(local) => update({ local })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="kardex-from">Data inicial</label>
          <input
            id="kardex-from"
            type="date"
            value={search.de}
            max={search.ate || undefined}
            onChange={(e) => update({ de: e.target.value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="kardex-to">Data final</label>
          <input
            id="kardex-to"
            type="date"
            value={search.ate}
            min={search.de || undefined}
            onChange={(e) => update({ ate: e.target.value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="kardex-order">Ordem</label>
          <select
            id="kardex-order"
            value={search.ordem}
            onChange={(e) => update({ ordem: e.target.value as KardexSearch["ordem"] })}
          >
            <option value="antigas">Mais antigas primeiro</option>
            <option value="recentes">Mais recentes primeiro</option>
          </select>
        </div>
      </div>
      <div className="data-table-wrap catalog-table-wrap" aria-busy={isFetching}>
        <table className="data-table catalog-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Tipo</th>
              <th>Documento</th>
              <th>Local</th>
              <th className="order-num">Entrada</th>
              <th className="order-num">Saída</th>
              <th className="order-num">Saldo</th>
              <th className="order-num">Custo</th>
              <th>Usuário</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id}>
                <td>{dateTimeText(row.data_movimento)}</td>
                <td>{typeLabels[row.tipo]}</td>
                <td>
                  <span title={row.documento}>
                    {row.documento || "—"} (mov. {row.documento_numero})
                  </span>
                </td>
                <td>{row.local_nome}</td>
                <td className="order-num order-ok">
                  {row.entrada ? `+${qtyText(row.quantidade)}` : ""}
                </td>
                <td className="order-num order-bad">
                  {row.entrada ? "" : `-${qtyText(row.quantidade)}`}
                </td>
                <td className="order-num order-strong">
                  {qtyText(search.local ? row.saldo_local : row.saldo_produto)}
                </td>
                <td className="order-num">{costText(row.custo_unitario)}</td>
                <td>{row.usuario_nome || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.rows.length && (
          <div className="catalog-empty">
            <FolderOpen size={34} />
            <h2>Nenhuma movimentação para este produto</h2>
          </div>
        )}
      </div>
      <Pager
        page={search.page}
        pageSize={data.pageSize}
        total={data.total}
        busy={isFetching}
        onPage={(page) => onSearch({ ...search, page })}
      />
    </>
  );
}
