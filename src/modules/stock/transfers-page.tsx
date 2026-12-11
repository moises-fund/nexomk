import { useSettings } from "@/modules/settings/appearance";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Ban, Check, FolderOpen, LoaderCircle, MapPin, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { can } from "@/modules/foundation/navigation";
import { dateText, todayIso } from "@/modules/orders/money";
import { statusClass, transferStatusLabels } from "./config";
import { dateTimeText, qtyText } from "./amounts";
import { locationsOptions, stockKey, transfersOptions } from "./queries";
import { changeTransfer, getTransfer, saveLocation, saveTransfer } from "./stock.functions";
import { locationSchema, transferSchema, type PageSearch } from "./validation";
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
type Props = { search: PageSearch; onSearch: (next: PageSearch) => void };
export function TransfersPage(props: Props) {
  return (
    <StockGate module="transferencias">
      {(scope) => <Transfers key={scope.companyId} {...props} {...scope} />}
    </StockGate>
  );
}
function Transfers({ search, onSearch, companyId, permissions }: Props & StockScope) {
  const { data, isFetching } = useSuspenseQuery(transfersOptions(companyId, search.page));
  const [creating, setCreating] = useState(false);
  const [locations, setLocations] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const rules = useSettings().estoque;
  const enabled = rules.controle_ativo && rules.permitir_transferencia;
  const canCreate = enabled && can(permissions, "transferencias", "criar");
  const canLocations =
    can(permissions, "estoque-atual", "criar") || can(permissions, "estoque-atual", "editar");
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Estoque</div>
          <h1>Transferências</h1>
          <p>
            {data.total} {data.total === 1 ? "transferência" : "transferências"} entre locais de
            estoque
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canLocations && (
            <Button variant="outline" onClick={() => setLocations(true)}>
              <MapPin />
              Locais de estoque
            </Button>
          )}
          {canCreate && (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              Nova transferência
            </Button>
          )}
        </div>
      </div>
      <div className="data-table-wrap catalog-table-wrap" aria-busy={isFetching}>
        <table className="data-table catalog-table">
          <thead>
            <tr>
              <th>Número</th>
              <th>Data</th>
              <th>Origem</th>
              <th>Destino</th>
              <th className="order-num">Produtos</th>
              <th>Usuário</th>
              <th>Status</th>
              <th className="catalog-actions-heading">Ações</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id}>
                <td className="catalog-primary-cell">{row.numero}</td>
                <td>{dateText(row.data_transferencia)}</td>
                <td>{row.local_origem_nome}</td>
                <td>{row.local_destino_nome}</td>
                <td className="order-num">{row.quantidade_itens}</td>
                <td>{row.criado_por_nome || "—"}</td>
                <td>
                  <span className={`status-tag ${statusClass[row.status] ?? ""}`}>
                    <span className="catalog-status-dot" />
                    {transferStatusLabels[row.status]}
                  </span>
                </td>
                <td>
                  <div className="catalog-row-actions">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Abrir transferência ${row.numero}`}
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
      {creating && (
        <NewTransfer
          companyId={companyId}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setOpen(id);
          }}
        />
      )}
      {open && (
        <TransferDialog
          companyId={companyId}
          id={open}
          canPost={enabled && can(permissions, "transferencias", "aprovar")}
          canCancel={can(permissions, "transferencias", "cancelar")}
          onClose={() => setOpen(null)}
        />
      )}
      {locations && (
        <LocationsDialog
          companyId={companyId}
          canCreate={can(permissions, "estoque-atual", "criar")}
          canEdit={can(permissions, "estoque-atual", "editar")}
          onClose={() => setLocations(false)}
        />
      )}
    </>
  );
}
function NewTransfer({
  companyId,
  onClose,
  onCreated,
}: {
  companyId: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([emptyLine("l0")]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useServerFn(saveTransfer);
  const saving = useMutation({
    mutationFn: save,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: stockKey(companyId) });
      toast.success("Transferência salva como rascunho.");
      onCreated(result.id);
    },
    onError: (error) => toast.error(error.message),
  });
  function submit() {
    const parsed = transferSchema.safeParse({
      companyId,
      local_origem_id: origin,
      local_destino_id: destination,
      data_transferencia: date,
      observacao: note,
      itens: lines.map((line) => ({ produto_id: line.produto_id, quantidade: line.quantidade })),
    });
    if (!parsed.success) {
      setErrors(issueMap(parsed.error.issues));
      return;
    }
    setErrors({});
    saving.mutate({ data: parsed.data });
  }
  return (
    <StockDialog
      title="Nova transferência"
      description="A transferência é salva como rascunho e só movimenta o estoque quando for efetivada."
      busy={saving.isPending}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="outline" disabled={saving.isPending} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving.isPending}>
            {saving.isPending && <LoaderCircle className="animate-spin" />}
            Salvar rascunho
          </Button>
        </>
      }
    >
      <section className="catalog-form-section">
        <h2>Locais</h2>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="transfer-origin">Estoque de origem</label>
            <LocationSelect
              companyId={companyId}
              id="transfer-origin"
              value={origin}
              emptyLabel="Selecione"
              disabled={saving.isPending}
              invalid={!!errors["local_origem_id"]}
              onChange={setOrigin}
            />
          </div>
          <div className="field">
            <label htmlFor="transfer-destination">Estoque de destino</label>
            <LocationSelect
              companyId={companyId}
              id="transfer-destination"
              value={destination}
              emptyLabel="Selecione"
              disabled={saving.isPending}
              invalid={!!errors["local_destino_id"]}
              onChange={setDestination}
            />
          </div>
          <div className="field">
            <label htmlFor="transfer-date">Data</label>
            <input
              id="transfer-date"
              type="date"
              value={date}
              disabled={saving.isPending}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="field catalog-field-wide">
            <label htmlFor="transfer-note">Observação (opcional)</label>
            <textarea
              id="transfer-note"
              rows={2}
              maxLength={1000}
              value={note}
              disabled={saving.isPending}
              onChange={(e) => setNote(e.target.value)}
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
          withCost={false}
          disabled={saving.isPending}
          errors={errors}
        />
        <ErrorList errors={errors} />
      </section>
    </StockDialog>
  );
}
function TransferDialog({
  companyId,
  id,
  canPost,
  canCancel,
  onClose,
}: {
  companyId: string;
  id: string;
  canPost: boolean;
  canCancel: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const load = useServerFn(getTransfer);
  const detail = useQuery({
    queryKey: [...stockKey(companyId), "transferencia", id],
    queryFn: () => load({ data: { companyId, id } }),
  });
  const change = useServerFn(changeTransfer);
  const changing = useMutation({
    mutationFn: change,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: stockKey(companyId) });
      toast.success(
        result.status === "efetivada"
          ? "Transferência efetivada: saída na origem e entrada no destino."
          : "Transferência cancelada.",
      );
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });
  const transfer = detail.data;
  const draft = transfer?.status === "rascunho";
  return (
    <StockDialog
      title={transfer ? `Transferência nº ${transfer.numero}` : "Transferência"}
      description={
        transfer
          ? `${transfer.local_origem_nome} → ${transfer.local_destino_nome} · ${transferStatusLabels[transfer.status]}`
          : "Carregando..."
      }
      busy={changing.isPending}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="outline" disabled={changing.isPending} onClick={onClose}>
            Fechar
          </Button>
          {draft && canCancel && (
            <Button
              type="button"
              variant="outline"
              className="text-destructive"
              disabled={changing.isPending}
              onClick={() => changing.mutate({ data: { companyId, id, acao: "cancelar" } })}
            >
              <Ban />
              Cancelar transferência
            </Button>
          )}
          {draft && canPost && (
            <Button
              type="button"
              disabled={changing.isPending}
              onClick={() => changing.mutate({ data: { companyId, id, acao: "efetivar" } })}
            >
              {changing.isPending ? <LoaderCircle className="animate-spin" /> : <Check />}
              Efetivar transferência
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
      {transfer && (
        <>
          <section className="catalog-form-section">
            <h2>Dados</h2>
            <p className="text-sm">
              Data: {dateText(transfer.data_transferencia)} · Criada por{" "}
              {transfer.criado_por_nome || "usuário"} em {dateTimeText(transfer.created_at)}
            </p>
            {transfer.efetivado_em && (
              <p className="order-hint">
                Efetivada por {transfer.efetivado_por_nome || "usuário"} em{" "}
                {dateTimeText(transfer.efetivado_em)}.
              </p>
            )}
            {transfer.status === "estornada" && (
              <p className="order-hint">A movimentação desta transferência foi estornada.</p>
            )}
            {transfer.observacao && <p className="order-hint">Observação: {transfer.observacao}</p>}
          </section>
          <section className="catalog-form-section">
            <h2>Produtos</h2>
            <div className="order-scroll">
              <table className="order-lines stock-lines">
                <thead>
                  <tr>
                    <th>Produto</th>
                    <th className="order-num">Quantidade</th>
                  </tr>
                </thead>
                <tbody>
                  {transfer.itens.map((item) => (
                    <tr key={item.id}>
                      <td>
                        {item.produto_codigo} — {item.produto_descricao}
                      </td>
                      <td className="order-num">
                        {qtyText(item.quantidade)} {item.unidade}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </StockDialog>
  );
}
type LocationDraft = {
  id: string | null;
  nome: string;
  descricao: string;
  status: "ativo" | "inativo";
  padrao: boolean;
};
const newLocation: LocationDraft = {
  id: null,
  nome: "",
  descricao: "",
  status: "ativo",
  padrao: false,
};
function LocationsDialog({
  companyId,
  canCreate,
  canEdit,
  onClose,
}: {
  companyId: string;
  canCreate: boolean;
  canEdit: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const locations = useQuery(locationsOptions(companyId));
  const [draft, setDraft] = useState<LocationDraft | null>(null);
  const save = useServerFn(saveLocation);
  const saving = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: stockKey(companyId) });
      toast.success("Local de estoque salvo.");
      setDraft(null);
    },
    onError: (error) => toast.error(error.message),
  });
  function submit() {
    if (!draft) return;
    const parsed = locationSchema.safeParse({ companyId, ...draft });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Confira os dados.");
      return;
    }
    saving.mutate({ data: parsed.data });
  }
  return (
    <StockDialog
      title="Locais de estoque"
      description="Cada local mantém seu próprio saldo; o local padrão recebe os lançamentos dos pedidos."
      busy={saving.isPending}
      onClose={onClose}
      onSubmit={draft ? submit : undefined}
      footer={
        draft ? (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={saving.isPending}
              onClick={() => setDraft(null)}
            >
              Voltar
            </Button>
            <Button type="submit" disabled={saving.isPending}>
              {saving.isPending && <LoaderCircle className="animate-spin" />}
              Salvar local
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={onClose}>
              Fechar
            </Button>
            {canCreate && (
              <Button type="button" onClick={() => setDraft(newLocation)}>
                <Plus />
                Novo local
              </Button>
            )}
          </>
        )
      }
    >
      {draft ? (
        <section className="catalog-form-section">
          <h2>{draft.id ? "Editar local" : "Novo local"}</h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="location-name">Nome</label>
              <input
                id="location-name"
                value={draft.nome}
                maxLength={100}
                disabled={saving.isPending}
                onChange={(e) => setDraft({ ...draft, nome: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="location-status">Status</label>
              <select
                id="location-status"
                value={draft.status}
                disabled={saving.isPending}
                onChange={(e) =>
                  setDraft({ ...draft, status: e.target.value as LocationDraft["status"] })
                }
              >
                <option value="ativo">Ativo</option>
                <option value="inativo">Inativo</option>
              </select>
            </div>
            <div className="field catalog-field-wide">
              <label htmlFor="location-description">Descrição (opcional)</label>
              <input
                id="location-description"
                value={draft.descricao}
                maxLength={500}
                disabled={saving.isPending}
                onChange={(e) => setDraft({ ...draft, descricao: e.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-sm catalog-field-wide">
              <input
                type="checkbox"
                checked={draft.padrao}
                disabled={saving.isPending}
                onChange={(e) => setDraft({ ...draft, padrao: e.target.checked })}
              />
              Usar como local padrão
            </label>
          </div>
        </section>
      ) : (
        <section className="catalog-form-section">
          <h2>Locais cadastrados</h2>
          <div className="order-scroll">
            <table className="order-lines stock-lines">
              <thead>
                <tr>
                  <th>Local</th>
                  <th>Status</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {locations.data?.map((location) => (
                  <tr key={location.id}>
                    <td>
                      {location.nome}
                      {location.padrao ? " (padrão)" : ""}
                    </td>
                    <td>{location.status === "ativo" ? "Ativo" : "Inativo"}</td>
                    <td>
                      {canEdit && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          title="Editar local"
                          aria-label={`Editar local ${location.nome}`}
                          onClick={() =>
                            setDraft({
                              id: location.id,
                              nome: location.nome,
                              descricao: location.descricao,
                              status: location.status === "inativo" ? "inativo" : "ativo",
                              padrao: location.padrao,
                            })
                          }
                        >
                          <Pencil />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </StockDialog>
  );
}
