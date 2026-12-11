import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { dateText, formatAmount, formatMoney, inputText, todayIso } from "@/modules/orders/money";
import { lateCharges } from "@/modules/settings/config";
import { useSettings } from "@/modules/settings/appearance";
import { paymentMethodOptions } from "@/modules/orders/queries";
import { cents, settlementTotals, signedMoney } from "./calc";
import { kindMeta, type TitleKind } from "./config";
import { settleInstallment } from "./finance.functions";
import { AccountSelect, ErrorList, FinanceDialog, issueMap, useFinanceRefresh } from "./finance-ui";
import { settleSchema } from "./validation";
export type SettleTarget = {
  kind: TitleKind;
  parcelaId: string;
  label: string;
  parceiro: string;
  vencimento: string;
  saldo: string;
  formaPagamentoId?: string | null;
};
/** Settles an installment fully or partially; the financial movement is created with it. */
export function SettleDialog({
  companyId,
  target,
  onClose,
}: {
  companyId: string;
  target: SettleTarget;
  onClose: () => void;
}) {
  const refresh = useFinanceRefresh(companyId);
  const methods = useQuery(paymentMethodOptions(companyId));
  // One key per opened dialog: repeating the same submit never creates a second settlement.
  const [key] = useState(() => crypto.randomUUID());
  const [date, setDate] = useState(todayIso());
  // Company rules for this kind of account: default account, suggested charges and what is allowed.
  const rules = useSettings().financeiro[target.kind];
  const [suggested] = useState(() =>
    lateCharges(cents(target.saldo) ?? 0n, target.vencimento, todayIso(), rules),
  );
  const [account, setAccount] = useState(rules.conta_padrao_id ?? "");
  const [method, setMethod] = useState(target.formaPagamentoId ?? "");
  const [value, setValue] = useState(inputText(target.saldo));
  const [interest, setInterest] = useState(suggested.juros > 0n ? formatAmount(suggested.juros, 2) : "");
  const [fine, setFine] = useState(suggested.multa > 0n ? formatAmount(suggested.multa, 2) : "");
  const [discount, setDiscount] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const settle = useServerFn(settleInstallment);
  const saving = useMutation({
    mutationFn: settle,
    onSuccess: async () => {
      await refresh();
      toast.success("Baixa registrada.");
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });
  const totals = settlementTotals({
    saldo: target.saldo,
    valor: value,
    juros: interest,
    multa: fine,
    desconto: discount,
  });
  function submit() {
    if (!totals.ok) {
      setErrors({ valor: totals.message });
      return;
    }
    const parsed = settleSchema.safeParse({
      companyId,
      parcelaId: target.parcelaId,
      values: {
        chave: key,
        data_baixa: date,
        conta_bancaria_id: account,
        forma_pagamento_id: method,
        valor: value,
        juros: interest,
        multa: fine,
        desconto: discount,
        observacao: note,
      },
    });
    if (!parsed.success) {
      setErrors(issueMap(parsed.error.issues));
      return;
    }
    setErrors({});
    saving.mutate({ data: parsed.data });
  }
  const busy = saving.isPending;
  const meta = kindMeta[target.kind];
  const off: Record<string, boolean> = {
    valor: !rules.permitir_baixa_parcial,
    juros: !rules.permitir_juros,
    multa: !rules.permitir_multa,
    desconto: !rules.permitir_desconto,
  };
  const amount = (
    id: string,
    label: string,
    current: string,
    set: (next: string) => void,
    field: string,
  ) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        inputMode="decimal"
        placeholder="0,00"
        value={current}
        title={off[field] ? "Não permitido nas configurações da empresa" : undefined}
        disabled={busy || !!off[field]}
        aria-invalid={!!errors[`values.${field}`] || (field === "valor" && !!errors["valor"])}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );
  return (
    <FinanceDialog
      title={`Baixar ${target.label}`}
      description={`${target.parceiro ? `${target.parceiro} · ` : ""}vencimento ${dateText(target.vencimento)} · saldo ${signedMoney(target.saldo)}`}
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
            Confirmar baixa
          </Button>
        </>
      }
    >
      <section className="catalog-form-section">
        <h2>{meta.settleVerb}</h2>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="settle-date">Data da baixa</label>
            <input
              id="settle-date"
              type="date"
              max={todayIso()}
              value={date}
              disabled={busy}
              aria-invalid={!!errors["values.data_baixa"]}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="settle-account">Conta bancária ou caixa</label>
            <AccountSelect
              companyId={companyId}
              id="settle-account"
              value={account}
              emptyLabel="Selecione"
              disabled={busy}
              invalid={!!errors["values.conta_bancaria_id"]}
              onChange={setAccount}
            />
          </div>
          <div className="field">
            <label htmlFor="settle-method">Forma de pagamento (opcional)</label>
            <select
              id="settle-method"
              value={method}
              disabled={busy}
              onChange={(e) => setMethod(e.target.value)}
            >
              <option value="">Não informada</option>
              {methods.data?.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          {amount("settle-value", "Valor baixado", value, setValue, "valor")}
          {amount("settle-interest", "Juros", interest, setInterest, "juros")}
          {amount("settle-fine", "Multa", fine, setFine, "multa")}
          {amount("settle-discount", "Desconto", discount, setDiscount, "desconto")}
          <div className="field catalog-field-wide">
            <label htmlFor="settle-note">Observação (opcional)</label>
            <textarea
              id="settle-note"
              rows={2}
              maxLength={1000}
              value={note}
              disabled={busy}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
        {(suggested.juros > 0n || suggested.multa > 0n) && (
          <p className="settings-hint">
            Parcela com {suggested.dias} {suggested.dias === 1 ? "dia" : "dias"} de atraso: juros e
            multa sugeridos pelos percentuais padrão da empresa. Ajuste se necessário.
          </p>
        )}
        {totals.ok ? (
          <div className="order-balance" aria-live="polite">
            <span>
              Valor do movimento: <strong>{formatMoney(totals.cash)}</strong>
            </span>
            <span className={totals.full ? "order-ok" : undefined}>
              {totals.full
                ? "A parcela será quitada."
                : `Baixa parcial: restará ${formatMoney(totals.remaining)} em aberto.`}
            </span>
          </div>
        ) : (
          <div className="order-balance">
            <span className="order-bad">{totals.message}</span>
          </div>
        )}
        <ErrorList errors={errors} />
      </section>
    </FinanceDialog>
  );
}
