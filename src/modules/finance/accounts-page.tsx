import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FolderOpen, Landmark, LoaderCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dateText, formatMoney } from "@/modules/orders/money";
import { defaultSearch } from "@/modules/catalogs/queries";
import { cents, signedMoney } from "./calc";
import { accountTypeLabels, originLabels } from "./config";
import { FinanceGate, Pager, type FinanceScope } from "./finance-ui";
import { accountsOptions, statementOptions } from "./queries";
import type { StatementSearch } from "./validation";
type Props = { search: StatementSearch; onSearch: (next: StatementSearch) => void };
export function AccountsPage(props: Props) {
  return (
    <FinanceGate module="contas-bancarias">
      {(scope) => <Accounts key={scope.companyId} {...props} {...scope} />}
    </FinanceGate>
  );
}
function Accounts({ search, onSearch, companyId }: Props & FinanceScope) {
  const { data: accounts } = useSuspenseQuery(accountsOptions(companyId));
  const selected = accounts.find((account) => account.id === search.conta) ?? null;
  const statement = useQuery({
    ...statementOptions(companyId, search),
    enabled: !!selected,
  });
  const total = accounts.reduce((sum, account) => sum + cents(account.saldo ?? "0"), 0n);
  const update = (values: Partial<StatementSearch>) => onSearch({ ...search, ...values, page: 1 });
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Financeiro</div>
          <h1>Contas bancárias</h1>
          <p>Saldo calculado pelo saldo inicial mais os movimentos · total {formatMoney(total)}</p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/cadastros/contas-bancarias" search={defaultSearch}>
            Cadastro de contas
          </Link>
        </Button>
      </div>
      {accounts.length ? (
        <div className="fin-accounts">
          {accounts.map((account) => (
            <button
              key={account.id}
              type="button"
              className={`fin-account${account.id === search.conta ? " active" : ""}`}
              aria-pressed={account.id === search.conta}
              onClick={() => update({ conta: account.id === search.conta ? "" : account.id })}
            >
              <span className="fin-account-name">
                <Landmark size={15} />
                {account.descricao}
              </span>
              <span className="order-hint">
                {accountTypeLabels[account.tipo] ?? account.tipo}
                {account.banco ? ` · ${account.banco}` : ""}
                {account.status === "ativo" ? "" : " · inativa"}
              </span>
              <strong className={cents(account.saldo ?? "0") < 0n ? "fin-out" : undefined}>
                {signedMoney(account.saldo)}
              </strong>
            </button>
          ))}
        </div>
      ) : (
        <div className="catalog-empty">
          <FolderOpen size={34} />
          <h2>Nenhuma conta bancária cadastrada</h2>
          <p>Cadastre uma conta ou um caixa para registrar baixas e transferências.</p>
        </div>
      )}
      {selected && (
        <>
          <div className="catalog-toolbar">
            <div className="field catalog-filter">
              <label htmlFor="statement-from">Extrato de</label>
              <input
                id="statement-from"
                type="date"
                value={search.de}
                max={search.ate || undefined}
                onChange={(e) => update({ de: e.target.value })}
              />
            </div>
            <div className="field catalog-filter">
              <label htmlFor="statement-to">até</label>
              <input
                id="statement-to"
                type="date"
                value={search.ate}
                min={search.de || undefined}
                onChange={(e) => update({ ate: e.target.value })}
              />
            </div>
            {(search.de || search.ate) && (
              <Button
                size="icon"
                variant="ghost"
                aria-label="Limpar período"
                title="Limpar período"
                onClick={() => update({ de: "", ate: "" })}
              >
                <X />
              </Button>
            )}
          </div>
          {statement.data && (
            <dl className="fin-summary" aria-label={`Resumo do extrato de ${selected.descricao}`}>
              <div>
                <dt>Saldo anterior</dt>
                <dd>{signedMoney(statement.data.saldo_anterior)}</dd>
              </div>
              <div>
                <dt>Entradas</dt>
                <dd className="fin-in">{signedMoney(statement.data.entradas)}</dd>
              </div>
              <div>
                <dt>Saídas</dt>
                <dd className="fin-out">{signedMoney(statement.data.saidas)}</dd>
              </div>
              <div>
                <dt>Saldo final</dt>
                <dd>{signedMoney(statement.data.saldo_final)}</dd>
              </div>
            </dl>
          )}
          {statement.isError && (
            <p role="alert" className="order-bad">
              {statement.error.message}
            </p>
          )}
          <div className="data-table-wrap catalog-table-wrap" aria-busy={statement.isFetching}>
            <table className="data-table catalog-table">
              <caption className="sr-only">Extrato de {selected.descricao}</caption>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Descrição</th>
                  <th>Tipo</th>
                  <th>Origem</th>
                  <th className="order-num">Valor</th>
                  <th className="order-num">Saldo</th>
                  <th>Usuário</th>
                </tr>
              </thead>
              <tbody>
                {statement.data?.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{dateText(row.data)}</td>
                    <td>{row.descricao}</td>
                    <td>{row.sentido === 1 ? "Entrada" : "Saída"}</td>
                    <td>
                      {row.estorno ? "Estorno · " : ""}
                      {originLabels[row.origem] ?? row.origem}
                    </td>
                    <td className={`order-num ${row.sentido === 1 ? "fin-in" : "fin-out"}`}>
                      {row.sentido === 1 ? "+" : "−"} {signedMoney(row.valor)}
                    </td>
                    <td className="order-num order-strong">{signedMoney(row.saldo)}</td>
                    <td>{row.usuario_nome || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {statement.isPending && (
              <div className="catalog-empty" role="status">
                <LoaderCircle className="animate-spin" />
              </div>
            )}
            {statement.data && !statement.data.total && (
              <div className="catalog-empty">
                <FolderOpen size={34} />
                <h2>Nenhum movimento no período</h2>
              </div>
            )}
          </div>
          <Pager
            page={search.page}
            pageSize={statement.data?.pageSize ?? 25}
            total={statement.data?.total ?? 0}
            busy={statement.isFetching}
            onPage={(page) => onSearch({ ...search, page })}
          />
        </>
      )}
      {!selected && accounts.length > 0 && (
        <p className="order-hint">Selecione uma conta para ver o extrato de movimentações.</p>
      )}
    </>
  );
}
