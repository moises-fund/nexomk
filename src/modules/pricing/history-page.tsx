import { useState } from "react";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, History } from "lucide-react";
import { HISTORY_MODULE, operationLabels } from "./config";
import { historyInput, historyOptions } from "./queries";
import type { HistoryRow } from "./pricing.functions";
import { dateTime, FilterSelect, Pager, PriceGate, SearchBox, type PriceScope } from "./pricing-ui";
import type { HistorySearch } from "./validation";
type Props = { search: HistorySearch; onSearch: (next: HistorySearch) => void };
export function PriceHistoryPage(props: Props) {
  return (
    <PriceGate module={HISTORY_MODULE}>
      {(scope) => <Page key={scope.companyId} {...props} {...scope} />}
    </PriceGate>
  );
}
function Page({ search, onSearch, companyId }: Props & PriceScope) {
  const input = historyInput(companyId, search);
  const { data, isFetching } = useSuspenseQuery(historyOptions(input));
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Comercial · Gestão de Preços</div>
          <h1>Histórico de alterações</h1>
          <p>Todas as mudanças nas tabelas de preços. Os registros não podem ser alterados nem apagados.</p>
        </div>
      </div>
      <Filters search={search} onSearch={onSearch} />
      <Rows rows={data.itens} busy={isFetching} showTable />
      <Pager
        page={input.pagina}
        pageSize={25}
        total={data.total}
        busy={isFetching}
        onPage={(p) => onSearch({ ...search, p })}
      />
    </>
  );
}
function Filters({ search, onSearch }: Props) {
  const update = (values: Partial<HistorySearch>) => {
    const { p: _p, ...rest } = search;
    onSearch({ ...rest, ...values });
  };
  return (
    <div className="catalog-toolbar">
      <SearchBox
        value={search.q ?? ""}
        onChange={(q) => update({ q: q || undefined })}
        label="Pesquisar no histórico"
        placeholder="Tabela, produto, cliente, usuário..."
      />
      <FilterSelect
        id="history-operation"
        label="Operação"
        value={search.operacao ?? ""}
        onChange={(value) => update({ operacao: value || undefined })}
        options={Object.entries(operationLabels).map(([value, label]) => ({ value, label }))}
      />
      <div className="field catalog-filter">
        <label htmlFor="history-from">De</label>
        <input
          id="history-from"
          type="date"
          value={search.de ?? ""}
          onChange={(e) => update({ de: e.target.value || undefined })}
        />
      </div>
      <div className="field catalog-filter">
        <label htmlFor="history-to">Até</label>
        <input
          id="history-to"
          type="date"
          value={search.ate ?? ""}
          onChange={(e) => update({ ate: e.target.value || undefined })}
        />
      </div>
    </div>
  );
}
/** History of one table, inside its own screen. */
export function TableHistory({ companyId, tableId }: { companyId: string; tableId: string }) {
  const [search, setSearch] = useState<HistorySearch>({});
  const input = historyInput(companyId, search, tableId);
  const query = useQuery(historyOptions(input));
  return (
    <>
      <Filters search={search} onSearch={setSearch} />
      {query.error ? (
        <p className="error-message">{query.error.message}</p>
      ) : (
        <Rows rows={query.data?.itens ?? []} busy={query.isFetching} />
      )}
      <Pager
        page={input.pagina}
        pageSize={25}
        total={query.data?.total ?? 0}
        busy={query.isFetching}
        onPage={(p) => setSearch({ ...search, p })}
      />
    </>
  );
}
function Rows({ rows, busy, showTable = false }: { rows: HistoryRow[]; busy: boolean; showTable?: boolean }) {
  return (
    <div className="data-table-wrap catalog-table-wrap" aria-busy={busy}>
      <table className="data-table catalog-table price-history">
        <thead>
          <tr>
            <th>Data e hora</th>
            {showTable && <th>Tabela</th>}
            <th>Operação</th>
            <th>Alteração</th>
            <th>Usuário</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{dateTime(row.created_at)}</td>
              {showTable && (
                <td className="catalog-primary-cell">
                  <Link
                    to="/comercial/tabelas-precos/$id"
                    params={{ id: row.tabela_id }}
                    className="order-number-link"
                  >
                    {row.tabela_nome}
                  </Link>
                </td>
              )}
              <td>{operationLabels[row.operacao] ?? row.operacao}</td>
              <td className="price-change">
                {row.alvo && <strong>{row.alvo}</strong>}
                {(row.valor_anterior || row.valor_novo) && (
                  <span>
                    {row.valor_anterior && (
                      <>
                        <s>{row.valor_anterior}</s> <ArrowRight size={12} aria-label="para" />{" "}
                      </>
                    )}
                    {row.valor_novo || "—"}
                  </span>
                )}
                {row.justificativa && <small>{row.justificativa}</small>}
              </td>
              <td>{row.usuario_nome || "Usuário"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && !busy && (
        <div className="catalog-empty">
          <History size={34} />
          <h2>Nenhuma alteração registrada</h2>
        </div>
      )}
    </div>
  );
}
