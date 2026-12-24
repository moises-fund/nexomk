import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient, useQueryErrorResetBoundary } from "@tanstack/react-query";
import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { FileWarning, LoaderCircle, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { dateText } from "@/modules/orders/money";
import { useDebounced } from "@/modules/sales/sales-ui";
import { StockDialog, issueMap } from "@/modules/stock/stock-ui";
import { situationLabels, type Situation } from "./config";
import { refreshPricing } from "./queries";
export { ErrorList, issueMap, Pager, StockDialog as PriceDialog, StockGate as PriceGate, type StockScope as PriceScope } from "@/modules/stock/stock-ui";
export function PricingRouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  const { reset } = useQueryErrorResetBoundary();
  return (
    <div className="state-panel">
      <FileWarning size={30} />
      <h3>Não foi possível abrir a gestão de preços</h3>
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
export function SituationTag({ situation }: { situation: Situation }) {
  return (
    <span className={`status-tag price-${situation}`}>
      <span className="catalog-status-dot" />
      {situationLabels[situation]}
    </span>
  );
}
export const validityText = (start: string, end: string | null) =>
  end ? `${dateText(start)} a ${dateText(end)}` : `Desde ${dateText(start)}`;
export const dateTime = (value: string) =>
  new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
/** Runs a pricing write, refreshes everything priced by it and reports the result. */
export function usePriceWrite<I, O>(
  write: (input: I) => Promise<O>,
  companyId: string,
  message: string | ((result: O) => string),
  done?: (result: O) => void | Promise<void>,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: async (result) => {
      await refreshPricing(client, companyId);
      toast.success(typeof message === "string" ? message : message(result));
      await done?.(result);
    },
    onError: (error) => toast.error(error.message),
  });
}
export function SearchBox({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
}) {
  const [text, setText] = useDebounced(value, onChange);
  return (
    <div className="catalog-search-block">
      <label className="catalog-search">
        <Search size={17} />
        <input
          aria-label={label}
          placeholder={placeholder}
          value={text}
          maxLength={100}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
    </div>
  );
}
export function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
  empty = "Todas",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  empty?: string | null;
}) {
  return (
    <div className="field catalog-filter">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {empty !== null && <option value="">{empty}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
export function DialogButtons({
  busy,
  label,
  onClose,
  destructive = false,
}: {
  busy: boolean;
  label: string;
  onClose: () => void;
  destructive?: boolean;
}) {
  return (
    <>
      <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
        Cancelar
      </Button>
      <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={busy}>
        {busy && <LoaderCircle className="animate-spin" />}
        {label}
      </Button>
    </>
  );
}
export function ReasonField({
  value,
  onChange,
  required = false,
  disabled = false,
  invalid = false,
}: {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
}) {
  return (
    <div className="field catalog-field-wide price-reason-field">
      <label htmlFor="price-reason">{required ? "Justificativa *" : "Justificativa (opcional)"}</label>
      <textarea
        id="price-reason"
        className="order-textarea"
        rows={2}
        maxLength={500}
        value={value}
        disabled={disabled}
        aria-invalid={invalid}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
/** Confirmation with a reason, mandatory or not. */
export function ReasonDialog({
  title,
  description,
  label,
  busy,
  required = false,
  destructive = false,
  onClose,
  onConfirm,
}: {
  title: string;
  description: string;
  label: string;
  busy: boolean;
  required?: boolean;
  destructive?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [invalid, setInvalid] = useState(false);
  return (
    <StockDialog
      title={title}
      description={description}
      busy={busy}
      onClose={onClose}
      onSubmit={() => {
        if (required && reason.trim().length < 5) setInvalid(true);
        else onConfirm(reason.trim());
      }}
      footer={<DialogButtons busy={busy} label={label} onClose={onClose} destructive={destructive} />}
    >
      <Section>
        <ReasonField
          value={reason}
          onChange={setReason}
          required={required}
          disabled={busy}
          invalid={invalid}
        />
        {invalid && (
          <p className="error-message" role="alert">
            Informe a justificativa (mínimo de 5 caracteres).
          </p>
        )}
      </Section>
    </StockDialog>
  );
}
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="catalog-form-section">
      {title && <h2>{title}</h2>}
      <div className="form-grid">{children}</div>
    </section>
  );
}
export const errorsOf = (error: { issues: readonly { path: PropertyKey[]; message: string }[] }) =>
  issueMap(error.issues);
