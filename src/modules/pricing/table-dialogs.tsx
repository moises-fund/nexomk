import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { todayIso } from "@/modules/orders/money";
import { duplicatePriceTable, savePriceTable } from "./pricing.functions";
import { LinkEditor, type LinkDraft } from "./link-editor";
import { DialogButtons, ErrorList, errorsOf, PriceDialog, Section, usePriceWrite } from "./pricing-ui";
import { duplicateSchema, tableSchema } from "./validation";
type Done = (id: string) => void;
export function NewTableDialog({
  companyId,
  canLink,
  onClose,
  onDone,
}: {
  companyId: string;
  canLink: boolean;
  onClose: () => void;
  onDone: Done;
}) {
  const [draft, setDraft] = useState({
    nome: "",
    descricao: "",
    observacoes: "",
    inicio: todayIso(),
    fim: "",
  });
  const [links, setLinks] = useState<LinkDraft>({ modalidade: "avulsa", vendedores: [], clientes: [] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const saving = usePriceWrite(useServerFn(savePriceTable), companyId, "Tabela criada.", (result) =>
    onDone(result.id),
  );
  const busy = saving.isPending;
  const set = (values: Partial<typeof draft>) => setDraft({ ...draft, ...values });
  function submit() {
    const parsed = tableSchema.safeParse({
      companyId,
      id: null,
      ...draft,
      modalidade: links.modalidade,
      vendedores: links.modalidade === "vendedor" ? links.vendedores : [],
      clientes: links.modalidade === "cliente" ? links.clientes.map((client) => client.id) : [],
    });
    if (!parsed.success) return setErrors(errorsOf(parsed.error));
    setErrors({});
    saving.mutate({ data: parsed.data });
  }
  return (
    <PriceDialog
      title="Nova tabela de preços"
      description="O código é gerado automaticamente. Depois de criar, inclua os produtos e preços."
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={<DialogButtons busy={busy} label="Criar tabela" onClose={onClose} />}
    >
      <Section title="Dados gerais">
        <div className="field catalog-field-wide">
          <label htmlFor="price-name">Nome da tabela *</label>
          <input
            id="price-name"
            maxLength={100}
            placeholder="Ex.: Tabela Atacado"
            value={draft.nome}
            disabled={busy}
            aria-invalid={!!errors["nome"]}
            onChange={(e) => set({ nome: e.target.value })}
          />
        </div>
        <Validity value={draft} onChange={set} disabled={busy} errors={errors} />
        <div className="field catalog-field-wide">
          <label htmlFor="price-description">Descrição</label>
          <input
            id="price-description"
            maxLength={300}
            value={draft.descricao}
            disabled={busy}
            onChange={(e) => set({ descricao: e.target.value })}
          />
        </div>
      </Section>
      {canLink && (
        <section className="catalog-form-section">
          <LinkEditor companyId={companyId} value={links} onChange={setLinks} disabled={busy} />
        </section>
      )}
      <ErrorList errors={errors} />
    </PriceDialog>
  );
}
export function Validity({
  value,
  onChange,
  disabled,
  errors,
}: {
  value: { inicio: string; fim: string };
  onChange: (value: { inicio?: string; fim?: string }) => void;
  disabled: boolean;
  errors: Record<string, string>;
}) {
  return (
    <>
      <div className="field">
        <label htmlFor="price-start">Início da validade *</label>
        <input
          id="price-start"
          type="date"
          value={value.inicio}
          disabled={disabled}
          aria-invalid={!!errors["inicio"]}
          onChange={(e) => onChange({ inicio: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="price-end">Fim da validade (opcional)</label>
        <input
          id="price-end"
          type="date"
          value={value.fim}
          min={value.inicio || undefined}
          disabled={disabled}
          aria-invalid={!!errors["fim"]}
          onChange={(e) => onChange({ fim: e.target.value })}
        />
      </div>
    </>
  );
}
export function DuplicateDialog({
  companyId,
  table,
  onClose,
  onDone,
}: {
  companyId: string;
  table: { id: string; nome: string };
  onClose: () => void;
  onDone: Done;
}) {
  const [draft, setDraft] = useState({
    nome: `${table.nome} (cópia)`.slice(0, 100),
    inicio: todayIso(),
    fim: "",
    produtos: true,
    faixas: true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const saving = usePriceWrite(
    useServerFn(duplicatePriceTable),
    companyId,
    "Tabela duplicada. Defina a quem ela se aplica.",
    (result) => onDone(result.id),
  );
  const busy = saving.isPending;
  const set = (values: Partial<typeof draft>) => setDraft({ ...draft, ...values });
  function submit() {
    const parsed = duplicateSchema.safeParse({ companyId, id: table.id, ...draft });
    if (!parsed.success) return setErrors(errorsOf(parsed.error));
    setErrors({});
    saving.mutate({ data: parsed.data });
  }
  return (
    <PriceDialog
      title={`Duplicar ${table.nome}`}
      description="A tabela original não muda. A cópia nasce avulsa e você define as vinculações na próxima tela."
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={<DialogButtons busy={busy} label="Duplicar" onClose={onClose} />}
    >
      <Section>
        <div className="field catalog-field-wide">
          <label htmlFor="price-name">Nome da nova tabela *</label>
          <input
            id="price-name"
            maxLength={100}
            value={draft.nome}
            disabled={busy}
            aria-invalid={!!errors["nome"]}
            onChange={(e) => set({ nome: e.target.value })}
          />
        </div>
        <Validity value={draft} onChange={set} disabled={busy} errors={errors} />
        <label className="price-check catalog-field-wide">
          <input
            type="checkbox"
            checked={draft.produtos}
            disabled={busy}
            onChange={(e) => set({ produtos: e.target.checked })}
          />
          <span>Copiar todos os produtos e preços</span>
        </label>
        <label className="price-check catalog-field-wide">
          <input
            type="checkbox"
            checked={draft.produtos && draft.faixas}
            disabled={busy || !draft.produtos}
            onChange={(e) => set({ faixas: e.target.checked })}
          />
          <span>Copiar também as faixas de quantidade</span>
        </label>
      </Section>
      <ErrorList errors={errors} />
    </PriceDialog>
  );
}
