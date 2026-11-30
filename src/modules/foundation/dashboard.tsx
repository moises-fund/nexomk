import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  ArrowDownLeft,
  ArrowUpRight,
  Package,
  Wallet,
  ContactRound,
  ShoppingBag,
  ChartNoAxesCombined,
  Settings2,
  ArrowRight,
  CheckCircle2,
  Circle,
  Building2,
  Clock3,
  Activity,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { foundationOptions, adminOptions } from "./queries";
import { can } from "./navigation";
import { AccessDenied } from "@/components/shared/states";
const modules = [
  {
    title: "Cadastros",
    description: "Clientes, fornecedores e produtos",
    icon: ContactRound,
    path: "/cadastros/clientes",
    permission: "clientes",
    tone: "blue",
    count: "7 cadastros",
  },
  {
    title: "Pedidos",
    description: "Entradas e saídas da sua operação",
    icon: ShoppingBag,
    path: "/pedidos/entrada",
    permission: "pedidos-entrada",
    tone: "violet",
    count: "2 operações",
  },
  {
    title: "Estoque",
    description: "Produtos e movimentações de estoque",
    icon: Package,
    path: "/estoque/atual",
    permission: "estoque-atual",
    tone: "amber",
    count: "4 operações",
  },
  {
    title: "Financeiro",
    description: "Compromissos e recebimentos",
    icon: Wallet,
    path: "/financeiro/contas-pagar",
    permission: "contas-pagar",
    tone: "success",
    count: "5 operações",
  },
  {
    title: "Relatórios",
    description: "Indicadores e resultados do negócio",
    icon: ChartNoAxesCombined,
    path: "/relatorios/vendas",
    permission: "relatorios-vendas",
    tone: "teal",
    count: "5 relatórios",
  },
  {
    title: "Administração",
    description: "Empresa, usuários e controle de acesso",
    icon: Settings2,
    path: "/administracao/empresa",
    permission: "empresa",
    tone: "blue",
    count: "6 cadastros",
  },
] as const;
function RecentActivity({ companyId }: { companyId: string }) {
  const { data } = useSuspenseQuery(adminOptions(companyId, "auditoria"));
  return (
    <div className="activity-list">
      {data.length ? (
        data.slice(0, 3).map((row) => (
          <div className="activity-row" key={row.id}>
            <div className="company-icon">
              <Activity size={15} />
            </div>
            <div>
              <p>
                {row.primary === "empresas"
                  ? "Cadastro da empresa"
                  : row.primary === "perfis"
                    ? "Perfil de acesso"
                    : row.primary === "user_roles"
                      ? "Vínculo de usuário"
                      : "Permissão de acesso"}
              </p>
              <small>
                {row.secondary === "insert" ? "Registro criado" : "Registro alterado"} ·{" "}
                {row.status}
              </small>
            </div>
            <time>
              {new Date(row.date).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}
            </time>
          </div>
        ))
      ) : (
        <div className="activity-row">
          <p>Nenhuma atividade registrada.</p>
        </div>
      )}
    </div>
  );
}
export function Dashboard() {
  const { data } = useSuspenseQuery(foundationOptions());
  if (data.company && !can(data.permissions, "dashboard")) return <AccessDenied />;
  const name = data.profile.display_name.split(" ")[0] || "bem-vindo";
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p>Uma visão geral do seu espaço de trabalho.</p>
        </div>
        <div className="date-chip">
          <CalendarDays size={14} />
          {new Date().toLocaleDateString("pt-BR", {
            day: "2-digit",
            month: "long",
            year: "numeric",
          })}
        </div>
      </div>
      <section className="welcome-band">
        <div>
          <h2>
            {data.company ? `Olá, ${name}. Tudo pronto para começar.` : "Bem-vindo ao Nexo MK."}
          </h2>
          <p>
            {data.company
              ? `${data.company.nome_fantasia || data.company.razao_social} · Seu espaço de gestão empresarial.`
              : "Cadastre sua empresa para preparar seu espaço de trabalho."}
          </p>
          {!data.company && (
            <Button asChild size="sm" className="mt-4">
              <Link to="/administracao/empresa">
                <Building2 />
                Cadastrar empresa
                <ArrowRight />
              </Link>
            </Button>
          )}
        </div>
        <svg className="welcome-symbol" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="8" y="8" width="22" height="22" rx="4" stroke="currentColor" strokeWidth="2" />
          <rect x="34" y="34" width="22" height="22" rx="4" stroke="currentColor" strokeWidth="2" />
          <path
            d="M34 19h11a5 5 0 015 5v6M30 45H19a5 5 0 01-5-5v-6"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path d="m46 26 4 4 4-4M10 38l4-4 4 4" stroke="currentColor" strokeWidth="2" />
        </svg>
      </section>
      <section className="metrics-grid" aria-label="Indicadores">
        {[
          { title: "Contas a receber", icon: ArrowDownLeft, tone: "success" },
          { title: "Contas a pagar", icon: ArrowUpRight, tone: "blue" },
          { title: "Produtos em estoque", icon: Package, tone: "amber" },
          { title: "Saldo em caixa", icon: Wallet, tone: "violet" },
        ].map((metric) => (
          <div className={`metric tone-${metric.tone}`} key={metric.title}>
            <div className="metric-top">
              <span>{metric.title}</span>
              <div className="metric-icon">
                <metric.icon size={17} />
              </div>
            </div>
            <div className="metric-value">—</div>
            <div className="metric-note">
              <Circle size={6} />
              Aguardando ativação do módulo
            </div>
          </div>
        ))}
      </section>
      <div className="section-heading">
        <div>
          <h2>Seu espaço de trabalho</h2>
          <p>Acesse os módulos do Nexo MK</p>
        </div>
        <span className="subtle-label">MÓDULOS</span>
      </div>
      <section className="modules-grid">
        {modules
          .filter((module) => !data.company || can(data.permissions, module.permission))
          .map((module) => (
            <Link to={module.path} key={module.title} className={`module-tile tone-${module.tone}`}>
              <div className="module-tile-top">
                <div className="module-symbol">
                  <module.icon size={20} />
                </div>
                <span className={`status-tag ${module.title === "Administração" ? "active" : ""}`}>
                  {module.title === "Administração" ? "Disponível" : "Em preparação"}
                </span>
              </div>
              <h3>{module.title}</h3>
              <p>{module.description}</p>
              <div className="module-tile-bottom">
                <span>{module.count}</span>
                <ArrowRight size={15} />
              </div>
            </Link>
          ))}
      </section>
      <div className="bottom-grid">
        <section>
          <div className="section-heading">
            <h2>Atividades recentes</h2>
            {data.company && can(data.permissions, "auditoria") && (
              <Button asChild variant="link" size="sm">
                <Link to="/administracao/auditoria">
                  Ver auditoria
                  <ArrowRight size={12} />
                </Link>
              </Button>
            )}
          </div>
          {data.company && can(data.permissions, "auditoria") ? (
            <RecentActivity companyId={data.company.id} />
          ) : (
            <div className="activity-list">
              <div className="activity-row">
                <div className="company-icon">
                  <Clock3 size={16} />
                </div>
                <div>
                  <p>Nenhuma atividade por enquanto</p>
                  <small>
                    {data.company
                      ? "Sem acesso à auditoria."
                      : "As atividades aparecerão após o cadastro da empresa."}
                  </small>
                </div>
              </div>
            </div>
          )}
        </section>
        <section>
          <div className="section-heading">
            <h2>Configuração inicial</h2>
            <span className="subtle-label">{data.company ? "3 de 3" : "1 de 3"} concluídos</span>
          </div>
          <div className="setup-list">
            {[
              { title: "Sua conta", done: true, path: "/minha-conta" },
              {
                title: "Cadastro da empresa",
                done: !!data.company,
                path: "/administracao/empresa",
              },
              { title: "Perfil de acesso", done: !!data.company, path: "/administracao/perfis" },
            ].map((row) => (
              <Link to={row.path} className="setup-row" key={row.title}>
                {row.done ? <CheckCircle2 /> : <Circle className="text-muted-foreground" />}
                <span>{row.title}</span>
                <ChevronIcon />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
function ChevronIcon() {
  return <ArrowRight size={13} />;
}
