import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Copy, LoaderCircle, Power, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { can } from "@/modules/foundation/navigation";
import { HISTORY_MODULE, modeLabels, PRICE_MODULE } from "./config";
import { TableHistory } from "./history-page";
import { ItemsSection } from "./items-section";
import { LinkEditor, type LinkDraft } from "./link-editor";
import { savePriceLinks, savePriceTable, setPriceTableStatus, type TableDetail } from "./pricing.functions";
import {
  dateTime,
  ErrorList,
  errorsOf,
  PriceGate,
  ReasonDialog,
  ReasonField,
  SituationTag,
  usePriceWrite,
  validityText,
  type PriceScope,
} from "./pricing-ui";
import { tableOptions } from "./queries";
import { DuplicateDialog, Validity } from "./table-dialogs";
import { linksSchema, tableSchema } from "./validation";
const tabs = [
  { key: "dados", label: "Dados gerais" },
  { key: "produtos", label: "Produtos e preços" },
  { key: "vinculacoes", label: "Vinculações" },
  { key: "historico", label: "Histórico" },
] as const;
type Props = { id: string; tab: string; onTab: (tab: string) => void };
export function PriceTablePage(props: Props) {
  return (
    <PriceGate module={PRICE_MODULE}>
      {(scope) => <Detail key={`${scope.companyId}-${props.id}`} {...props} {...scope} />}
    </PriceGate>
  );
}
function Detail({ id, tab, onTab, companyId, permissions }: Props & PriceScope) {
  const { data } = useSuspenseQuery(tableOptions(companyId, id));
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<"copy" | "status" | null>(null);
  const allowed = tabs.filter((item) => item.key !== "historico" || can(permissions, HISTORY_MODULE));
  const current = allowed.find((item) => item.key === tab)?.key ?? "produtos";
  const active = data.status === "ativa";
  const status = usePriceWrite(
    useServerFn(setPriceTableStatus),
    companyId,
    active ? "Tabela inativada." : "Tabela ativada.",
    () => setDialog(null),
  );
  const allow = (action: string) => can(permissions, PRICE_MODULE, action);
  const linked =
    data.modalidade === "vendedor"
      ? `${data.vendedores.length} vendedor(es)`
      : data.modalidade === "cliente"
        ? `${data.clientes.length} cliente(s)`
        : "";
  return (
    <>
      <div className="page-heading">
        <div>
          <Link to="/comercial/tabelas-precos" className="order-back">
            <ArrowLeft size={14} />
            Tabelas de preços
          </Link>
          <h1>{data.nome}</h1>
          <p>
            Código {data.codigo} · {modeLabels[data.modalidade]}
            {linked ? ` (${linked})` : ""} · {validityText(data.inicio, data.fim)}
          </p>
        </div>
        <SituationTag situation={data.situacao} />
      </div>
      <div className="order-tools">
        {allow("duplicar") && (
          <Button variant="outline" size="sm" onClick={() => setDialog("copy")}>
            <Copy />
            Duplicar
          </Button>
        )}
        {allow("inativar") && (
          <Button variant="outline" size="sm" onClick={() => setDialog("status")}>
            <Power />
            {active ? "Inativar" : "Ativar"}
          </Button>
        )}
      </div>
      <div className="price-tabs" role="tablist" aria-label="Seções da tabela">
        {allowed.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={current === item.key}
            onClick={() => onTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={tabs.find((item) => item.key === current)?.label}>
        {current === "dados" && (
          <General key={data.updated_at} companyId={companyId} table={data} canEdit={allow("editar")} />
        )}
        {current === "produtos" && (
          <ItemsSection
            companyId={companyId}
            table={data}
            canPrice={allow("precificar")}
            canAdjust={allow("reajustar")}
          />
        )}
        {current === "vinculacoes" && (
          <LinksTab key={data.updated_at} companyId={companyId} table={data} canEdit={allow("vincular")} />
        )}
        {current === "historico" && <TableHistory companyId={companyId} tableId={id} />}
      </div>
      {dialog === "copy" && (
        <DuplicateDialog
          companyId={companyId}
          table={data}
          onClose={() => setDialog(null)}
          onDone={(next) =>
            void navigate({
              to: "/comercial/tabelas-precos/$id",
              params: { id: next },
              search: { aba: "vinculacoes" },
            })
          }
        />
      )}
      {dialog === "status" && (
        <ReasonDialog
          title={active ? "Inativar esta tabela?" : "Ativar esta tabela?"}
          description={
            active
              ? "Ela deixa de ser aplicada nos próximos pedidos. Pedidos já registrados e o histórico não mudam."
              : "Ela volta a ser aplicada conforme a validade e as vinculações."
          }
          label={active ? "Inativar" : "Ativar"}
          required={active}
          destructive={active}
          busy={status.isPending}
          onClose={() => setDialog(null)}
          onConfirm={(motivo) =>
            status.mutate({ data: { companyId, id, status: active ? "inativa" : "ativa", motivo } })
          }
        />
      )}
    </>
  );
}
function General({ companyId, table, canEdit }: { companyId: string; table: TableDetail; canEdit: boolean }) {
  const initial = {
    nome: table.nome,
    descricao: table.descricao,
    observacoes: table.observacoes,
    inicio: table.inicio,
    fim: table.fim ?? "",
  };
  const [draft, setDraft] = useState(initial);
  const [motivo, setMotivo] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const saving = usePriceWrite(useServerFn(savePriceTable), companyId, "Tabela salva.");
  const off = !canEdit || saving.isPending;
  const set = (values: Partial<typeof draft>) => setDraft({ ...draft, ...values });
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  return (
    <form
      noValidate
      className="form-section"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = tableSchema.safeParse({
          companyId,
          id: table.id,
          ...draft,
          modalidade: table.modalidade,
          vendedores: [],
          clientes: [],
          motivo,
        });
        if (!parsed.success) return setErrors(errorsOf(parsed.error));
        setErrors({});
        saving.mutate({ data: parsed.data });
      }}
    >
      <div className="form-grid">
        <div className="field catalog-field-wide">
          <label htmlFor="price-name">Nome da tabela *</label>
          <input id="price-name" maxLength={100} value={draft.nome} disabled={off} aria-invalid={!!errors["nome"]} onChange={(e) => set({ nome: e.target.value })} />
        </div>
        <Validity value={draft} onChange={set} disabled={off} errors={errors} />
        <div className="field catalog-field-wide">
          <label htmlFor="price-description">Descrição</label>
          <input id="price-description" maxLength={300} value={draft.descricao} disabled={off} onChange={(e) => set({ descricao: e.target.value })} />
        </div>
        <div className="field catalog-field-wide">
          <label htmlFor="price-notes">Observações</label>
          <textarea id="price-notes" className="order-textarea" rows={3} maxLength={2000} value={draft.observacoes} disabled={off} onChange={(e) => set({ observacoes: e.target.value })} />
        </div>
        {dirty && <ReasonField value={motivo} onChange={setMotivo} disabled={off} />}
      </div>
      <ErrorList errors={errors} />
      <p className="settings-note">
        Criada por {table.criado_por_nome || "—"} em {dateTime(table.created_at)}. Última atualização por{" "}
        {table.atualizado_por_nome || "—"} em {dateTime(table.updated_at)}.
      </p>
      {canEdit && (
        <div className="form-actions">
          <Button type="submit" disabled={off || !dirty}>
            {saving.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
            Salvar
          </Button>
        </div>
      )}
    </form>
  );
}
function LinksTab({ companyId, table, canEdit }: { companyId: string; table: TableDetail; canEdit: boolean }) {
  const [draft, setDraft] = useState<LinkDraft>({
    modalidade: table.modalidade,
    vendedores: table.vendedores.map((item) => item.id),
    clientes: table.clientes.map(({ id, nome }) => ({ id, nome })),
  });
  const [motivo, setMotivo] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const saving = usePriceWrite(useServerFn(savePriceLinks), companyId, "Vinculações salvas.");
  return (
    <form
      noValidate
      className="form-section"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = linksSchema.safeParse({
          companyId,
          id: table.id,
          modalidade: draft.modalidade,
          vendedores: draft.modalidade === "vendedor" ? draft.vendedores : [],
          clientes: draft.modalidade === "cliente" ? draft.clientes.map((item) => item.id) : [],
          motivo,
        });
        if (!parsed.success) return setErrors(errorsOf(parsed.error));
        setErrors({});
        saving.mutate({ data: parsed.data });
      }}
    >
      <LinkEditor companyId={companyId} value={draft} onChange={setDraft} disabled={!canEdit || saving.isPending} />
      <ErrorList errors={errors} />
      {saving.isError && (
        <p className="error-message" role="alert">
          {saving.error.message}
        </p>
      )}
      {canEdit && (
        <>
          <ReasonField value={motivo} onChange={setMotivo} disabled={saving.isPending} />
          <div className="form-actions">
            <Button type="submit" disabled={saving.isPending}>
              {saving.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
              Salvar vinculações
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
