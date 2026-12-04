import { useState } from "react";
import { useMutation, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Ban, FolderOpen, HandCoins, LoaderCircle, Pencil, Plus, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { can } from "@/modules/foundation/navigation";
import { dateText } from "@/modules/orders/money";
import { dateTimeText } from "@/modules/stock/amounts";
import { signedMoney } from "./calc";
import { kindMeta, originLabels, situationFilters, situationLabel, type TitleKind } from "./config";
import { cancelTitle, reverseSettlement } from "./finance.functions";
import {
  CategorySelect,
  FinanceDialog,
  FinanceGate,
  Pager,
  ReasonDialog,
  SituationTag,
  useFinanceRefresh,
  type FinanceScope,
} from "./finance-ui";
import { installmentsOptions, titleOptions } from "./queries";
import { SettleDialog, type SettleTarget } from "./settle-dialog";
import { TitleEditor } from "./title-editor";
import { titlesSearchSchema, type TitlesSearch } from "./validation";
type Props = { kind: TitleKind; search: TitlesSearch; onSearch: (next: TitlesSearch) => void };
export function TitlesPage(props: Props) {
  return (
    <FinanceGate module={kindMeta[props.kind].module}>
      {(scope) => <Titles key={`${scope.companyId}-${props.kind}`} {...props} {...scope} />}
    </FinanceGate>
  );
}
function Titles({ kind, search, onSearch, companyId, permissions }: Props & FinanceScope) {
  const meta = kindMeta[kind];
  const { data, isFetching } = useSuspenseQuery(
    installmentsOptions({ ...search, kind, companyId }),
  );
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [settling, setSettling] = useState<SettleTarget | null>(null);
  const [text, setText] = useState(search.q);
  const canSettle = can(permissions, meta.module, "baixar");
  const update = (values: Partial<TitlesSearch>) => onSearch({ ...search, ...values, page: 1 });
  const defaults = titlesSearchSchema.parse({});
  const filtered =
    search.situacao !== defaults.situacao ||
    !!search.q ||
    !!search.categoria ||
    !!search.de ||
    !!search.ate;
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Financeiro</div>
          <h1>{meta.title}</h1>
          <p>
            {data.total} {data.total === 1 ? "parcela" : "parcelas"} · saldo em aberto{" "}
            {signedMoney(data.somaSaldo)}
          </p>
        </div>
        {can(permissions, meta.module, "criar") && (
          <Button onClick={() => setCreating(true)}>
            <Plus />
            Nova conta
          </Button>
        )}
      </div>
      <form
        className="catalog-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          const parsed = titlesSearchSchema.shape.q.safeParse(text);
          if (parsed.success) update({ q: parsed.data });
          else toast.error("Use apenas letras, números e espaços na pesquisa.");
        }}
      >
        <div className="field catalog-filter order-partner-filter">
          <label htmlFor="titles-q">Pesquisar</label>
          <input
            id="titles-q"
            placeholder={`${meta.partnerLabel}, descrição, documento ou nº`}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="titles-status">Situação</label>
          <select
            id="titles-status"
            value={search.situacao}
            onChange={(e) => update({ situacao: e.target.value as TitlesSearch["situacao"] })}
          >
            {situationFilters.map((option) => (
              <option key={option} value={option}>
                {situationLabel(kind, option)}
              </option>
            ))}
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="titles-category">Categoria</label>
          <CategorySelect
            companyId={companyId}
            id="titles-category"
            type={meta.categoryType}
            value={search.categoria}
            emptyLabel="Todas"
            onChange={(value) => update({ categoria: value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="titles-from">Vencimento de</label>
          <input
            id="titles-from"
            type="date"
            value={search.de}
            max={search.ate || undefined}
            onChange={(e) => update({ de: e.target.value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="titles-to">até</label>
          <input
            id="titles-to"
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
              onSearch(defaults);
            }}
          >
            <X />
          </Button>
        )}
      </form>
      <div className="data-table-wrap catalog-table-wrap" aria-busy={isFetching}>
        <table className="data-table catalog-table">
          <thead>
            <tr>
              <th>Conta</th>
              <th>{meta.partnerLabel} / descrição</th>
              <th>Vencimento</th>
              <th className="order-num">Valor</th>
              <th className="order-num">Baixado</th>
              <th className="order-num">Saldo</th>
              <th>Situação</th>
              <th className="catalog-actions-heading">Ações</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.parcela_id}>
                <td className="catalog-primary-cell">
                  {row.titulo_numero} · {row.parcela_numero}/{row.quantidade_parcelas}
                </td>
                <td>
                  <div>{row.parceiro_nome || row.descricao}</div>
                  {row.parceiro_nome && <div className="order-hint">{row.descricao}</div>}
                </td>
                <td>{dateText(row.vencimento)}</td>
                <td className="order-num">{signedMoney(row.valor_original)}</td>
                <td className="order-num">{signedMoney(row.valor_baixado)}</td>
                <td className="order-num order-strong">{signedMoney(row.saldo)}</td>
                <td>
                  <SituationTag kind={kind} situation={row.situacao} />
                </td>
                <td>
                  <div className="catalog-row-actions">
                    {canSettle && ["aberto", "parcial", "vencido"].includes(row.situacao) && (
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Baixar parcela ${row.parcela_numero} da conta ${row.titulo_numero}`}
                        onClick={() =>
                          setSettling({
                            kind,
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
        {!data.rows.length && (
          <div className="catalog-empty">
            <FolderOpen size={34} />
            <h2>Nenhuma parcela encontrada</h2>
            <p>
              {filtered
                ? "Ajuste os filtros para ver outras contas."
                : "Não há contas pendentes. Contas de pedidos confirmados aparecem aqui."}
            </p>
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
      {creating && (
        <TitleEditor
          companyId={companyId}
          kind={kind}
          title={null}
          onClose={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false);
            setOpen(id);
          }}
        />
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
      {settling && (
        <SettleDialog companyId={companyId} target={settling} onClose={() => setSettling(null)} />
      )}
    </>
  );
}
/** Financial document: totals, installments and settlements, with the actions each permission allows. */
export function TitleDialog({
  companyId,
  id,
  permissions,
  onSettle,
  onClose,
}: FinanceScope & {
  id: string;
  onSettle: (target: SettleTarget) => void;
  onClose: () => void;
}) {
  const refresh = useFinanceRefresh(companyId);
  const detail = useQuery(titleOptions(companyId, id));
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reversing, setReversing] = useState<string | null>(null);
  const cancel = useServerFn(cancelTitle);
  const reverse = useServerFn(reverseSettlement);
  const cancelMutation = useMutation({
    mutationFn: cancel,
    onSuccess: async () => {
      await refresh();
      toast.success("Conta cancelada.");
      setCancelling(false);
    },
    onError: (error) => toast.error(error.message),
  });
  const reverseMutation = useMutation({
    mutationFn: reverse,
    onSuccess: async () => {
      await refresh();
      toast.success("Baixa estornada.");
      setReversing(null);
    },
    onError: (error) => toast.error(error.message),
  });
  const title = detail.data;
  if (title && editing)
    return (
      <TitleEditor
        companyId={companyId}
        kind={title.tipo}
        title={title}
        onClose={() => setEditing(false)}
        onSaved={() => setEditing(false)}
      />
    );
  if (title && cancelling)
    return (
      <ReasonDialog
        title={`Cancelar conta nº ${title.numero}`}
        description="A conta e suas parcelas ficam canceladas. Contas com baixas precisam ser estornadas antes."
        confirmLabel="Cancelar conta"
        busy={cancelMutation.isPending}
        onClose={() => setCancelling(false)}
        onConfirm={(motivo) => cancelMutation.mutate({ data: { companyId, id, motivo } })}
      />
    );
  if (title && reversing)
    return (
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
    );
  const meta = title ? kindMeta[title.tipo] : null;
  const active = !!title && title.status !== "cancelado";
  const hasEffective = !!title?.baixas.some((item) => !item.estornada_em);
  return (
    <FinanceDialog
      title={title ? `${meta?.title} · conta nº ${title.numero}` : "Conta"}
      description={title ? title.descricao : "Carregando..."}
      onClose={onClose}
      footer={
        <>
          {title &&
            meta &&
            active &&
            !hasEffective &&
            can(permissions, meta.module, "cancelar") && (
              <Button
                type="button"
                variant="outline"
                className="text-destructive"
                onClick={() => setCancelling(true)}
              >
                <Ban />
                Cancelar conta
              </Button>
            )}
          {title &&
            meta &&
            active &&
            title.status !== "quitado" &&
            can(permissions, meta.module, "editar") && (
              <Button type="button" variant="outline" onClick={() => setEditing(true)}>
                <Pencil />
                Editar
              </Button>
            )}
          <Button type="button" onClick={onClose}>
            Fechar
          </Button>
        </>
      }
    >
      {detail.isPending && (
        <div className="state-panel" role="status">
          <LoaderCircle className="animate-spin" />
        </div>
      )}
      {detail.isError && (
        <p role="alert" className="order-bad">
          {detail.error.message}
        </p>
      )}
      {title && meta && (
        <>
          <section className="catalog-form-section">
            <h2>Resumo</h2>
            <dl className="fin-facts">
              <div>
                <dt>Situação</dt>
                <dd>
                  <SituationTag kind={title.tipo} situation={title.status} />
                </dd>
              </div>
              <div>
                <dt>{meta.partnerLabel}</dt>
                <dd>{title.parceiro_nome || "Não informado"}</dd>
              </div>
              <div>
                <dt>Origem</dt>
                <dd>
                  {title.origem_id ? (
                    <Link
                      className="order-number-link"
                      to={
                        title.origem === "pedido_entrada"
                          ? "/pedidos/entrada/$id"
                          : "/pedidos/saida/$id"
                      }
                      params={{ id: title.origem_id }}
                    >
                      {title.documento}
                    </Link>
                  ) : (
                    title.documento || originLabels[title.origem]
                  )}
                </dd>
              </div>
              <div>
                <dt>Categoria</dt>
                <dd>{title.categoria || "Sem categoria"}</dd>
              </div>
              <div>
                <dt>Emissão</dt>
                <dd>{dateText(title.data_emissao)}</dd>
              </div>
              <div>
                <dt>Valor original</dt>
                <dd>{signedMoney(title.valor_original)}</dd>
              </div>
              <div>
                <dt>Juros + multa</dt>
                <dd>
                  {signedMoney(title.juros)} + {signedMoney(title.multa)}
                </dd>
              </div>
              <div>
                <dt>Desconto</dt>
                <dd>{signedMoney(title.desconto)}</dd>
              </div>
              <div>
                <dt>Valor atualizado</dt>
                <dd>{signedMoney(title.valor_atualizado)}</dd>
              </div>
              <div>
                <dt>Baixado</dt>
                <dd>{signedMoney(title.valor_baixado)}</dd>
              </div>
              <div>
                <dt>Saldo</dt>
                <dd className="order-strong">{signedMoney(title.saldo)}</dd>
              </div>
            </dl>
            {title.observacoes && <p className="order-hint">{title.observacoes}</p>}
            {title.cancelado_em && (
              <p className="order-hint">
                Cancelada em {dateTimeText(title.cancelado_em)}: {title.motivo_cancelamento}
              </p>
            )}
          </section>
          <section className="catalog-form-section">
            <h2>Parcelas</h2>
            <div className="order-scroll">
              <table className="order-lines">
                <thead>
                  <tr>
                    <th>Nº</th>
                    <th>Vencimento</th>
                    <th className="order-num">Valor</th>
                    <th className="order-num">Baixado</th>
                    <th className="order-num">Saldo</th>
                    <th>Situação</th>
                    <th aria-label="Ações" />
                  </tr>
                </thead>
                <tbody>
                  {title.parcelas.map((item) => (
                    <tr key={item.id}>
                      <td>
                        {item.numero}/{title.parcelas.length}
                      </td>
                      <td>{dateText(item.vencimento)}</td>
                      <td className="order-num">{signedMoney(item.valor_original)}</td>
                      <td className="order-num">{signedMoney(item.valor_baixado)}</td>
                      <td className="order-num">{signedMoney(item.saldo)}</td>
                      <td>
                        <SituationTag kind={title.tipo} situation={item.situacao} />
                      </td>
                      <td>
                        {can(permissions, meta.module, "baixar") &&
                          ["aberto", "parcial", "vencido"].includes(item.situacao) && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              aria-label={`Baixar parcela ${item.numero}`}
                              onClick={() =>
                                onSettle({
                                  kind: title.tipo,
                                  parcelaId: item.id,
                                  label: `conta nº ${title.numero}, parcela ${item.numero}/${title.parcelas.length}`,
                                  parceiro: title.parceiro_nome,
                                  vencimento: item.vencimento,
                                  saldo: item.saldo,
                                  formaPagamentoId: item.forma_pagamento_id,
                                })
                              }
                            >
                              <HandCoins />
                              Baixar
                            </Button>
                          )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="catalog-form-section">
            <h2>Baixas</h2>
            {title.baixas.length ? (
              <div className="order-scroll">
                <table className="order-lines">
                  <thead>
                    <tr>
                      <th>Nº</th>
                      <th>Data</th>
                      <th>Parcela</th>
                      <th>Conta bancária</th>
                      <th className="order-num">Baixado</th>
                      <th className="order-num">Movimento</th>
                      <th>Usuário</th>
                      <th aria-label="Ações" />
                    </tr>
                  </thead>
                  <tbody>
                    {title.baixas.map((item) => (
                      <tr key={item.id}>
                        <td>{item.numero}</td>
                        <td>{dateText(item.data_baixa)}</td>
                        <td>{item.parcela_numero}</td>
                        <td>
                          {item.conta_nome}
                          {item.forma_pagamento_nome ? ` · ${item.forma_pagamento_nome}` : ""}
                        </td>
                        <td className="order-num">{signedMoney(item.valor)}</td>
                        <td className="order-num">{signedMoney(item.valor_movimento)}</td>
                        <td>{item.usuario_nome || "—"}</td>
                        <td>
                          {item.estornada_em ? (
                            <span
                              className="status-tag fin-cancelado"
                              title={`${dateTimeText(item.estornada_em)} · ${item.estornada_por_nome}: ${item.motivo_estorno}`}
                            >
                              Estornada
                            </span>
                          ) : (
                            can(permissions, meta.module, "estornar") && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="text-destructive"
                                aria-label={`Estornar baixa ${item.numero}`}
                                onClick={() => setReversing(item.id)}
                              >
                                <Undo2 />
                                Estornar
                              </Button>
                            )
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="order-hint">Nenhuma baixa registrada.</p>
            )}
          </section>
        </>
      )}
    </FinanceDialog>
  );
}
