import { useRef, useState, type ReactNode } from "react";
import { RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
export function Toggle({
  id,
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
}) {
  return (
    <div className="settings-row">
      <div>
        <label htmlFor={id}>{label}</label>
        <p>{hint}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </div>
  );
}
/** A rule the system always applies; shown so nobody looks for a switch that does not exist. */
export function Fixed({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="settings-row">
      <div>
        <strong>{label}</strong>
        <p>{hint}</p>
      </div>
      <span className="status-tag">{value}</span>
    </div>
  );
}
export function NumberField({
  id,
  label,
  hint,
  value,
  onChange,
  disabled,
  step = "1",
}: {
  id: string;
  label: string;
  hint?: string;
  value: number;
  onChange: (value: number) => void;
  disabled: boolean;
  step?: string;
}) {
  const [text, setText] = useState(String(value).replace(".", ","));
  const emitted = useRef(value);
  // A value changed from outside (discard, saved data) replaces what was typed.
  if (!Object.is(emitted.current, value)) {
    emitted.current = value;
    setText(Number.isFinite(value) ? String(value).replace(".", ",") : "");
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        inputMode={step === "1" ? "numeric" : "decimal"}
        value={text}
        disabled={disabled}
        onChange={(event) => {
          setText(event.target.value);
          const parsed = Number(event.target.value.trim().replace(",", "."));
          const next =
            event.target.value.trim() === "" || !Number.isFinite(parsed) ? Number.NaN : parsed;
          emitted.current = next;
          onChange(next);
        }}
      />
      {hint && <small className="settings-hint">{hint}</small>}
    </div>
  );
}
export function Card({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="form-section">
      <h2>{title}</h2>
      {description && <p className="settings-note">{description}</p>}
      {children}
    </section>
  );
}
export function Actions({
  dirty,
  busy,
  canEdit,
  onSave,
  onReset,
}: {
  dirty: boolean;
  busy: boolean;
  canEdit: boolean;
  onSave: () => void;
  onReset: () => void;
}) {
  if (!canEdit)
    return <p className="settings-note">Você pode consultar, mas não alterar estas configurações.</p>;
  return (
    <div className="form-actions settings-actions">
      {dirty && <span className="settings-pending">Alterações pendentes</span>}
      <Button type="button" variant="outline" disabled={busy || !dirty} onClick={onReset}>
        <RotateCcw />
        Descartar
      </Button>
      <Button type="button" disabled={busy || !dirty} onClick={onSave}>
        <Save />
        Salvar
      </Button>
    </div>
  );
}
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
