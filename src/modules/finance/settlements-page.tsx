import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FolderOpen, HandCoins, LoaderCircle, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AccessDenied } from "@/components/shared/states";
import { can } from "@/modules/foundation/navigation";
import { dateText } from "@/modules/orders/money";
import { signedMoney } from "./calc";
import { kindMeta, titleKinds, type TitleKind } from "./config";
import { reverseSettlement } from "./finance.functions";
import {
  FinanceGate,
  Pager,
  ReasonDialog,
  SituationTag,
  useFinanceRefresh,
  type FinanceScope,
} from "./finance-ui";
import { installmentsOptions, pendingInput, settlementsOptions } from "./queries";
import { SettleDialog, type SettleTarget } from "./settle-dialog";
import { TitleDialog } from "./titles-page";
import { settlementsSearchSchema, type SettlementsSearch } from "./validation";
type Props = { search: SettlementsSearch; onSearch: (next: SettlementsSearch) => void };
export function SettlementsPage(props: Props) {
  return (
    <FinanceGate module="baixa-documentos">
      {(scope) => <Settlements key={scope.companyId} {...props} {...scope} />}
    </FinanceGate>
  );
}
function Settlements({ search, onSearch, companyId, permissions }: Props & FinanceScope) {
  // The screen only shows the kinds of account the user is allowed to view.
  const kinds = titleKinds.filter((kind) => can(permissions, kindMeta[kind].module));
  const [text, setText] = useState(search.q);
  const [settling, setSettling] = useState<SettleTarget | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [reversing, setReversing] = useState<string | null>(null);
  const refresh = useFinanceRefresh(companyId);
  const kind = kinds.length === 1 ? (kinds[0] ?? "todos") : search.tipo;
  const scoped = { ...search, tipo: kind };
  const pendingTab = search.aba === "pendentes";
  const pending = useQuery({
    ...installmentsOptions(pendingInput(companyId, scoped)),
    enabled: kinds.length > 0 && pendingTab,
  });
  const { aba: _tab, ...doneSearch } = scoped;
  const done = useQuery({
    ...settlementsOptions(companyId, doneSearch),
    enabled: kinds.length > 0 && !pendingTab,
  });
  const reverse = useServerFn(reverseSettlement);
  const reverseMutation = useMutation({
    mutationFn: reverse,
    onSuccess: async () => {
      await refresh();
      toast.success("Baixa estornada.");
      setReversing(null);
    },
    onError: (error) => toast.error(error.message),
  });
  if (!kinds.length) return <AccessDenied />;
  const update = (values: Partial<SettlementsSearch>) =>
    onSearch({ ...search, ...values, page: 1 });
  const active = pendingTab ? pending : done;
  const total = active.data?.total ?? 0;
  const filtered = !!search.q || !!search.de || !!search.ate || search.tipo !== "todos";
  const allowed = (type: TitleKind, action: string) =>
    can(permissions, kindMeta[type].module, action);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Financeiro</div>
          <h1>Baixa de documentos</h1>
          <p>
            {pendingTab
              ? `${total} ${total === 1 ? "parcela pendente" : "parcelas pendentes"} · saldo ${signedMoney(pending.data?.somaSaldo ?? "0.00")}`
              : `${total} ${total === 1 ? "baixa registrada" : "baixas registradas"} · baixas não são apagadas, apenas estornadas`}
          </p>
        </div>
      </div>
      <div className="fin-tabs" role="tablist" aria-label="Baixas">
        {(["pendentes", "realizadas"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={search.aba === tab}
            className={search.aba === tab ? "active" : undefined}
            onClick={() => update({ aba: tab })}
          >
            {tab === "pendentes" ? "Parcelas a baixar" : "Baixas realizadas"}
          </button>
        ))}
      </div>
      <form
        className="catalog-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          const parsed = settlementsSearchSchema.shape.q.safeParse(text);
          if (parsed.success) update({ q: parsed.data });
          else toast.error("Use apenas letras, números e espaços na pesquisa.");
        }}
      >
        <div className="field catalog-filter order-partner-filter">
          <label htmlFor="settlements-q">Pesquisar</label>
          <input
            id="settlements-q"
            placeholder={
              pendingTab ? "Parceiro, descrição, documento ou nº" : "Cliente ou fornecedor"
            }
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        {kinds.length > 1 && (
          <div className="field catalog-filter">
            <label htmlFor="settlements-kind">Tipo</label>
            <select
              id="settlements-kind"
              value={search.tipo}
              onChange={(e) => update({ tipo: e.target.value as SettlementsSearch["tipo"] })}
            >
              <option value="todos">Pagar e receber</option>
              <option value="pagar">A pagar</option>
              <option value="receber">A receber</option>
            </select>
          </div>
        )}
        <div className="field catalog-filter">
          <label htmlFor="settlements-from">{pendingTab ? "Vencimento de" : "Baixa de"}</label>
          <input
            id="settlements-from"
            type="date"
            value={search.de}
            max={search.ate || undefined}
            onChange={(e) => update({ de: e.target.value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="settlements-to">até</label>
          <input
            id="settlements-to"
            type="date"
            value={search.ate}
            min={search.de || undefined}
            onChange={(e) => update({ ate: e.target.value })}
          />
        </div>
        <Button type="submit" variant="outline">
          Pesquisar
        </Button>
        {filtered && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Limpar filtros"
            title="Limpar filtros"
            onClick={() => {
              setText("");
              onSearch({ ...settlementsSearchSchema.parse({}), aba: search.aba });
            }}
          >
            <X />
          </Button>
        )}
      </form>
      {active.isError && (
        <p role="alert" className="order-bad">
          {active.error.message}
        </p>
      )}
      <div className="data-table-wrap catalog-table-wrap" aria-busy={active.isFetching}>
        {pendingTab ? (
          <table className="data-table catalog-table">
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Conta</th>
                <th>Cliente / fornecedor</th>
                <th>Vencimento</th>
                <th className="order-num">Saldo</th>
                <th>Situação</th>
                <th className="catalog-actions-heading">Ações</th>
              </tr>
            </thead>
            <tbody>
              {pending.data?.rows.map((row) => (
                <tr key={row.parcela_id}>
                  <td>{row.tipo === "pagar" ? "A pagar" : "A receber"}</td>
                  <td className="catalog-primary-cell">
                    {row.titulo_numero} · {row.parcela_numero}/{row.quantidade_parcelas}
                  </td>
                  <td>
                    <div>{row.parceiro_nome || row.descricao}</div>
                    {row.parceiro_nome && <div className="order-hint">{row.descricao}</div>}
                  </td>
                  <td>{dateText(row.vencimento)}</td>
                  <td className="order-num order-strong">{signedMoney(row.saldo)}</td>
                  <td>
                    <SituationTag kind={row.tipo} situation={row.situacao} />
                  </td>
                  <td>
                    <div className="catalog-row-actions">
                      {allowed(row.tipo, "baixar") && (
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`Baixar parcela ${row.parcela_numero} da conta ${row.titulo_numero}`}
                          onClick={() =>
                            setSettling({
                              kind: row.tipo,
                              parcelaId: row.parcela_id,
                              label: `conta nº ${row.titulo_numero}, parcela ${row.parcela_numero}/${row.quantidade_parcelas}`,
                              parceiro: row.parceiro_nome,
                              vencimento: row.vencimento,
                              saldo: row.saldo,
                            })
                          }
                        >
                          <HandCoins />
                          Baixar
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Abrir conta ${row.titulo_numero}`}
                        onClick={() => setOpen(row.titulo_id)}
                      >
                        Abrir
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="data-table catalog-table">
            <thead>
              <tr>
                <th>Baixa</th>
                <th>Data</th>
                <th>Tipo</th>
                <th>Conta</th>
                <th>Cliente / fornecedor</th>
                <th>Conta bancária</th>
                <th className="order-num">Movimento</th>
                <th>Usuário</th>
                <th className="catalog-actions-heading">Ações</th>
              </tr>
            </thead>
            <tbody>
              {done.data?.rows.map((row) => (
                <tr key={row.id}>
                  <td className="catalog-primary-cell">{row.numero}</td>
                  <td>{dateText(row.data_baixa)}</td>
                  <td>{row.tipo === "pagar" ? "Pagamento" : "Recebimento"}</td>
                  <td>
                    {row.titulo_numero} · parcela {row.parcela_numero}
                  </td>
                  <td>{row.parceiro_nome || "—"}</td>
                  <td>
                    {row.conta_nome}
                    {row.forma_pagamento_nome ? ` · ${row.forma_pagamento_nome}` : ""}
                  </td>
                  <td className="order-num">{signedMoney(row.valor_movimento)}</td>
                  <td>{row.usuario_nome || "—"}</td>
                  <td>
                    <div className="catalog-row-actions">
                      {row.estornada_em ? (
                        <span className="status-tag fin-cancelado" title={row.motivo_estorno}>
                          Estornada
                        </span>
                      ) : (
                        allowed(row.tipo, "estornar") && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            aria-label={`Estornar baixa ${row.numero}`}
                            onClick={() => setReversing(row.id)}
                          >
                            <Undo2 />
                            Estornar
                          </Button>
                        )
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Abrir conta ${row.titulo_numero}`}
                        onClick={() => setOpen(row.titulo_id)}
                      >
                        Abrir
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {active.isPending && (
          <div className="catalog-empty" role="status">
            <LoaderCircle className="animate-spin" />
          </div>
        )}
        {active.data && !total && (
          <div className="catalog-empty">
            <FolderOpen size={34} />
            <h2>{pendingTab ? "Nenhuma parcela pendente" : "Nenhuma baixa registrada"}</h2>
          </div>
        )}
      </div>
      <Pager
        page={search.page}
        pageSize={active.data?.pageSize ?? 25}
        total={total}
        busy={active.isFetching}
        onPage={(page) => onSearch({ ...search, page })}
      />
      {settling && (
        <SettleDialog companyId={companyId} target={settling} onClose={() => setSettling(null)} />
      )}
      {open && !settling && (
        <TitleDialog
          companyId={companyId}
          id={open}
          permissions={permissions}
          onSettle={setSettling}
          onClose={() => setOpen(null)}
        />
      )}
      {reversing && (
        <ReasonDialog
          title="Estornar baixa"
          description="A baixa continua registrada, um movimento financeiro inverso é lançado hoje e o saldo da parcela volta a ficar em aberto."
          confirmLabel="Estornar baixa"
          busy={reverseMutation.isPending}
          onClose={() => setReversing(null)}
          onConfirm={(motivo) =>
            reverseMutation.mutate({ data: { companyId, id: reversing, motivo } })
          }
        />
      )}
    </>
  );
}
