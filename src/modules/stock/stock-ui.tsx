import type { ReactNode } from "react";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  FileWarning,
  LoaderCircle,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { foundationOptions } from "@/modules/foundation/queries";
import { can, type Permission } from "@/modules/foundation/navigation";
import { CompanyPage } from "@/modules/foundation/company-page";
import { AccessDenied } from "@/components/shared/states";
import { OrderPicker } from "@/modules/orders/order-picker";
import { locationsOptions } from "./queries";
export type StockScope = { companyId: string; permissions: readonly Permission[] };
/** Resolves the active company and blocks the screen without the "visualizar" permission. */
export function StockGate({
  module,
  children,
}: {
  module: string;
  children: (scope: StockScope) => ReactNode;
}) {
  const { data } = useSuspenseQuery(foundationOptions());
  if (!data.company) return <CompanyPage />;
  if (!can(data.permissions, module)) return <AccessDenied />;
  return <>{children({ companyId: data.company.id, permissions: data.permissions })}</>;
}
export function StockRouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  const { reset } = useQueryErrorResetBoundary();
  return (
    <div className="state-panel">
      <FileWarning size={30} />
      <h3>Não foi possível abrir o estoque</h3>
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
export function Pager({
  page,
  pageSize,
  total,
  busy,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  busy?: boolean;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="catalog-pagination">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          {total ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, total)} de {total}
        </span>
        {busy && <LoaderCircle size={14} className="animate-spin" aria-label="Atualizando" />}
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label="Página anterior"
          title="Página anterior"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft />
        </Button>
        <span>
          Página {Math.min(page, pages)} de {pages}
        </span>
        <Button
          variant="outline"
          size="icon"
          aria-label="Próxima página"
          title="Próxima página"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
export function LocationSelect({
  companyId,
  id,
  value,
  onChange,
  emptyLabel,
  disabled,
  invalid,
}: {
  companyId: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
  emptyLabel: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const locations = useQuery(locationsOptions(companyId));
  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      aria-invalid={invalid}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{emptyLabel}</option>
      {locations.data
        ?.filter((location) => location.status === "ativo" || location.id === value)
        .map((location) => (
          <option key={location.id} value={location.id}>
            {location.nome}
            {location.padrao ? " (padrão)" : ""}
          </option>
        ))}
    </select>
  );
}
export function StockDialog({
  title,
  description,
  busy,
  onClose,
  onSubmit,
  footer,
  children,
}: {
  title: string;
  description: string;
  busy?: boolean;
  onClose: () => void;
  onSubmit?: (() => void) | undefined;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="catalog-dialog">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="catalog-editor-form"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit?.();
          }}
        >
          <div className="catalog-editor-body">{children}</div>
          <div className="catalog-editor-footer flex flex-wrap justify-end gap-2">{footer}</div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
export type LineDraft = {
  key: string;
  produto_id: string;
  label: string;
  unidade: string;
  quantidade: string;
  custo_unitario: string;
};
export const emptyLine = (key: string): LineDraft => ({
  key,
  produto_id: "",
  label: "",
  unidade: "",
  quantidade: "1",
  custo_unitario: "",
});
export function LinesEditor({
  companyId,
  lines,
  onChange,
  withCost,
  disabled,
  errors,
}: {
  companyId: string;
  lines: LineDraft[];
  onChange: (lines: LineDraft[]) => void;
  withCost: boolean;
  disabled: boolean;
  errors: Record<string, string>;
}) {
  const setLine = (key: string, values: Partial<LineDraft>) =>
    onChange(lines.map((line) => (line.key === key ? { ...line, ...values } : line)));
  return (
    <>
      <div className="order-scroll">
        <table className="order-lines stock-lines">
          <thead>
            <tr>
              <th className="order-col-product">Produto</th>
              <th className="order-num">Quantidade</th>
              <th>Un.</th>
              {withCost && <th className="order-num">Custo unitário</th>}
              <th aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => (
              <tr key={line.key}>
                <td className="order-col-product">
                  <OrderPicker
                    companyId={companyId}
                    source="produtos"
                    value={line.produto_id || null}
                    fallback={line.label}
                    label={`Produto do item ${index + 1}`}
                    placeholder="Selecione o produto"
                    disabled={disabled}
                    invalid={!!errors[`itens.${index}.produto_id`]}
                    onSelect={(option) =>
                      option &&
                      setLine(line.key, {
                        produto_id: option.value,
                        label: option.label,
                        unidade: option.unidade,
                        custo_unitario:
                          withCost && !line.custo_unitario
                            ? option.preco_custo.replace(".", ",")
                            : line.custo_unitario,
                      })
                    }
                  />
                </td>
                <td className="order-num">
                  <input
                    className="order-input order-num"
                    inputMode="decimal"
                    aria-label={`Quantidade do item ${index + 1}`}
                    value={line.quantidade}
                    disabled={disabled}
                    aria-invalid={!!errors[`itens.${index}.quantidade`]}
                    onChange={(e) => setLine(line.key, { quantidade: e.target.value })}
                  />
                </td>
                <td>{line.unidade || "—"}</td>
                {withCost && (
                  <td className="order-num">
                    <input
                      className="order-input order-num"
                      inputMode="decimal"
                      aria-label={`Custo unitário do item ${index + 1}`}
                      placeholder="Opcional"
                      value={line.custo_unitario}
                      disabled={disabled}
                      aria-invalid={!!errors[`itens.${index}.custo_unitario`]}
                      onChange={(e) => setLine(line.key, { custo_unitario: e.target.value })}
                    />
                  </td>
                )}
                <td>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="text-destructive"
                    title="Remover item"
                    aria-label={`Remover item ${index + 1}`}
                    disabled={disabled || lines.length === 1}
                    onClick={() => onChange(lines.filter((item) => item.key !== line.key))}
                  >
                    <Trash2 />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-3"
        disabled={disabled || lines.length >= 200}
        onClick={() => onChange([...lines, emptyLine(crypto.randomUUID())])}
      >
        <Plus />
        Adicionar produto
      </Button>
    </>
  );
}
/** Flattens zod issues into "path → message" for field highlighting. */
export function issueMap(issues: readonly { path: PropertyKey[]; message: string }[]) {
  const map: Record<string, string> = {};
  for (const issue of issues) map[issue.path.join(".")] ??= issue.message;
  return map;
}
export function ErrorList({ errors }: { errors: Record<string, string> }) {
  const messages = [...new Set(Object.values(errors))];
  if (!messages.length) return null;
  return (
    <ul className="order-errors" role="alert">
      {messages.map((message) => (
        <li key={message}>{message}</li>
      ))}
    </ul>
  );
}
