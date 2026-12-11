import { OrderLink } from "@/modules/orders/order-links";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FolderOpen, LoaderCircle, Plus, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSettings } from "@/modules/settings/appearance";
import { can } from "@/modules/foundation/navigation";
import {
  adjustReasons,
  canReverse,
  manualKinds,
  manualPermission,
  movementTypes,
  typeLabels,
  type ManualKind,
} from "./config";
import { costText, dateTimeText, qtyText } from "./amounts";
import { movementsOptions, stockKey } from "./queries";
import { getMovement, postManual, reverseMovement } from "./stock.functions";
import {
  manualSchema,
  movementsSearchSchema,
  reverseSchema,
  type MovementsSearch,
} from "./validation";
import {
  emptyLine,
  ErrorList,
  issueMap,
  LinesEditor,
  LocationSelect,
  Pager,
  StockDialog,
  StockGate,
  type LineDraft,
  type StockScope,
} from "./stock-ui";
type Props = { search: MovementsSearch; onSearch: (next: MovementsSearch) => void };
export function MovementsPage(props: Props) {
  return (
    <StockGate module="movimentacoes">
      {(scope) => <Movements key={scope.companyId} {...props} {...scope} />}
    </StockGate>
  );
}
function Movements({ search, onSearch, companyId, permissions }: Props & StockScope) {
  const { data, isFetching } = useSuspenseQuery(movementsOptions(companyId, search));
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  // A link from an order opens its movement through the URL.
  const shown = open ?? (search.ver || null);
  const rules = useSettings().estoque;
  // Company rules: no manual posting with stock control off; entries and exits only when allowed.
  const kinds = manualKinds.filter(
    (kind) =>
      rules.controle_ativo &&
      (kind.tipo === "ajuste" || rules.permitir_movimentacao_manual) &&
      can(permissions, "movimentacoes", manualPermission(kind.tipo)),
  );
  const update = (values: Partial<MovementsSearch>) => onSearch({ ...search, ...values, page: 1 });
  const filtered = search.tipo !== "todos" || !!search.de || !!search.ate;
  const clear = () => onSearch({ ...movementsSearchSchema.parse({}), pageSize: search.pageSize });
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Estoque</div>
          <h1>Movimentações</h1>
          <p>
            {data.total} {data.total === 1 ? "movimentação" : "movimentações"} · registros não podem
            ser editados, apenas estornados
          </p>
        </div>
        {kinds.length > 0 && (
          <Button onClick={() => setCreating(true)}>
            <Plus />
            Nova movimentação
          </Button>
        )}
      </div>
      <div className="catalog-toolbar">
        <div className="field catalog-filter">
          <label htmlFor="movement-type-filter">Tipo</label>
          <select
            id="movement-type-filter"
            value={search.tipo}
            onChange={(e) => update({ tipo: e.target.value as MovementsSearch["tipo"] })}
          >
            <option value="todos">Todos</option>
            {movementTypes.map((type) => (
              <option key={type} value={type}>
                {typeLabels[type]}
              </option>
            ))}
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="movement-from-filter">Data inicial</label>
          <input
            id="movement-from-filter"
            type="date"
            value={search.de}
            max={search.ate || undefined}
            onChange={(e) => update({ de: e.target.value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="movement-to-filter">Data final</label>
          <input
            id="movement-to-filter"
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
              <th>Tipo</th>
              <th>Origem / documento</th>
              <th className="order-num">Produtos</th>
              <th>Usuário</th>
              <th>Situação</th>
              <th className="catalog-actions-heading">Ações</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id}>
                <td className="catalog-primary-cell">{row.numero}</td>
                <td>{dateTimeText(row.data_movimento)}</td>
                <td>{typeLabels[row.tipo]}</td>
                <td>
                  <OriginLink origem={row.origem} id={row.origem_id} text={row.documento} />
                </td>
                <td className="order-num">{row.quantidade_itens}</td>
                <td>{row.usuario_nome || "—"}</td>
                <td>
                  <span className={`status-tag ${row.estornado ? "order-cancelado" : "active"}`}>
                    <span className="catalog-status-dot" />
                    {row.estornado ? "Estornada" : "Efetivada"}
                  </span>
                </td>
                <td>
                  <div className="catalog-row-actions">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Abrir movimentação ${row.numero}`}
                      onClick={() => setOpen(row.id)}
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
            <h2>
              {filtered ? "Nenhuma movimentação encontrada" : "Nenhuma movimentação registrada"}
            </h2>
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
      {creating && (
        <ManualDialog
          companyId={companyId}
          kinds={kinds.map((kind) => kind.value)}
          onClose={() => setCreating(false)}
        />
      )}
      {shown && (
        <MovementDialog
          key={shown}
          companyId={companyId}
          id={shown}
          canEstornar={can(permissions, "movimentacoes", "estornar")}
          onClose={() => {
            setOpen(null);
            if (search.ver) onSearch({ ...search, ver: "" });
          }}
        />
      )}
    </>
  );
}
function ManualDialog({
  companyId,
  kinds,
  onClose,
}: {
  companyId: string;
  kinds: ManualKind[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  // One key per opened form: a repeated submit returns the same movement instead of duplicating it.
  const [key] = useState(() => crypto.randomUUID());
  const [kind, setKind] = useState<ManualKind>(kinds[0] ?? "entrada");
  const [local, setLocal] = useState("");
  const [motivo, setMotivo] = useState("");
  const [observacao, setObservacao] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([emptyLine("l0")]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const meta = manualKinds.find((option) => option.value === kind) ?? manualKinds[0];
  const adjust = meta.tipo === "ajuste";
  const post = useServerFn(postManual);
  const posting = useMutation({
    mutationFn: post,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: stockKey(companyId) });
      toast.success("Movimentação registrada e estoque atualizado.");
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });
  function submit() {
    const parsed = manualSchema.safeParse({
      companyId,
      tipo: meta.tipo,
      sentido: meta.sentido,
      local_id: local,
      motivo,
      observacao,
      chave: key,
      itens: lines.map((line) => ({
        produto_id: line.produto_id,
        quantidade: line.quantidade,
        custo_unitario: meta.sentido === "entrada" ? line.custo_unitario : "",
      })),
    });
    if (!parsed.success) {
      setErrors(issueMap(parsed.error.issues));
      return;
    }
    setErrors({});
    posting.mutate({ data: parsed.data });
  }
  return (
    <StockDialog
      title="Nova movimentação"
      description="A movimentação e o saldo são gravados juntos; depois de confirmada, só pode ser estornada."
      busy={posting.isPending}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="outline" disabled={posting.isPending} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={posting.isPending}>
            {posting.isPending && <LoaderCircle className="animate-spin" />}
            Confirmar movimentação
          </Button>
        </>
      }
    >
      <section className="catalog-form-section">
        <h2>Operação</h2>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="manual-kind">Tipo</label>
            <select
              id="manual-kind"
              value={kind}
              disabled={posting.isPending}
              onChange={(e) => setKind(e.target.value as ManualKind)}
            >
              {manualKinds
                .filter((option) => kinds.includes(option.value))
                .map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="manual-location">Local de estoque</label>
            <LocationSelect
              companyId={companyId}
              id="manual-location"
              value={local}
              emptyLabel="Local padrão"
              disabled={posting.isPending}
              onChange={setLocal}
            />
          </div>
          <div className="field">
            <label htmlFor="manual-reason">Motivo{adjust ? "" : " (opcional)"}</label>
            {adjust ? (
              <select
                id="manual-reason"
                value={motivo}
                disabled={posting.isPending}
                aria-invalid={!!errors["motivo"]}
                onChange={(e) => setMotivo(e.target.value)}
              >
                <option value="">Selecione o motivo</option>
                {adjustReasons.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="manual-reason"
                value={motivo}
                maxLength={200}
                disabled={posting.isPending}
                onChange={(e) => setMotivo(e.target.value)}
              />
            )}
          </div>
          <div className="field catalog-field-wide">
            <label htmlFor="manual-note">Observação{adjust ? "" : " (opcional)"}</label>
            <textarea
              id="manual-note"
              rows={2}
              maxLength={1000}
              value={observacao}
              disabled={posting.isPending}
              aria-invalid={!!errors["observacao"]}
              onChange={(e) => setObservacao(e.target.value)}
            />
          </div>
        </div>
      </section>
      <section className="catalog-form-section">
        <h2>Produtos</h2>
        <LinesEditor
          companyId={companyId}
          lines={lines}
          onChange={setLines}
          withCost={meta.sentido === "entrada"}
          disabled={posting.isPending}
          errors={errors}
        />
        <ErrorList errors={errors} />
      </section>
    </StockDialog>
  );
}
export function MovementDialog({
  companyId,
  id,
  canEstornar,
  onClose,
}: {
  companyId: string;
  id: string;
  canEstornar: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const load = useServerFn(getMovement);
  const detail = useQuery({
    queryKey: [...stockKey(companyId), "movimentacao", id],
    queryFn: () => load({ data: { companyId, id } }),
  });
  const [reversing, setReversing] = useState(false);
  const [motivo, setMotivo] = useState("");
  const reverse = useServerFn(reverseMovement);
  const reversal = useMutation({
    mutationFn: reverse,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: stockKey(companyId) }),
        queryClient.invalidateQueries({ queryKey: ["orders", companyId] }),
      ]);
      toast.success("Movimentação estornada.");
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });
  const doc = detail.data;
  function submit() {
    const parsed = reverseSchema.safeParse({ companyId, id, motivo });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Confira o motivo.");
      return;
    }
    reversal.mutate({ data: parsed.data });
  }
  return (
    <StockDialog
      title={doc ? `Movimentação nº ${doc.numero}` : "Movimentação"}
      description={
        doc
          ? `${typeLabels[doc.tipo]} · ${dateTimeText(doc.data_movimento)} · ${doc.usuario_nome || "Usuário"}`
          : "Carregando..."
      }
      busy={reversal.isPending}
      onClose={onClose}
      onSubmit={reversing ? submit : undefined}
      footer={
        <>
          <Button type="button" variant="outline" disabled={reversal.isPending} onClick={onClose}>
            Fechar
          </Button>
          {doc && canEstornar && canReverse(doc) && !reversing && (
            <Button type="button" variant="outline" onClick={() => setReversing(true)}>
              <Undo2 />
              Estornar
            </Button>
          )}
          {reversing && (
            <Button type="submit" variant="destructive" disabled={reversal.isPending}>
              {reversal.isPending && <LoaderCircle className="animate-spin" />}
              Confirmar estorno
            </Button>
          )}
        </>
      }
    >
      {detail.isPending && (
        <div className="p-6 text-muted-foreground" role="status">
          <LoaderCircle className="animate-spin" size={18} />
        </div>
      )}
      {detail.isError && (
        <p className="error-message" role="alert">
          {detail.error.message}
        </p>
      )}
      {doc && (
        <>
          <section className="catalog-form-section">
            <h2>Origem</h2>
            <p className="text-sm">
              <OriginLink origem={doc.origem} id={doc.origem_id} text={doc.documento} />
            </p>
            {doc.motivo && <p className="order-hint">Motivo: {doc.motivo}</p>}
            {doc.observacao && <p className="order-hint">Observação: {doc.observacao}</p>}
            {doc.estornado && (
              <p className="order-hint">Estornada em {dateTimeText(doc.estornado_em)}.</p>
            )}
          </section>
          <section className="catalog-form-section">
            <h2>Produtos movimentados</h2>
            <div className="order-scroll">
              <table className="order-lines stock-lines">
                <thead>
                  <tr>
                    <th>Produto</th>
                    <th>Local</th>
                    <th className="order-num">Quantidade</th>
                    <th className="order-num">Saldo no local</th>
                    <th className="order-num">Custo</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.linhas.map((line) => (
                    <tr key={line.id}>
                      <td>
                        {line.produto_codigo} — {line.produto_descricao}
                      </td>
                      <td>{line.local_nome}</td>
                      <td className={`order-num ${line.entrada ? "order-ok" : "order-bad"}`}>
                        {line.entrada ? "+" : "-"}
                        {qtyText(line.quantidade)} {line.unidade}
                      </td>
                      <td className="order-num">{qtyText(line.saldo_local)}</td>
                      <td className="order-num">{costText(line.custo_unitario)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {reversing && (
            <section className="catalog-form-section">
              <h2>Estorno</h2>
              <div className="field">
                <label htmlFor="reverse-reason">Motivo do estorno</label>
                <textarea
                  id="reverse-reason"
                  rows={2}
                  maxLength={500}
                  value={motivo}
                  disabled={reversal.isPending}
                  onChange={(e) => setMotivo(e.target.value)}
                />
              </div>
              <p className="order-hint">
                O estorno cria uma nova movimentação inversa; o registro original é mantido.
              </p>
            </section>
          )}
        </>
      )}
    </StockDialog>
  );
}
/** A movement posted by an order links back to that order. */
function OriginLink({ origem, id, text }: { origem: string; id: string | null; text: string }) {
  if (id && (origem === "pedido_entrada" || origem === "pedido_saida"))
    return (
      <OrderLink
        kind={origem === "pedido_entrada" ? "entrada" : "saida"}
        id={id}
        className="order-number-link"
      >
        {text || "Pedido"}
      </OrderLink>
    );
  return <span title={text}>{text || "—"}</span>;
}
