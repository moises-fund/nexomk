import type { ReactNode } from "react";
import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { FileWarning, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OrderKind } from "./config";
type LinkProps = { kind: OrderKind; className?: string; children: ReactNode; label?: string };
export function OrderListLink({ kind, className, children, label }: LinkProps) {
  const shared = { className: className ?? "", "aria-label": label };
  return kind === "entrada" ? (
    <Link to="/pedidos/entrada" {...shared}>
      {children}
    </Link>
  ) : (
    <Link to="/pedidos/saida" {...shared}>
      {children}
    </Link>
  );
}
export function OrderLink({ kind, id, className, children, label }: LinkProps & { id: string }) {
  const shared = { className: className ?? "", "aria-label": label, params: { id } };
  return kind === "entrada" ? (
    <Link to="/pedidos/entrada/$id" {...shared}>
      {children}
    </Link>
  ) : (
    <Link to="/pedidos/saida/$id" {...shared}>
      {children}
    </Link>
  );
}
export function OrderRouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  const { reset } = useQueryErrorResetBoundary();
  return (
    <div className="state-panel">
      <FileWarning size={30} />
      <h3>Não foi possível abrir o pedido</h3>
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
