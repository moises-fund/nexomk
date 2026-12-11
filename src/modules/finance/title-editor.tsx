import { useState } from "react";
import { useSettings } from "@/modules/settings/appearance";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  buildInstallments,
  formatMoney,
  inputText,
  parseAmount,
  todayIso,
} from "@/modules/orders/money";
import { OrderPicker } from "@/modules/orders/order-picker";
import { paymentMethodOptions } from "@/modules/orders/queries";
import { kindMeta, type TitleKind } from "./config";
import { saveTitle, type getTitle } from "./finance.functions";
import {
  CategorySelect,
  ErrorList,
  FinanceDialog,
  issueMap,
  useFinanceRefresh,
} from "./finance-ui";
import { titleSaveSchema } from "./validation";
type Title = Awaited<ReturnType<typeof getTitle>>;
type Line = { key: string; vencimento: string; valor: string; forma_pagamento_id: string };
/** Creates a manual payable/receivable or edits one; installments are locked once settled. */
export function TitleEditor({
  companyId,
  kind,
  title,
  onClose,
  onSaved,
}: {
  companyId: string;
  kind: TitleKind;
  title: Title | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const meta = kindMeta[kind];
  const refresh = useFinanceRefresh(companyId);
  const methods = useQuery(paymentMethodOptions(companyId));
  // Partner, issue date and installments stay open only for manual documents never settled.
  const free = !title || (title.origem === "manual" && !title.teve_baixas);
  const [partner, setPartner] = useState({
    id: title?.parceiro_id ?? "",
    label: title?.parceiro_nome ?? "",
    origem: (title?.parceiro_origem ?? "") as "" | "clientes" | "fornecedores",
  });
  const [description, setDescription] = useState(title?.descricao ?? "");
  const [document, setDocument] = useState(title?.documento ?? "");
  // A new account starts with the company's default category for its kind.
  const defaults = useSettings().financeiro[kind];
  const [category, setCategory] = useState(
    title ? (title.categoria_id ?? "") : (defaults.categoria_padrao_id ?? ""),
  );
  const [issue, setIssue] = useState(title?.data_emissao ?? todayIso());
  const [note, setNote] = useState(title?.observacoes ?? "");
  const [lines, setLines] = useState<Line[]>(
    title
      ? title.parcelas.map((item) => ({
          key: item.id,
          vencimento: item.vencimento,
          valor: inputText(item.valor_original),
          forma_pagamento_id: item.forma_pagamento_id ?? "",
        }))
      : [{ key: "p0", vencimento: todayIso(), valor: "", forma_pagamento_id: "" }],
  );
  const [generator, setGenerator] = useState({ total: "", count: "1", first: todayIso() });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useServerFn(saveTitle);
  const saving = useMutation({
    mutationFn: save,
    onSuccess: async (result) => {
      await refresh();
      toast.success(title ? "Conta atualizada." : "Conta criada.");
      onSaved(result.id);
    },
    onError: (error) => toast.error(error.message),
  });
  const busy = saving.isPending;
  const total = lines.reduce((sum, line) => sum + (parseAmount(line.valor, 2) ?? 0n), 0n);
  const setLine = (key: string, values: Partial<Line>) =>
    setLines(lines.map((line) => (line.key === key ? { ...line, ...values } : line)));
  function generate() {
    const amount = parseAmount(generator.total, 2);
    const count = Number(generator.count);
    if (amount === null || amount <= 0n || !Number.isInteger(count) || count < 1 || count > 120) {
      setErrors({ gerar: "Informe o valor total e de 1 a 120 parcelas para gerar." });
      return;
    }
    setErrors({});
    setLines(
      buildInstallments(amount, count, generator.first || todayIso(), "mensal").map(
        (item, index) => ({
          key: crypto.randomUUID(),
          vencimento: item.vencimento,
          valor: inputText(item.valor),
          forma_pagamento_id: lines[index]?.forma_pagamento_id ?? "",
        }),
      ),
    );
  }
  function submit() {
    const parsed = titleSaveSchema.safeParse({
      companyId,
      kind,
      id: title?.id ?? null,
      values: {
        parceiro_id: partner.id,
        ...(partner.id && partner.origem ? { parceiro_origem: partner.origem } : {}),
        descricao: description,
        documento: document,
        categoria_id: category,
        data_emissao: issue,
        observacoes: note,
        ...(free
          ? {
              parcelas: lines.map((line) => ({
                vencimento: line.vencimento,
                valor: line.valor,
                forma_pagamento_id: line.forma_pagamento_id,
              })),
            }
          : {}),
      },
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
      title={title ? `Editar conta nº ${title.numero}` : `Nova ${meta.singular}`}
      description={
        free
          ? "O valor da conta é a soma das parcelas."
          : "Esta conta veio de um pedido ou já teve baixas: parceiro, emissão e parcelas não mudam."
      }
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
            Salvar
          </Button>
        </>
      }
    >
      <section className="catalog-form-section">
        <h2>Dados da conta</h2>
        <div className="form-grid">
          <div className="field catalog-field-wide">
            <label htmlFor="title-description">Descrição</label>
            <input
              id="title-description"
              maxLength={200}
              value={description}
              disabled={busy}
              aria-invalid={!!errors["values.descricao"]}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="title-partner">{meta.partnerLabel} (opcional)</label>
            <OrderPicker
              id="title-partner"
              companyId={companyId}
              source={meta.partner}
              value={partner.id || null}
              fallback={partner.label}
              label={meta.partnerLabel}
              placeholder="Selecione"
              disabled={busy || !free}
              clearable
              bothPartners
              onSelect={(option) =>
                setPartner({
                  id: option?.value ?? "",
                  label: option?.label ?? "",
                  origem: option && option.origem !== "produtos" ? option.origem : "",
                })
              }
            />
            {partner.origem && partner.origem !== meta.partner && (
              <span className="order-hint">
                Escolhido no cadastro de {partner.origem === "clientes" ? "clientes" : "fornecedores"}.
              </span>
            )}
          </div>
          <div className="field">
            <label htmlFor="title-category">Categoria financeira (opcional)</label>
            <CategorySelect
              companyId={companyId}
              id="title-category"
              type={meta.categoryType}
              value={category}
              emptyLabel="Sem categoria"
              disabled={busy}
              onChange={setCategory}
            />
          </div>
          <div className="field">
            <label htmlFor="title-document">Documento de origem (opcional)</label>
            <input
              id="title-document"
              maxLength={60}
              placeholder="Ex.: NF 1234"
              value={document}
              disabled={busy || (!!title && title.origem !== "manual")}
              onChange={(e) => setDocument(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="title-issue">Emissão</label>
            <input
              id="title-issue"
              type="date"
              value={issue}
              disabled={busy || !free}
              aria-invalid={!!errors["values.data_emissao"]}
              onChange={(e) => setIssue(e.target.value)}
            />
          </div>
          <div className="field catalog-field-wide">
            <label htmlFor="title-note">Observações (opcional)</label>
            <textarea
              id="title-note"
              rows={2}
              maxLength={2000}
              value={note}
              disabled={busy}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
      </section>
      {free && (
        <section className="catalog-form-section">
          <h2>Parcelas</h2>
          <div className="order-generator">
            <div className="field">
              <label htmlFor="title-gen-total">Valor total</label>
              <input
                id="title-gen-total"
                inputMode="decimal"
                placeholder="0,00"
                value={generator.total}
                disabled={busy}
                onChange={(e) => setGenerator({ ...generator, total: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="title-gen-count">Parcelas</label>
              <input
                id="title-gen-count"
                inputMode="numeric"
                value={generator.count}
                disabled={busy}
                onChange={(e) => setGenerator({ ...generator, count: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="title-gen-first">Primeiro vencimento</label>
              <input
                id="title-gen-first"
                type="date"
                value={generator.first}
                disabled={busy}
                onChange={(e) => setGenerator({ ...generator, first: e.target.value })}
              />
            </div>
            <Button type="button" variant="outline" disabled={busy} onClick={generate}>
              Gerar parcelas mensais
            </Button>
          </div>
          <div className="order-scroll">
            <table className="order-lines stock-lines">
              <thead>
                <tr>
                  <th>Nº</th>
                  <th>Vencimento</th>
                  <th className="order-num">Valor</th>
                  <th>Forma de pagamento</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {lines.map((line, index) => (
                  <tr key={line.key}>
                    <td>{index + 1}</td>
                    <td>
                      <input
                        className="order-input"
                        type="date"
                        aria-label={`Vencimento da parcela ${index + 1}`}
                        value={line.vencimento}
                        disabled={busy}
                        aria-invalid={!!errors[`values.parcelas.${index}.vencimento`]}
                        onChange={(e) => setLine(line.key, { vencimento: e.target.value })}
                      />
                    </td>
                    <td className="order-num">
                      <input
                        className="order-input order-num"
                        inputMode="decimal"
                        placeholder="0,00"
                        aria-label={`Valor da parcela ${index + 1}`}
                        value={line.valor}
                        disabled={busy}
                        aria-invalid={!!errors[`values.parcelas.${index}.valor`]}
                        onChange={(e) => setLine(line.key, { valor: e.target.value })}
                      />
                    </td>
                    <td>
                      <select
                        className="order-input"
                        aria-label={`Forma de pagamento da parcela ${index + 1}`}
                        value={line.forma_pagamento_id}
                        disabled={busy}
                        onChange={(e) => setLine(line.key, { forma_pagamento_id: e.target.value })}
                      >
                        <option value="">Não informada</option>
                        {methods.data?.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="text-destructive"
                        title="Remover parcela"
                        aria-label={`Remover parcela ${index + 1}`}
                        disabled={busy || lines.length === 1}
                        onClick={() => setLines(lines.filter((item) => item.key !== line.key))}
                      >
                        <Trash2 />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="order-balance">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy || lines.length >= 120}
              onClick={() =>
                setLines([
                  ...lines,
                  {
                    key: crypto.randomUUID(),
                    vencimento: lines[lines.length - 1]?.vencimento ?? todayIso(),
                    valor: "",
                    forma_pagamento_id: "",
                  },
                ])
              }
            >
              <Plus />
              Adicionar parcela
            </Button>
            <span>
              Valor da conta: <strong>{formatMoney(total)}</strong>
            </span>
          </div>
        </section>
      )}
      <ErrorList errors={errors} />
    </FinanceDialog>
  );
}
