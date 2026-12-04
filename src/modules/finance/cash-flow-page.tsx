import { useSuspenseQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dateText, formatMoney } from "@/modules/orders/money";
import { cashFlowRows, cents, periodLabel } from "./calc";
import { flowViewLabels, flowViews } from "./config";
import { AccountSelect, CategorySelect, FinanceGate, type FinanceScope } from "./finance-ui";
import { cashFlowOptions, flowInput } from "./queries";
import { cashFlowSearchSchema, type CashFlowSearch } from "./validation";
type Props = { search: CashFlowSearch; onSearch: (next: CashFlowSearch) => void };
export function CashFlowPage(props: Props) {
  return (
    <FinanceGate module="fluxo-caixa">
      {(scope) => <CashFlow key={scope.companyId} {...props} {...scope} />}
    </FinanceGate>
  );
}
function CashFlow({ search, onSearch, companyId }: Props & FinanceScope) {
  const input = flowInput(companyId, search);
  const { data, isFetching } = useSuspenseQuery(cashFlowOptions(input));
  const flow = cashFlowRows(data.saldo_inicial, data.periodos);
  const lateIn = cents(data.atrasado_entradas);
  const lateOut = cents(data.atrasado_saidas);
  const update = (values: Partial<CashFlowSearch>) => onSearch({ ...search, ...values });
  const defaults = cashFlowSearchSchema.parse({});
  const filtered = JSON.stringify(search) !== JSON.stringify(defaults);
  const tone = (value: bigint) => (value < 0n ? "fin-out" : undefined);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Financeiro</div>
          <h1>Fluxo de caixa</h1>
          <p>
            {dateText(input.de)} a {dateText(input.ate)} · realizado considera só movimentos
            registrados; previsto considera contas ainda não baixadas
          </p>
        </div>
      </div>
      <div className="catalog-toolbar">
        <div className="field catalog-filter">
          <label htmlFor="flow-from">Período de</label>
          <input
            id="flow-from"
            type="date"
            value={input.de}
            max={input.ate}
            onChange={(e) => update({ de: e.target.value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="flow-to">até</label>
          <input
            id="flow-to"
            type="date"
            value={input.ate}
            min={input.de}
            onChange={(e) => update({ ate: e.target.value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="flow-account">Conta</label>
          <AccountSelect
            companyId={companyId}
            id="flow-account"
            value={search.conta}
            emptyLabel="Todas"
            includeInactive
            onChange={(value) => update({ conta: value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="flow-category">Categoria</label>
          <CategorySelect
            companyId={companyId}
            id="flow-category"
            value={search.categoria}
            emptyLabel="Todas"
            onChange={(value) => update({ categoria: value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="flow-type">Tipo</label>
          <select
            id="flow-type"
            value={search.tipo}
            onChange={(e) => update({ tipo: e.target.value as CashFlowSearch["tipo"] })}
          >
            <option value="todos">Entradas e saídas</option>
            <option value="entradas">Entradas</option>
            <option value="saidas">Saídas</option>
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="flow-view">Visão</label>
          <select
            id="flow-view"
            value={search.visao}
            onChange={(e) => update({ visao: e.target.value as CashFlowSearch["visao"] })}
          >
            {flowViews.map((view) => (
              <option key={view} value={view}>
                {flowViewLabels[view]}
              </option>
            ))}
          </select>
        </div>
        {filtered && (
          <Button
            size="icon"
            variant="ghost"
            aria-label="Limpar filtros"
            title="Limpar filtros"
            onClick={() => onSearch(defaults)}
          >
            <X />
          </Button>
        )}
      </div>
      <section aria-label="Realizado">
        <h2 className="fin-heading">Realizado</h2>
        <dl className="fin-summary">
          <div>
            <dt>Saldo inicial</dt>
            <dd className={tone(flow.opening)}>{formatMoney(flow.opening)}</dd>
          </div>
          <div>
            <dt>Entradas</dt>
            <dd className="fin-in">{formatMoney(flow.totals.entradas)}</dd>
          </div>
          <div>
            <dt>Saídas</dt>
            <dd className="fin-out">{formatMoney(flow.totals.saidas)}</dd>
          </div>
          <div>
            <dt>Saldo final</dt>
            <dd className={tone(flow.realized)}>{formatMoney(flow.realized)}</dd>
          </div>
        </dl>
      </section>
      <section aria-label="Previsto">
        <h2 className="fin-heading">Previsto</h2>
        <dl className="fin-summary">
          <div>
            <dt>A receber no período</dt>
            <dd className="fin-in">{formatMoney(flow.totals.previstoEntradas)}</dd>
          </div>
          <div>
            <dt>A pagar no período</dt>
            <dd className="fin-out">{formatMoney(flow.totals.previstoSaidas)}</dd>
          </div>
          <div>
            <dt>Saldo final projetado</dt>
            <dd className={tone(flow.projected)}>{formatMoney(flow.projected)}</dd>
          </div>
          <div>
            <dt>Vencido antes do período</dt>
            <dd>
              {formatMoney(lateIn)} a receber · {formatMoney(lateOut)} a pagar
            </dd>
          </div>
        </dl>
        {search.conta && (
          <p className="order-hint">
            O previsto não é filtrado por conta: uma conta em aberto ainda não tem conta bancária.
          </p>
        )}
      </section>
      <div className="data-table-wrap catalog-table-wrap" aria-busy={isFetching}>
        <table className="data-table catalog-table">
          <thead>
            <tr>
              <th>Período</th>
              <th className="order-num">Entradas</th>
              <th className="order-num">Saídas</th>
              <th className="order-num">Saldo realizado</th>
              <th className="order-num">Previsto a receber</th>
              <th className="order-num">Previsto a pagar</th>
              <th className="order-num">Saldo projetado</th>
            </tr>
          </thead>
          <tbody>
            {flow.rows.map((row) => (
              <tr key={row.inicio}>
                <td className="catalog-primary-cell">{periodLabel(row.inicio, search.visao)}</td>
                <td className="order-num fin-in">{formatMoney(row.entradas)}</td>
                <td className="order-num fin-out">{formatMoney(row.saidas)}</td>
                <td className={`order-num order-strong ${tone(row.saldoRealizado) ?? ""}`}>
                  {formatMoney(row.saldoRealizado)}
                </td>
                <td className="order-num">{formatMoney(row.previstoEntradas)}</td>
                <td className="order-num">{formatMoney(row.previstoSaidas)}</td>
                <td className={`order-num order-strong ${tone(row.saldoProjetado) ?? ""}`}>
                  {formatMoney(row.saldoProjetado)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
