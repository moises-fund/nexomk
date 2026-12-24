import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ChevronRight, ClipboardList, Home, Plus, UserRound, Users, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/shared/brand";
import { AccessDenied } from "@/components/shared/states";
import { supabase } from "@/integrations/supabase/client";
import { foundationOptions } from "@/modules/foundation/queries";
import { can } from "@/modules/foundation/navigation";
import type { OrderStatus } from "@/modules/orders/config";
import { dateText, moneyText } from "@/modules/orders/money";
import { orderNumber } from "@/modules/settings/config";
import { useAppearance, useSettings } from "@/modules/settings/appearance";
import { clearActivity, useSessionRules } from "@/modules/settings/session";
import { clearDrafts } from "./cart";
import { SALES_MODULE, sellerStatus } from "./config";
import type { SalesOrderRow } from "./sales.functions";
const subscribe = (notify: () => void) => {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
};
/** True while the phone reports a connection. */
export const useOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
export function useSalesSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    try {
      clearActivity();
      // The cart stays only on this phone and never outlives the session.
      clearDrafts();
      await queryClient.cancelQueries();
      queryClient.clear();
      const result = await supabase.auth.signOut();
      if (result.error) throw result.error;
      await navigate({ to: "/auth", search: { redirect: "/vendas" }, replace: true });
    } catch {
      toast.error("Não foi possível sair. Tente novamente.");
    }
  };
}
type InstallEvent = Event & { prompt: () => Promise<void> };
let installEvent: InstallEvent | null = null;
const installListeners = new Set<() => void>();
/** The browser's install offer, when it made one (Android and desktop Chrome). */
export function useInstallPrompt() {
  const event = useSyncExternalStore(
    (notify) => {
      installListeners.add(notify);
      return () => installListeners.delete(notify);
    },
    () => installEvent,
    () => null,
  );
  return event
    ? async () => {
        await event.prompt();
        installEvent = null;
        installListeners.forEach((notify) => notify());
      }
    : null;
}
const tabs = [
  { to: "/vendas", label: "Início", icon: Home, exact: true },
  { to: "/vendas/clientes", label: "Clientes", icon: Users, exact: false },
  { to: "/vendas/novo", label: "Novo pedido", icon: Plus, exact: false },
  { to: "/vendas/pedidos", label: "Pedidos", icon: ClipboardList, exact: false },
  { to: "/vendas/perfil", label: "Perfil", icon: UserRound, exact: false },
] as const;
/** Phone layout of Nexo MK Vendas: slim header, content and the fixed bottom navigation. */
export function SalesShell({ children }: { children: ReactNode }) {
  const { data } = useSuspenseQuery(foundationOptions());
  const location = useLocation();
  const online = useOnline();
  const signOut = useSalesSignOut();
  const rules = data.settings.empresa;
  useAppearance();
  useSessionRules(data.userId, rules.sessao_inatividade_min, rules.sessao_unica, signOut);
  useEffect(() => {
    const capture = (event: Event) => {
      event.preventDefault();
      installEvent = event as InstallEvent;
      installListeners.forEach((notify) => notify());
    };
    window.addEventListener("beforeinstallprompt", capture);
    return () => window.removeEventListener("beforeinstallprompt", capture);
  }, []);
  const allowed = !!data.company && can(data.permissions, SALES_MODULE);
  return (
    <div className="sv-shell">
      <header className="sv-top">
        <div className="sv-top-brand">
          <Brand compact />
          <div>
            <strong>Nexo MK Vendas</strong>
            <small>{data.company?.nome_fantasia || data.company?.razao_social || ""}</small>
          </div>
        </div>
      </header>
      {!online && (
        <p className="sv-offline" role="status">
          <WifiOff size={15} />
          Sem conexão. O que você montar fica salvo neste aparelho até a internet voltar.
        </p>
      )}
      <main className="sv-main">{allowed ? children : <AccessDenied />}</main>
      {allowed && (
        <nav className="sv-nav" aria-label="Navegação do aplicativo">
          {tabs.map((tab) => {
            const current = tab.exact
              ? location.pathname === tab.to || location.pathname === `${tab.to}/`
              : location.pathname.startsWith(tab.to);
            return (
              <Link
                key={tab.to}
                to={tab.to}
                className={`sv-nav-item ${tab.to === "/vendas/novo" ? "sv-nav-main" : ""}`}
                aria-current={current ? "page" : undefined}
              >
                <span className="sv-nav-icon">
                  <tab.icon size={tab.to === "/vendas/novo" ? 24 : 20} />
                </span>
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
/** Company of the signed-in seller; the shell already blocked users without access. */
export function useSalesCompany() {
  const { data } = useSuspenseQuery(foundationOptions());
  return { companyId: data.company?.id ?? "", foundation: data };
}
export function StatusTag({ status }: { status: OrderStatus }) {
  return (
    <span className={`status-tag order-${status}`}>
      <span className="catalog-status-dot" />
      {sellerStatus[status]}
    </span>
  );
}
export function useOrderNumber() {
  const rules = useSettings().pedidos.saida;
  return (numero: number | string) => orderNumber(rules, numero);
}
export function OrderCards({ orders, empty }: { orders: SalesOrderRow[]; empty: string }) {
  const number = useOrderNumber();
  if (!orders.length) return <p className="sv-empty">{empty}</p>;
  return (
    <ul className="sv-list">
      {orders.map((order) => (
        <li key={order.id}>
          <Link to="/vendas/pedidos/$id" params={{ id: order.id }} className="sv-card sv-card-link">
            <div className="sv-card-body">
              <div className="sv-row">
                <strong>Pedido {number(order.numero)}</strong>
                <strong>{moneyText(order.valor)}</strong>
              </div>
              <p className="sv-clip">{order.cliente}</p>
              <div className="sv-row">
                <small>
                  {dateText(order.data)} · {order.itens} {order.itens === 1 ? "item" : "itens"}
                </small>
                <StatusTag status={order.status} />
              </div>
            </div>
            <ChevronRight size={18} className="sv-chevron" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
export function Pager({
  page,
  total,
  onPage,
}: {
  page: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(Math.ceil(total / 20), 1);
  if (pages <= 1) return null;
  return (
    <div className="sv-pager">
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Anterior
      </button>
      <span>
        {page} de {pages}
      </span>
      <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Próxima
      </button>
    </div>
  );
}
/** Text typed in a search box, applied after a short pause. */
export function useDebounced(value: string, apply: (value: string) => void) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text.trim() === value) return;
    const timer = setTimeout(() => apply(text.trim()), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return [text, setText] as const;
}
export function QueryError({ error }: { error: unknown }) {
  return (
    <p className="error-message" role="alert">
      {error instanceof Error ? error.message : "Não foi possível carregar. Tente novamente."}
    </p>
  );
}
