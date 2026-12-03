import { useState } from "react";
import { useQuery, useQueryClient, useQueryErrorResetBoundary } from "@tanstack/react-query";
import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { FileWarning, LoaderCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorList, StockDialog } from "@/modules/stock/stock-ui";
import { categoryTree } from "./calc";
import { situationLabel, type CategoryType, type TitleKind } from "./config";
import { accountsOptions, categoriesOptions, financeKey } from "./queries";
export {
  ErrorList,
  issueMap,
  Pager,
  StockDialog as FinanceDialog,
  StockGate as FinanceGate,
  type StockScope as FinanceScope,
} from "@/modules/stock/stock-ui";
export function FinanceRouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  const { reset } = useQueryErrorResetBoundary();
  return (
    <div className="state-panel">
      <FileWarning size={30} />
      <h3>Não foi possível abrir o financeiro</h3>
      <p role="alert">{error instanceof Error ? error.message : "Tente novamente."}</p>
      <Button
        variant="outline"
        onClick={() => {
          reset();
          void router.invalidate();
        }}
      >
        <RotateCcw />
        Tentar novamente
      </Button>
    </div>
  );
}
/** After a financial write, every finance screen and the order screens are refreshed. */
export function useFinanceRefresh(companyId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: financeKey(companyId) }),
      queryClient.invalidateQueries({ queryKey: ["orders", companyId] }),
    ]);
}
export function SituationTag({ kind, situation }: { kind: TitleKind; situation: string }) {
  return (
    <span className={`status-tag fin-${situation}`}>
      <span className="catalog-status-dot" />
      {situationLabel(kind, situation)}
    </span>
  );
}
export function AccountSelect({
  companyId,
  id,
  value,
  onChange,
  emptyLabel,
  disabled,
  invalid,
  includeInactive,
}: {
  companyId: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
  emptyLabel: string;
  disabled?: boolean;
  invalid?: boolean;
  includeInactive?: boolean;
}) {
  const accounts = useQuery(accountsOptions(companyId));
  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      aria-invalid={invalid}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{emptyLabel}</option>
      {accounts.data
        ?.filter((account) => includeInactive || account.status === "ativo" || account.id === value)
        .map((account) => (
          <option key={account.id} value={account.id}>
            {account.descricao}
            {account.status === "ativo" ? "" : " (inativa)"}
          </option>
        ))}
    </select>
  );
}
export function CategorySelect({
  companyId,
  id,
  value,
  onChange,
  type,
  emptyLabel,
  disabled,
  invalid,
  exclude,
}: {
  companyId: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
  type?: CategoryType | undefined;
  emptyLabel: string;
  disabled?: boolean;
  invalid?: boolean;
  exclude?: ReadonlySet<string>;
}) {
  const categories = useQuery(categoriesOptions(companyId));
  const options = categoryTree(
    (categories.data ?? []).filter((item) => !type || item.tipo === type),
  ).filter((item) => (item.status === "ativo" || item.id === value) && !exclude?.has(item.id));
  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      aria-invalid={invalid}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{emptyLabel}</option>
      {options.map((item) => (
        <option key={item.id} value={item.id}>
          {item.path}
        </option>
      ))}
    </select>
  );
}
/** Asks for the mandatory reason of a cancellation or reversal. */
export function ReasonDialog({
  title,
  description,
  confirmLabel,
  busy,
  onClose,
  onConfirm,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  function submit() {
    const text = reason.trim();
    if (text.length < 5 || text.length > 500) {
      setErrors({ motivo: "Informe o motivo (de 5 a 500 caracteres)." });
      return;
    }
    setErrors({});
    onConfirm(text);
  }
  return (
    <StockDialog
      title={title}
      description={description}
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Voltar
          </Button>
          <Button type="submit" variant="destructive" disabled={busy}>
            {busy && <LoaderCircle className="animate-spin" />}
            {confirmLabel}
          </Button>
        </>
      }
    >
      <section className="catalog-form-section">
        <div className="form-grid">
          <div className="field catalog-field-wide">
            <label htmlFor="finance-reason">Motivo</label>
            <textarea
              id="finance-reason"
              rows={3}
              maxLength={500}
              value={reason}
              disabled={busy}
              aria-invalid={!!errors["motivo"]}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>
        <ErrorList errors={errors} />
      </section>
    </StockDialog>
  );
}
