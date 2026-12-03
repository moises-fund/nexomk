import { useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  Building2,
  ChevronDown,
  ChevronRight,
  PanelLeft,
  Bell,
  LogOut,
  Settings2,
  ShieldCheck,
  Home,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Brand } from "@/components/shared/brand";
import { navigation, allPages, can } from "@/modules/foundation/navigation";
import { foundationOptions } from "@/modules/foundation/queries";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
export function AppShell({ children }: { children: ReactNode }) {
  const { data } = useSuspenseQuery(foundationOptions());
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mini, setMini] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [logout, setLogout] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const active = allPages.find(
    (p) => p.path === location.pathname || location.pathname.startsWith(`${p.path}/`),
  );
  const [open, setOpen] = useState<string[]>(active ? [active.group] : []);
  const name = data.profile.display_name || data.email.split("@")[0] || "Usuário";
  async function signOut() {
    setSigningOut(true);
    try {
      await queryClient.cancelQueries();
      queryClient.clear();
      const result = await supabase.auth.signOut();
      if (result.error) throw result.error;
      await navigate({ to: "/auth", search: { redirect: "/dashboard" }, replace: true });
    } catch {
      toast.error("Não foi possível sair. Tente novamente.");
    } finally {
      setSigningOut(false);
    }
  }
  return (
    <div className="app-shell">
      <div
        className={`mobile-overlay ${mobile ? "visible" : ""}`}
        onClick={() => setMobile(false)}
        aria-hidden="true"
      />
      <aside className={`sidebar ${mini ? "mini" : ""} ${mobile ? "mobile-open" : ""}`}>
        <div className="sidebar-brand">
          <Brand compact={mini} />
        </div>
        <Link to="/administracao/empresa" className="company-select">
          <div className="company-icon">
            <Building2 size={17} />
          </div>
          <div>
            <strong>
              {data.company?.nome_fantasia || data.company?.razao_social || "Sua empresa"}
            </strong>
            <small>{data.company ? "Ambiente de trabalho" : "Cadastro pendente"}</small>
          </div>
          <ChevronDown size={13} />
        </Link>
        <nav className="sidebar-nav" aria-label="Menu principal">
          <div className="nav-eyebrow">Workspace</div>
          {navigation.map((group) => {
            const current = active?.group === group.label;
            const expanded = open.includes(group.label);
            const visibleItems = group.items.filter(
              (i) => !data.company || can(data.permissions, i.key),
            );
            if (!visibleItems.length) return null;
            return (
              <div className="nav-group" key={group.label}>
                {group.label === "Visão geral" ? (
                  <Button
                    asChild
                    variant="ghost"
                    className={`nav-group-trigger ${current ? "current" : ""}`}
                    title="Dashboard"
                  >
                    <Link to="/dashboard" onClick={() => setMobile(false)}>
                      <span>
                        <group.icon size={18} />
                        <span className="nav-label">Dashboard</span>
                      </span>
                    </Link>
                  </Button>
                ) : (
                  <>
                    <Button
                      variant="ghost"
                      className={`nav-group-trigger ${current ? "current" : ""}`}
                      title={group.label}
                      aria-expanded={expanded}
                      onClick={() => {
                        if (mini) {
                          setMini(false);
                          setOpen([group.label]);
                        } else
                          setOpen(
                            expanded
                              ? open.filter((v) => v !== group.label)
                              : [...open, group.label],
                          );
                      }}
                    >
                      <span>
                        <group.icon size={18} />
                        <span className="nav-label">{group.label}</span>
                      </span>
                      {expanded ? (
                        <ChevronDown className="nav-chevron" size={13} />
                      ) : (
                        <ChevronRight className="nav-chevron" size={13} />
                      )}
                    </Button>
                    {expanded && (
                      <div className="nav-subitems">
                        {visibleItems.map((item) => (
                          <Link
                            key={item.path}
                            to={item.path}
                            className={item.path === active?.path ? "active" : ""}
                            onClick={() => setMobile(false)}
                          >
                            {item.title}
                          </Link>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <span>Nexo MK · v1.0</span>
          <ShieldCheck size={13} />
        </div>
      </aside>
      <div className={`app-main ${mini ? "mini" : ""}`}>
        <header className="topbar">
          <div className="topbar-left">
            <Button
              variant="ghost"
              size="icon"
              title="Recolher ou expandir menu"
              aria-label="Recolher ou expandir menu"
              onClick={() => {
                if (window.matchMedia("(max-width: 767px)").matches) setMobile(!mobile);
                else setMini(!mini);
              }}
            >
              <PanelLeft size={18} />
            </Button>
            <div className="breadcrumb">
              <Link to="/dashboard" aria-label="Dashboard">
                <Home size={14} />
              </Link>
              <ChevronRight size={12} />
              {active?.group && active.key !== "dashboard" && (
                <>
                  <span className="breadcrumb-group">{active.group}</span>
                  <ChevronRight className="breadcrumb-group" size={12} />
                </>
              )}
              <strong>{active?.title ?? "Minha conta"}</strong>
            </div>
          </div>
          <div className="topbar-right">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="icon" title="Notificações" aria-label="Notificações">
                  <Bell size={18} />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="notification-panel" align="end">
                <h3>Notificações</h3>
                <p>Nenhuma notificação no momento.</p>
                <span className="subtle-label">Tudo em dia por aqui.</span>
              </PopoverContent>
            </Popover>
            <div className="topbar-divider" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="account-button" aria-label="Perfil do usuário">
                  <span className="avatar">{name.slice(0, 2).toUpperCase()}</span>
                  <span className="account-copy">
                    <strong>{name}</strong>
                    <small>{data.roleName}</small>
                  </span>
                  <ChevronDown size={13} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => navigate({ to: "/minha-conta" })}>
                  <Settings2 />
                  Minha conta
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setLogout(true)}>
                  <LogOut />
                  Sair da conta
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="workspace">
          {children}
          <footer className="workspace-footer">
            <span>© {new Date().getFullYear()} Nexo MK</span>
            <span>Gestão empresarial conectada</span>
          </footer>
        </main>
      </div>
      <AlertDialog open={logout} onOpenChange={setLogout}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sair da sua conta?</AlertDialogTitle>
            <AlertDialogDescription>
              Você precisará entrar novamente para acessar o Nexo MK.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={signingOut} onClick={signOut}>
              Sair da conta
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
