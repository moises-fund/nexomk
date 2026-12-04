import { useState } from "react";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, FolderOpen, LoaderCircle, Plus, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { can } from "@/modules/foundation/navigation";
import { dateText, todayIso } from "@/modules/orders/money";
import { signedMoney } from "./calc";
import { createTransfer, reverseTransfer } from "./finance.functions";
import {
  AccountSelect,
  CategorySelect,
  ErrorList,
  FinanceDialog,
  FinanceGate,
  issueMap,
  Pager,
  ReasonDialog,
  useFinanceRefresh,
  type FinanceScope,
} from "./finance-ui";
import { financeTransfersOptions } from "./queries";
import { transferSchema, type PageSearch } from "./validation";
type Props = { search: PageSearch; onSearch: (next: PageSearch) => void };
export function FinanceTransfersPage(props: Props) {
  return (
    <FinanceGate module="transferencias-financeiras">
      {(scope) => <Transfers key={scope.companyId} {...props} {...scope} />}
    </FinanceGate>
  );
}
function Transfers({ search, onSearch, companyId, permissions }: Props & FinanceScope) {
  const { data, isFetching } = useSuspenseQuery(financeTransfersOptions(companyId, search.page));
  const refresh = useFinanceRefresh(companyId);
  const [creating, setCreating] = useState(false);
  const [reversing, setReversing] = useState<string | null>(null);
  const reverse = useServerFn(reverseTransfer);
  const reverseMutation = useMutation({
    mutationFn: reverse,
    onSuccess: async () => {
      await refresh();
      toast.success("Transferência estornada.");
      setReversing(null);
    },
    onError: (error) => toast.error(error.message),
  });
  const canReverse = can(permissions, "transferencias-financeiras", "estornar");
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Financeiro</div>
          <h1>Transferências entre contas</h1>
          <p>
            {data.total} {data.total === 1 ? "transferência" : "transferências"} · cada uma gera uma
            saída e uma entrada ligadas
          </p>
        </div>
        {can(permissions, "transferencias-financeiras", "criar") && (
          <Button onClick={() => setCreating(true)}>
            <Plus />
            Nova transferência
          </Button>
        )}
      </div>
      <div className="data-table-wrap catalog-table-wrap" aria-busy={isFetching}>
        <table className="data-table catalog-table">
          <thead>
            <tr>
              <th>Número</th>
              <th>Data</th>
              <th>Origem → destino</th>
              <th>Descrição</th>
              <th className="order-num">Valor</th>
              <th>Usuário</th>
              <th className="catalog-actions-heading">Ações</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id}>
                <td className="catalog-primary-cell">{row.numero}</td>
                <td>{dateText(row.data_transferencia)}</td>
                <td>
                  <span className="fin-route">
                    {row.conta_origem_nome}
                    <ArrowRight size={13} aria-label="para" />
                    {row.conta_destino_nome}
                  </span>
                </td>
                <td>{row.descricao || "—"}</td>
                <td className="order-num order-strong">{signedMoney(row.valor)}</td>
                <td>{row.usuario_nome || "—"}</td>
                <td>
                  <div className="catalog-row-actions">
                    {row.estornada_em ? (
                      <span className="status-tag fin-cancelado" title={row.motivo_estorno}>
                        Estornada
                      </span>
                    ) : (
                      canReverse && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          aria-label={`Estornar transferência ${row.numero}`}
                          onClick={() => setReversing(row.id)}
                        >
                          <Undo2 />
                          Estornar
                        </Button>
                      )
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.rows.length && (
          <div className="catalog-empty">
            <FolderOpen size={34} />
            <h2>Nenhuma transferência registrada</h2>
          </div>
        )}
      </div>
      <Pager
        page={search.page}
        pageSize={data.pageSize}
        total={data.total}
        busy={isFetching}
        onPage={(page) => onSearch({ page })}
      />
      {creating && <NewTransfer companyId={companyId} onClose={() => setCreating(false)} />}
      {reversing && (
        <ReasonDialog
          title="Estornar transferência"
          description="A transferência continua registrada e dois movimentos inversos são lançados hoje."
          confirmLabel="Estornar transferência"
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
function NewTransfer({ companyId, onClose }: { companyId: string; onClose: () => void }) {
  const refresh = useFinanceRefresh(companyId);
  const [key] = useState(() => crypto.randomUUID());
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [value, setValue] = useState("");
  const [date, setDate] = useState(todayIso());
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = useServerFn(createTransfer);
  const saving = useMutation({
    mutationFn: create,
    onSuccess: async () => {
      await refresh();
      toast.success("Transferência registrada.");
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });
  const busy = saving.isPending;
  function submit() {
    const parsed = transferSchema.safeParse({
      companyId,
      chave: key,
      conta_origem_id: origin,
      conta_destino_id: destination,
      valor: value,
      data_transferencia: date,
      categoria_id: category,
      descricao: description,
    });
    if (!parsed.success) {
      setErrors(issueMap(parsed.error.issues));
      return;
    }
    setErrors({});
    saving.mutate({ data: parsed.data });
  }
  return (
    <FinanceDialog
      title="Nova transferência"
      description="A saída da conta de origem e a entrada na conta de destino são gravadas juntas."
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            {busy && <LoaderCircle className="animate-spin" />}
            Transferir
          </Button>
        </>
      }
    >
      <section className="catalog-form-section">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="fin-transfer-origin">Conta de origem</label>
            <AccountSelect
              companyId={companyId}
              id="fin-transfer-origin"
              value={origin}
              emptyLabel="Selecione"
              disabled={busy}
              invalid={!!errors["conta_origem_id"]}
              onChange={setOrigin}
            />
          </div>
          <div className="field">
            <label htmlFor="fin-transfer-destination">Conta de destino</label>
            <AccountSelect
              companyId={companyId}
              id="fin-transfer-destination"
              value={destination}
              emptyLabel="Selecione"
              disabled={busy}
              invalid={!!errors["conta_destino_id"]}
              onChange={setDestination}
            />
          </div>
          <div className="field">
            <label htmlFor="fin-transfer-value">Valor</label>
            <input
              id="fin-transfer-value"
              inputMode="decimal"
              placeholder="0,00"
              value={value}
              disabled={busy}
              aria-invalid={!!errors["valor"]}
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="fin-transfer-date">Data</label>
            <input
              id="fin-transfer-date"
              type="date"
              max={todayIso()}
              value={date}
              disabled={busy}
              aria-invalid={!!errors["data_transferencia"]}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="fin-transfer-category">Categoria (opcional)</label>
            <CategorySelect
              companyId={companyId}
              id="fin-transfer-category"
              type="transferencia"
              value={category}
              emptyLabel="Sem categoria"
              disabled={busy}
              onChange={setCategory}
            />
          </div>
          <div className="field catalog-field-wide">
            <label htmlFor="fin-transfer-description">Descrição (opcional)</label>
            <input
              id="fin-transfer-description"
              maxLength={200}
              value={description}
              disabled={busy}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        <ErrorList errors={errors} />
      </section>
    </FinanceDialog>
  );
}
