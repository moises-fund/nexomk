import { useMemo, useState } from "react";
import { useMutation, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import {
  Check,
  EyeOff,
  FolderOpen,
  Link2,
  LoaderCircle,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { can } from "@/modules/foundation/navigation";
import { dateText, formatMoney } from "@/modules/orders/money";
import { dateTimeText } from "@/modules/stock/amounts";
import { cents, signedMoney } from "./calc";
import { originLabels } from "./config";
import {
  autoReconcile,
  deleteStatementImport,
  ignoreEntry,
  importStatement,
  reconcileEntry,
  statementReconciliation,
  unreconcileEntry,
} from "./finance.functions";
import {
  ErrorList,
  FinanceDialog,
  FinanceGate,
  issueMap,
  Pager,
  useFinanceRefresh,
  type FinanceScope,
} from "./finance-ui";
import { candidatesOptions, reconciliationOptions } from "./queries";
import {
  columnLabels,
  decodeCsv,
  guessColumns,
  MAX_STATEMENT_LINES,
  parseCsv,
  parseStatementDate,
  readStatement,
  type ColumnMap,
} from "./statement-csv";
import {
  reconciliationFilters,
  statementImportSchema,
  type ReconciliationSearch,
} from "./validation";
type Props = { search: ReconciliationSearch; onSearch: (next: ReconciliationSearch) => void };
type Data = Awaited<ReturnType<typeof statementReconciliation>>;
type Entry = Data["rows"][number];
const statusLabels: Record<string, string> = {
  pendente: "Pendente",
  conciliado: "Conciliado",
  ignorado: "Ignorado",
  todos: "Todos",
};
const statusClass: Record<string, string> = {
  pendente: "fin-aberto",
  conciliado: "fin-quitado",
  ignorado: "fin-ignorado",
};
const signed = (sentido: number, valor: string) =>
  `${sentido === 1 ? "+" : "−"} ${signedMoney(valor)}`;
export function ReconciliationPage(props: Props) {
  return (
    <FinanceGate module="conciliacao-bancaria">
      {(scope) => <Reconciliation key={scope.companyId} {...props} {...scope} />}
    </FinanceGate>
  );
}
function Reconciliation({ search, onSearch, companyId, permissions }: Props & FinanceScope) {
  const { data, isFetching } = useSuspenseQuery(reconciliationOptions({ ...search, companyId }));
  const refresh = useFinanceRefresh(companyId);
  const [importing, setImporting] = useState(false);
  const [matching, setMatching] = useState<Entry | null>(null);
  const [removing, setRemoving] = useState<Data["importacoes"][number] | null>(null);
  const canImport = can(permissions, "conciliacao-bancaria", "criar");
  const canMatch = can(permissions, "conciliacao-bancaria", "editar");
  const canDelete = can(permissions, "conciliacao-bancaria", "excluir");
  const account = data.contas.find((item) => item.id === search.conta);
  const update = (next: Partial<ReconciliationSearch>) => onSearch({ ...search, page: 1, ...next });
  const onError = (error: Error) => toast.error(error.message);
  const ignore = useServerFn(ignoreEntry);
  const ignoring = useMutation({
    mutationFn: (input: { id: string; ignorar: boolean }) =>
      ignore({ data: { companyId, ...input } }),
    onSuccess: async (_result, input) => {
      await refresh();
      toast.success(input.ignorar ? "Lançamento ignorado." : "Lançamento voltou a pendente.");
    },
    onError,
  });
  const undo = useServerFn(unreconcileEntry);
  const undoing = useMutation({
    mutationFn: undo,
    onSuccess: async () => {
      await refresh();
      toast.success("Conciliação desfeita.");
    },
    onError,
  });
  const auto = useServerFn(autoReconcile);
  const automating = useMutation({
    mutationFn: auto,
    onSuccess: async (result) => {
      await refresh();
      if (result.conciliados)
        toast.success(
          `${result.conciliados} ${result.conciliados === 1 ? "lançamento conciliado" : "lançamentos conciliados"} automaticamente.`,
        );
      else toast.info("Nenhum lançamento pendente tem um único movimento de mesmo valor e data próxima.");
    },
    onError,
  });
  const remove = useServerFn(deleteStatementImport);
  const deleting = useMutation({
    mutationFn: remove,
    onSuccess: async () => {
      await refresh();
      toast.success("Importação excluída.");
      setRemoving(null);
    },
    onError,
  });
  const busy = ignoring.isPending || undoing.isPending;
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Financeiro</div>
          <h1>Conciliação bancária</h1>
          <p>Importe o extrato do banco e confira cada lançamento com os movimentos do financeiro.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canMatch && account && data.resumo.pendentes > 0 && (
            <Button
              variant="outline"
              disabled={automating.isPending}
              onClick={() => automating.mutate({ data: { companyId, conta: account.id } })}
            >
              {automating.isPending ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
              Conciliar automaticamente
            </Button>
          )}
          {canImport && (
            <Button onClick={() => setImporting(true)}>
              <Upload />
              Importar extrato
            </Button>
          )}
        </div>
      </div>
      <div className="catalog-toolbar">
        <div className="field catalog-filter rec-account">
          <label htmlFor="rec-account">Conta bancária</label>
          <select
            id="rec-account"
            value={search.conta}
            onChange={(e) => update({ conta: e.target.value })}
          >
            <option value="">Selecione</option>
            {data.contas.map((item) => (
              <option key={item.id} value={item.id}>
                {item.descricao}
                {item.status === "ativo" ? "" : " (inativa)"}
                {item.pendentes ? ` · ${item.pendentes} pendentes` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="rec-status">Situação</label>
          <select
            id="rec-status"
            value={search.situacao}
            onChange={(e) =>
              update({ situacao: e.target.value as ReconciliationSearch["situacao"] })
            }
          >
            {reconciliationFilters.map((item) => (
              <option key={item} value={item}>
                {item === "todos" ? "Todos" : `${statusLabels[item]}s`}
              </option>
            ))}
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="rec-from">De</label>
          <input
            id="rec-from"
            type="date"
            value={search.de}
            max={search.ate || undefined}
            onChange={(e) => update({ de: e.target.value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="rec-to">Até</label>
          <input
            id="rec-to"
            type="date"
            value={search.ate}
            min={search.de || undefined}
            onChange={(e) => update({ ate: e.target.value })}
          />
        </div>
      </div>
      {!account ? (
        <div className="catalog-empty">
          <FolderOpen size={34} />
          <h2>
            {data.contas.length
              ? "Selecione a conta bancária do extrato"
              : "Nenhuma conta bancária cadastrada"}
          </h2>
          <p>
            {data.contas.length
              ? "Os lançamentos importados aparecem aqui para serem conferidos."
              : "Cadastre uma conta bancária para importar o extrato."}
          </p>
        </div>
      ) : (
        <>
          <dl className="fin-summary" aria-label={`Resumo da conciliação de ${account.descricao}`}>
            <div>
              <dt>Pendentes</dt>
              <dd>{data.resumo.pendentes}</dd>
            </div>
            <div>
              <dt>Entradas pendentes</dt>
              <dd className="fin-in">{signedMoney(data.resumo.pendente_entradas)}</dd>
            </div>
            <div>
              <dt>Saídas pendentes</dt>
              <dd className="fin-out">{signedMoney(data.resumo.pendente_saidas)}</dd>
            </div>
            <div>
              <dt>Conciliados</dt>
              <dd>{data.resumo.conciliados}</dd>
            </div>
            <div>
              <dt>Movimentos do financeiro sem extrato</dt>
              <dd>{data.movimentosLivres}</dd>
            </div>
          </dl>
          <div className="data-table-wrap catalog-table-wrap" aria-busy={isFetching}>
            <table className="data-table catalog-table">
              <caption className="sr-only">Lançamentos do extrato de {account.descricao}</caption>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Lançamento do extrato</th>
                  <th className="order-num">Valor</th>
                  <th>Situação</th>
                  <th>Movimento do financeiro</th>
                  <th className="catalog-actions-heading">Ações</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{dateText(row.data)}</td>
                    <td>
                      <div className="catalog-primary-cell">{row.descricao || "Sem descrição"}</div>
                      {row.documento && <div className="order-hint">Doc. {row.documento}</div>}
                    </td>
                    <td className={`order-num ${row.sentido === 1 ? "fin-in" : "fin-out"}`}>
                      {signed(row.sentido, row.valor)}
                    </td>
                    <td>
                      <span className={`status-tag ${statusClass[row.status] ?? ""}`}>
                        <span className="catalog-status-dot" />
                        {statusLabels[row.status] ?? row.status}
                      </span>
                    </td>
                    <td className="rec-wrap">
                      {row.status === "conciliado" ? (
                        <ul className="rec-moves">
                          {row.movimentos.map((item) => (
                            <li key={item.id}>
                              {dateText(item.data)} · {item.descricao || originLabels[item.origem]}{" "}
                              · {signed(item.sentido, item.valor)}
                            </li>
                          ))}
                        </ul>
                      ) : row.status === "pendente" ? (
                        <span className={row.compativeis ? undefined : "fin-muted"}>
                          {row.compativeis === 0
                            ? "Nenhum movimento de mesmo valor"
                            : row.compativeis === 1
                              ? "1 movimento compatível"
                              : `${row.compativeis} movimentos compatíveis`}
                        </span>
                      ) : (
                        <span className="fin-muted">—</span>
                      )}
                    </td>
                    <td>
                      {canMatch && (
                        <div className="catalog-row-actions">
                          {row.status === "pendente" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                aria-label={`Conciliar lançamento de ${dateText(row.data)} ${row.descricao}`}
                                onClick={() => setMatching(row)}
                              >
                                <Link2 />
                                Conciliar
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                aria-label={`Ignorar lançamento de ${dateText(row.data)} ${row.descricao}`}
                                onClick={() =>
                                  ignoring.mutate({ id: row.id, ignorar: true })
                                }
                              >
                                <EyeOff />
                                Ignorar
                              </Button>
                            </>
                          )}
                          {row.status === "conciliado" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              aria-label={`Desfazer conciliação de ${dateText(row.data)} ${row.descricao}`}
                              onClick={() => undoing.mutate({ data: { companyId, id: row.id } })}
                            >
                              <Undo2 />
                              Desfazer
                            </Button>
                          )}
                          {row.status === "ignorado" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              aria-label={`Reativar lançamento de ${dateText(row.data)} ${row.descricao}`}
                              onClick={() =>
                                ignoring.mutate({ id: row.id, ignorar: false })
                              }
                            >
                              <RotateCcw />
                              Reativar
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.rows.length && (
              <div className="catalog-empty">
                <FolderOpen size={34} />
                <h2>
                  {data.importacoes.length
                    ? "Nenhum lançamento nesta situação"
                    : "Nenhum extrato importado para esta conta"}
                </h2>
                {!data.importacoes.length && (
                  <p>Importe o arquivo CSV baixado no site ou aplicativo do banco.</p>
                )}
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
          {data.importacoes.length > 0 && (
            <>
              <h2 className="fin-heading">Extratos importados</h2>
              <div className="data-table-wrap catalog-table-wrap">
                <table className="data-table catalog-table">
                  <thead>
                    <tr>
                      <th>Nº</th>
                      <th>Arquivo</th>
                      <th>Período</th>
                      <th className="order-num">Lançamentos</th>
                      <th>Importado por</th>
                      <th className="catalog-actions-heading">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.importacoes.map((item) => (
                      <tr key={item.id}>
                        <td className="catalog-primary-cell">{item.numero}</td>
                        <td>{item.arquivo || "—"}</td>
                        <td>
                          {dateText(item.periodo_inicio)} a {dateText(item.periodo_fim)}
                        </td>
                        <td className="order-num">
                          {item.lancamentos}
                          {item.duplicados ? ` (+${item.duplicados} repetidos)` : ""}
                        </td>
                        <td className="rec-wrap">
                          {item.usuario_nome || "—"} · {dateTimeText(item.created_at)}
                        </td>
                        <td>
                          <div className="catalog-row-actions">
                            {canDelete && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive"
                                aria-label={`Excluir importação ${item.numero}`}
                                onClick={() => setRemoving(item)}
                              >
                                <Trash2 />
                                Excluir
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
      {importing && (
        <ImportDialog
          companyId={companyId}
          accounts={data.contas}
          initialAccount={account?.status === "ativo" ? account.id : ""}
          onClose={() => setImporting(false)}
          onImported={(conta) => {
            setImporting(false);
            onSearch({ ...search, conta, situacao: "pendente", page: 1 });
          }}
        />
      )}
      {matching && (
        <MatchDialog companyId={companyId} entry={matching} onClose={() => setMatching(null)} />
      )}
      <AlertDialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open && !deleting.isPending) setRemoving(null);
        }}
      >
        <AlertDialogContent className="max-w-[calc(100vw-32px)] sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir importação {removing?.numero}?</AlertDialogTitle>
            <AlertDialogDescription>
              Os {removing?.lancamentos} lançamentos deste extrato serão removidos da conciliação. Os
              movimentos do financeiro não são alterados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting.isPending}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (removing) deleting.mutate({ data: { companyId, id: removing.id } });
              }}
            >
              Excluir importação
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
function MatchDialog({
  companyId,
  entry,
  onClose,
}: {
  companyId: string;
  entry: Entry;
  onClose: () => void;
}) {
  const refresh = useFinanceRefresh(companyId);
  const candidates = useQuery(candidatesOptions(companyId, entry.id));
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const list = candidates.data ?? [];
  // Until the user chooses, a single movement of the same value is suggested.
  const exact = list.filter((item) => item.exato);
  const selected = picked ?? new Set(exact.length === 1 ? exact.map((item) => item.id) : []);
  const target = BigInt(entry.sentido) * cents(entry.valor);
  const sum = list
    .filter((item) => selected.has(item.id))
    .reduce((total, item) => total + BigInt(item.sentido) * cents(item.valor), 0n);
  const difference = target - sum;
  const reconcile = useServerFn(reconcileEntry);
  const saving = useMutation({
    mutationFn: reconcile,
    onSuccess: async () => {
      await refresh();
      toast.success("Lançamento conciliado.");
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });
  const busy = saving.isPending;
  const ready = selected.size > 0 && difference === 0n;
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };
  return (
    <FinanceDialog
      title="Conciliar lançamento"
      description="Marque os movimentos do financeiro que correspondem a este lançamento do extrato. A soma deve ser igual ao valor do lançamento."
      busy={busy}
      onClose={onClose}
      onSubmit={() => {
        if (ready) saving.mutate({ data: { companyId, id: entry.id, movimentos: [...selected] } });
      }}
      footer={
        <>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Voltar
          </Button>
          <Button type="submit" disabled={busy || !ready}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Check />}
            Conciliar
          </Button>
        </>
      }
    >
      <section className="catalog-form-section">
        <dl className="fin-facts">
          <div>
            <dt>Data no extrato</dt>
            <dd>{dateText(entry.data)}</dd>
          </div>
          <div>
            <dt>Descrição</dt>
            <dd>{entry.descricao || "—"}</dd>
          </div>
          <div>
            <dt>Valor</dt>
            <dd className={entry.sentido === 1 ? "fin-in" : "fin-out"}>
              {signed(entry.sentido, entry.valor)}
            </dd>
          </div>
        </dl>
        {candidates.isPending && (
          <div className="catalog-empty" role="status">
            <LoaderCircle className="animate-spin" />
          </div>
        )}
        {candidates.isError && (
          <p role="alert" className="order-bad">
            {candidates.error.message}
          </p>
        )}
        {candidates.data && !list.length && (
          <div className="rec-none">
            <p>
              Não há movimento do financeiro sem conciliação nesta conta em datas próximas (60 dias).
            </p>
            <p>
              Registre a baixa da conta em{" "}
              <Link to="/financeiro/baixa-documentos">Baixa de documentos</Link> ou a transferência
              em <Link to="/financeiro/transferencias">Transferências</Link> e volte para conciliar.
              Se o lançamento não deve entrar no financeiro, use Ignorar.
            </p>
          </div>
        )}
        {list.length > 0 && (
          <>
            <div className="rec-preview" role="group" aria-label="Movimentos do financeiro">
              <table className="data-table catalog-table">
                <thead>
                  <tr>
                    <th>
                      <span className="sr-only">Selecionar</span>
                    </th>
                    <th>Data</th>
                    <th>Movimento</th>
                    <th className="order-num">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((item) => (
                    <tr key={item.id} className={item.exato ? "rec-exact" : undefined}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selected.has(item.id)}
                          disabled={busy}
                          aria-label={`Selecionar movimento de ${dateText(item.data)} ${item.descricao} ${signed(item.sentido, item.valor)}`}
                          onChange={() => toggle(item.id)}
                        />
                      </td>
                      <td>{dateText(item.data)}</td>
                      <td>
                        {item.descricao || "—"}
                        <div className="order-hint">
                          {originLabels[item.origem] ?? item.origem}
                          {item.exato ? " · mesmo valor" : ""}
                        </div>
                      </td>
                      <td className={`order-num ${item.sentido === 1 ? "fin-in" : "fin-out"}`}>
                        {signed(item.sentido, item.valor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="rec-total" role="status">
              Selecionado: <strong>{formatMoney(sum)}</strong> de{" "}
              <strong>{formatMoney(target)}</strong>
              {selected.size > 0 && difference !== 0n && (
                <span className="order-bad"> · diferença de {formatMoney(difference)}</span>
              )}
            </p>
          </>
        )}
      </section>
    </FinanceDialog>
  );
}
const mapFields = ["data", "descricao", "documento", "valor", "credito", "debito", "tipo"] as const;
function ImportDialog({
  companyId,
  accounts,
  initialAccount,
  onClose,
  onImported,
}: {
  companyId: string;
  accounts: Data["contas"];
  initialAccount: string;
  onClose: () => void;
  onImported: (account: string) => void;
}) {
  const refresh = useFinanceRefresh(companyId);
  const [key] = useState(() => crypto.randomUUID());
  const [account, setAccount] = useState(initialAccount);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<string[][] | null>(null);
  const [map, setMap] = useState<ColumnMap | null>(null);
  const [excluded, setExcluded] = useState<ReadonlySet<number>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const read = useMemo(() => (rows && map ? readStatement(rows, map) : null), [rows, map]);
  const lines = useMemo(
    () => (read ? read.lines.filter((_, index) => !excluded.has(index)) : []),
    [read, excluded],
  );
  const totals = lines.reduce(
    (sum, line) => {
      const value = cents(line.valor);
      return value > 0n ? { ...sum, entradas: sum.entradas + value } : { ...sum, saidas: sum.saidas - value };
    },
    { entradas: 0n, saidas: 0n },
  );
  const columns = useMemo(() => {
    if (!rows) return [];
    const first = rows.findIndex((row) => row.some((cell) => parseStatementDate(cell)));
    const header = first > 0 ? rows[first - 1] : undefined;
    const sample = rows[Math.max(first, 0)] ?? [];
    const width = Math.max(...rows.slice(0, 50).map((row) => row.length), 0);
    return Array.from({ length: width }, (_, index) => {
      const name = header?.[index] || sample[index] || "";
      return `Coluna ${index + 1}${name ? ` — ${name.slice(0, 30)}` : ""}`;
    });
  }, [rows]);
  const send = useServerFn(importStatement);
  const saving = useMutation({
    mutationFn: send,
    onSuccess: async (result) => {
      await refresh();
      toast.success(
        `${result.importados} ${result.importados === 1 ? "lançamento importado" : "lançamentos importados"}${
          result.duplicados ? ` · ${result.duplicados} já existiam e não foram repetidos` : ""
        }.`,
      );
      onImported(account);
    },
    onError: (error) => toast.error(error.message),
  });
  const busy = saving.isPending;
  async function choose(file: File | undefined) {
    setErrors({});
    setExcluded(new Set());
    setRows(null);
    setMap(null);
    setFileName(file?.name ?? "");
    if (!file) return;
    if (file.size > 2_000_000) {
      setErrors({ arquivo: "O arquivo deve ter no máximo 2 MB." });
      return;
    }
    const parsed = parseCsv(decodeCsv(await file.arrayBuffer()));
    if (!parsed.length) {
      setErrors({ arquivo: "O arquivo está vazio." });
      return;
    }
    setRows(parsed);
    setMap(guessColumns(parsed));
  }
  function submit() {
    if (!read) {
      setErrors({ arquivo: "Selecione o arquivo CSV do extrato." });
      return;
    }
    if (read.errors.length) {
      setErrors({ arquivo: "Corrija as colunas: há linhas com valor inválido." });
      return;
    }
    const parsed = statementImportSchema.safeParse({
      companyId,
      chave: key,
      conta_bancaria_id: account,
      arquivo: fileName.slice(0, 200),
      linhas: lines,
    });
    if (!parsed.success) {
      setErrors(issueMap(parsed.error.issues));
      return;
    }
    setErrors({});
    saving.mutate({ data: parsed.data });
  }
  const toggle = (index: number) => {
    const next = new Set(excluded);
    if (!next.delete(index)) next.add(index);
    setExcluded(next);
  };
  return (
    <FinanceDialog
      title="Importar extrato bancário"
      description="Escolha a conta e o arquivo CSV baixado do banco. Lançamentos já importados para a conta não são repetidos."
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy || !lines.length}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Upload />}
            Importar{lines.length ? ` ${lines.length} ${lines.length === 1 ? "lançamento" : "lançamentos"}` : ""}
          </Button>
        </>
      }
    >
      <section className="catalog-form-section">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="rec-import-account">Conta bancária</label>
            <select
              id="rec-import-account"
              value={account}
              disabled={busy}
              aria-invalid={!!errors["conta_bancaria_id"]}
              onChange={(e) => setAccount(e.target.value)}
            >
              <option value="">Selecione</option>
              {accounts
                .filter((item) => item.status === "ativo")
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.descricao}
                  </option>
                ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="rec-import-file">Arquivo CSV do extrato</label>
            <input
              id="rec-import-file"
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              disabled={busy}
              aria-invalid={!!errors["arquivo"]}
              onChange={(e) => void choose(e.target.files?.[0])}
            />
          </div>
        </div>
        {rows && map && (
          <>
            <h3 className="fin-heading">Colunas do arquivo</h3>
            <div className="form-grid rec-map">
              {mapFields.map((field) => (
                <div className="field" key={field}>
                  <label htmlFor={`rec-map-${field}`}>{columnLabels[field]}</label>
                  <select
                    id={`rec-map-${field}`}
                    value={map[field]}
                    disabled={busy}
                    onChange={(e) => {
                      setExcluded(new Set());
                      setMap({ ...map, [field]: Number(e.target.value) });
                    }}
                  >
                    <option value={-1}>Não tem</option>
                    {columns.map((label, index) => (
                      <option key={label} value={index}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <p className="order-hint">
              Use Valor quando o arquivo tem uma só coluna de valores (saídas negativas ou indicadas
              na coluna Tipo), ou Crédito e Débito quando são colunas separadas.
            </p>
          </>
        )}
        {read && (
          <>
            <p className="rec-total" role="status">
              <strong>
                {lines.length} {lines.length === 1 ? "lançamento" : "lançamentos"}
              </strong>{" "}
              · entradas <span className="fin-in">{formatMoney(totals.entradas)}</span> · saídas{" "}
              <span className="fin-out">{formatMoney(totals.saidas)}</span>
              {read.skipped > 0 &&
                ` · ${read.skipped} ${read.skipped === 1 ? "linha ignorada" : "linhas ignoradas"} (cabeçalho, saldo ou sem valor)`}
            </p>
            {read.errors.length > 0 && (
              <ul className="order-errors" role="alert">
                {read.errors.slice(0, 5).map((item) => (
                  <li key={item.row}>{item.message}</li>
                ))}
                {read.errors.length > 5 && <li>e mais {read.errors.length - 5} linhas.</li>}
              </ul>
            )}
            {lines.length > MAX_STATEMENT_LINES && (
              <p className="order-bad" role="alert">
                Importe no máximo {MAX_STATEMENT_LINES} lançamentos por arquivo. Divida o extrato em
                períodos menores.
              </p>
            )}
            {read.lines.length > 0 && (
              <div className="rec-preview" role="group" aria-label="Lançamentos do arquivo">
                <table className="data-table catalog-table">
                  <thead>
                    <tr>
                      <th>
                        <span className="sr-only">Importar</span>
                      </th>
                      <th>Data</th>
                      <th>Descrição</th>
                      <th>Documento</th>
                      <th className="order-num">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {read.lines.slice(0, 300).map((line, index) => {
                      const value = cents(line.valor);
                      return (
                        <tr key={index} className={excluded.has(index) ? "rec-off" : undefined}>
                          <td>
                            <input
                              type="checkbox"
                              checked={!excluded.has(index)}
                              disabled={busy}
                              aria-label={`Importar ${dateText(line.data)} ${line.descricao}`}
                              onChange={() => toggle(index)}
                            />
                          </td>
                          <td>{dateText(line.data)}</td>
                          <td>{line.descricao || "—"}</td>
                          <td>{line.documento || "—"}</td>
                          <td className={`order-num ${value > 0n ? "fin-in" : "fin-out"}`}>
                            {value > 0n ? "+" : "−"} {formatMoney(value < 0n ? -value : value)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {read.lines.length > 300 && (
                  <p className="order-hint rec-more">
                    Mostrando os 300 primeiros de {read.lines.length} lançamentos; todos serão
                    importados.
                  </p>
                )}
              </div>
            )}
            {rows && !read.lines.length && !read.errors.length && (
              <p className="order-bad" role="alert">
                Nenhum lançamento foi encontrado. Confira as colunas de data e de valor.
              </p>
            )}
          </>
        )}
        <ErrorList errors={errors} />
      </section>
    </FinanceDialog>
  );
}
