import { useState, type ChangeEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ImageUp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AccessDenied, LoadingState } from "@/components/shared/states";
import { supabase } from "@/integrations/supabase/client";
import { foundationOptions } from "@/modules/foundation/queries";
import { can } from "@/modules/foundation/navigation";
import { CompanyPage } from "@/modules/foundation/company-page";
import {
  colorOptions,
  fieldLabels,
  historyValue,
  idleOptions,
  kindLabels,
  orderNumber,
  passwordHint,
  periodOptions,
  sections,
  tableLabels,
  type FinanceSettings,
  type OrderSettings,
  type SectionKey,
  type Settings,
} from "./config";
import { LOGO_BUCKET, useLogoUrl } from "./appearance";
import { PreferencesForm } from "./preferences-form";
import { settingsAdminOptions, settingsHistoryOptions } from "./queries";
import { HISTORY_PAGE, saveSettings } from "./settings.functions";
import { sectionSchemas, type SavableSection } from "./validation";
import { roundingOptions } from "@/modules/pricing/config";
import { Actions, Card, Fixed, NumberField, Toggle, same } from "./settings-ui";
type Save = (section: SavableSection, values: unknown, critical?: string[]) => void;
type SectionProps = { settings: Settings; canEdit: boolean; busy: boolean; save: Save };
type Admin = Awaited<ReturnType<typeof import("./settings.functions").getSettingsAdmin>>;
export function SettingsPage({
  section,
  onSection,
}: {
  section: string;
  onSection: (value: SectionKey) => void;
}) {
  const { data } = useSuspenseQuery(foundationOptions());
  const queryClient = useQueryClient();
  const persist = useServerFn(saveSettings);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{
    section: SavableSection;
    values: unknown;
    critical: string[];
  } | null>(null);
  const company = data.company;
  const allowed = !!company && can(data.permissions, "configuracoes");
  const admin = useQuery({ ...settingsAdminOptions(company?.id ?? ""), enabled: allowed });
  if (!company) return <CompanyPage />;
  if (!allowed) return <AccessDenied />;
  const companyId = company.id;
  const current = sections.find((item) => item.key === section) ?? sections[0];
  const canEdit = can(data.permissions, current.module, "editar");
  async function run(target: SavableSection, values: unknown) {
    setBusy(true);
    try {
      await persist({ data: { companyId, section: target, values } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["foundation"] }),
        queryClient.invalidateQueries({ queryKey: ["settings"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      ]);
      toast.success("Configurações salvas.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
      setPending(null);
    }
  }
  const save: Save = (target, values, critical = []) => {
    const parsed = sectionSchemas[target].safeParse(values);
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? "";
      toast.error(!message || message.startsWith("Invalid") ? "Confira os campos numéricos informados." : message);
      return;
    }
    // Critical rules are never saved without an explicit confirmation.
    if (critical.length) setPending({ section: target, values: parsed.data, critical });
    else void run(target, parsed.data);
  };
  const props = { settings: data.settings, canEdit, busy, save };
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Administração</div>
          <h1>Configurações</h1>
          <p>Regras operacionais e administrativas da empresa.</p>
        </div>
      </div>
      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Seções das configurações">
          {sections.map((item) => (
            <button
              key={item.key}
              type="button"
              className={item.key === current.key ? "active" : ""}
              aria-current={item.key === current.key ? "page" : undefined}
              onClick={() => onSection(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="settings-content">
          {current.key === "geral" && (
            <General key={JSON.stringify(data.settings.empresa)} companyId={companyId} {...props} />
          )}
          {current.key === "pedidos" &&
            (admin.data ? (
              <Orders
                key={JSON.stringify([data.settings.pedidos, admin.data.perfis])}
                admin={admin.data}
                {...props}
              />
            ) : (
              <LoadingState />
            ))}
          {current.key === "precos" && (
            <Prices key={JSON.stringify(data.settings.empresa)} {...props} />
          )}
          {current.key === "estoque" && (
            <Stock key={JSON.stringify(data.settings.estoque)} {...props} />
          )}
          {current.key === "financeiro" &&
            (admin.data ? (
              <Finance
                key={JSON.stringify(data.settings.financeiro)}
                admin={admin.data}
                {...props}
              />
            ) : (
              <LoadingState />
            ))}
          {current.key === "documentos" && (
            <Documents key={JSON.stringify(data.settings.pedidos)} {...props} />
          )}
          {current.key === "notificacoes" && (
            <Notifications key={JSON.stringify(data.settings.empresa)} {...props} />
          )}
          {current.key === "seguranca" && (
            <Security key={JSON.stringify(data.settings.empresa)} {...props} />
          )}
          {current.key === "personalizacao" && (
            <Appearance key={data.settings.empresa.cor_principal} {...props} />
          )}
          {current.key === "relatorios" && (
            <Reports key={JSON.stringify(data.settings.empresa)} {...props} />
          )}
          {current.key === "historico" && <History companyId={companyId} />}
        </div>
      </div>
      <AlertDialog open={!!pending} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar alteração crítica?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p>Estas alterações mudam o comportamento do sistema para todos os usuários:</p>
                <ul className="settings-critical">
                  {pending?.critical.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <p>Documentos e movimentações já efetivados não são alterados.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                if (pending) void run(pending.section, pending.values);
              }}
            >
              Confirmar e salvar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
function General({ companyId, settings, canEdit, busy, save }: SectionProps & { companyId: string }) {
  const { data } = useSuspenseQuery(foundationOptions());
  const company = data.company;
  const initial = {
    nome_sistema: settings.empresa.nome_sistema,
    logo_path: settings.empresa.logo_path,
  };
  const [draft, setDraft] = useState(initial);
  const [uploading, setUploading] = useState(false);
  const logo = useLogoUrl(draft.logo_path);
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.type !== "image/png" && file.type !== "image/jpeg")
      return void toast.error("Envie uma imagem PNG ou JPG.");
    if (file.size > 500 * 1024) return void toast.error("O logotipo deve ter no máximo 500 KB.");
    setUploading(true);
    const path = `${companyId}/logo-${Date.now()}.${file.type === "image/png" ? "png" : "jpg"}`;
    const result = await supabase.storage
      .from(LOGO_BUCKET)
      .upload(path, file, { contentType: file.type });
    setUploading(false);
    if (result.error) return void toast.error("Não foi possível enviar o logotipo.");
    setDraft((value) => ({ ...value, logo_path: path }));
  }
  const rows = company
    ? [
        ["Razão social", company.razao_social],
        ["Nome fantasia", company.nome_fantasia],
        ["CNPJ", company.cnpj ?? ""],
        ["Inscrição estadual", company.inscricao_estadual],
        ["Telefone", company.telefone],
        ["E-mail", company.email],
        ["Endereço", company.endereco],
        ["Cidade / UF", [company.cidade, company.uf].filter(Boolean).join(" / ")],
        ["CEP", company.cep],
      ]
    : [];
  return (
    <>
      <Card
        title="Dados da empresa"
        description="Os dados cadastrais ficam em um único lugar, o cadastro da empresa, e são usados em todo o sistema."
      >
        <dl className="settings-facts">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || "—"}</dd>
            </div>
          ))}
        </dl>
        {can(data.permissions, "empresa") && (
          <div className="form-actions">
            <Button asChild variant="outline">
              <Link to="/administracao/empresa">Editar dados da empresa</Link>
            </Button>
          </div>
        )}
      </Card>
      <Card
        title="Identificação do sistema"
        description="Nome e logotipo exibidos no menu, no espelho do pedido e nos relatórios."
      >
        <div className="form-grid">
          <div className="field">
            <label htmlFor="set-name">Nome do sistema</label>
            <input
              id="set-name"
              value={draft.nome_sistema}
              maxLength={40}
              disabled={!canEdit || busy}
              onChange={(e) => setDraft({ ...draft, nome_sistema: e.target.value })}
            />
          </div>
          <div className="field">
            <span className="settings-label">Logotipo</span>
            <div className="settings-logo">
              {logo ? <img src={logo} alt="Logotipo da empresa" /> : <span>Sem logotipo</span>}
              {canEdit && (
                <>
                  <Button asChild variant="outline" size="sm" disabled={uploading || busy}>
                    <label>
                      <ImageUp />
                      {uploading ? "Enviando..." : "Enviar imagem"}
                      <input type="file" accept="image/png,image/jpeg" hidden onChange={upload} />
                    </label>
                  </Button>
                  {draft.logo_path && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setDraft({ ...draft, logo_path: "" })}
                    >
                      <Trash2 />
                      Remover
                    </Button>
                  )}
                </>
              )}
            </div>
            <small className="settings-hint">PNG ou JPG, até 500 KB.</small>
          </div>
        </div>
        <Actions
          dirty={!same(draft, initial)}
          busy={busy}
          canEdit={canEdit}
          onReset={() => setDraft(initial)}
          onSave={() => save("geral", draft)}
        />
      </Card>
      <Card
        title="Padrões regionais"
        description="Padrões fixos desta versão do sistema, aplicados a datas, valores e horários."
      >
        <Fixed label="Fuso horário" value="Brasília (GMT-3)" hint="Usado para definir o dia de vencimentos, baixas e relatórios." />
        <Fixed label="Idioma" value="Português (Brasil)" hint="Idioma de todas as telas e documentos." />
        <Fixed label="Formato de data" value="dd/mm/aaaa" hint="Formato das datas exibidas e impressas." />
        <Fixed label="Formato de números" value="1.234,56" hint="Ponto para milhares e vírgula para decimais." />
        <Fixed label="Moeda padrão" value="BRL — Real brasileiro" hint="Moeda de pedidos, contas e relatórios." />
      </Card>
    </>
  );
}
const orderKeys = [
  "prefixo",
  "numero_inicial",
  "permitir_desconto",
  "permitir_acrescimo",
  "permitir_reabrir",
  "permitir_cancelar_concluido",
] as const;
type OrderRules = Pick<OrderSettings, (typeof orderKeys)[number]>;
const pick = <T extends object, K extends keyof T>(source: T, keys: readonly K[]) =>
  Object.fromEntries(keys.map((key) => [key, source[key]])) as Pick<T, K>;
function Orders({ settings, canEdit, busy, save, admin }: SectionProps & { admin: Admin }) {
  const initial = {
    entrada: pick(settings.pedidos.entrada, orderKeys),
    saida: pick(settings.pedidos.saida, orderKeys),
    limites: Object.fromEntries(admin.perfis.map((p) => [p.id, p.limite_desconto.replace(".", ",")])),
  };
  const [draft, setDraft] = useState(initial);
  const off = !canEdit || busy;
  const column = (kind: "entrada" | "saida") => {
    const value = draft[kind];
    const set = (patch: Partial<OrderRules>) => setDraft({ ...draft, [kind]: { ...value, ...patch } });
    const last = admin.ultimoPedido[kind];
    return (
      <div className="settings-column">
        <h3>{kindLabels[kind]}</h3>
        <div className="form-grid">
          <div className="field">
            <label htmlFor={`${kind}-prefix`}>Prefixo</label>
            <input
              id={`${kind}-prefix`}
              value={value.prefixo}
              maxLength={8}
              placeholder={kind === "entrada" ? "PC-" : "PV-"}
              disabled={off}
              onChange={(e) => set({ prefixo: e.target.value })}
            />
            <small className="settings-hint">Aparece antes do número nas telas e no espelho.</small>
          </div>
          <NumberField
            id={`${kind}-start`}
            label="Início da numeração"
            hint={last ? `Último pedido lançado: nº ${last}. Só vale se for maior.` : "Número do primeiro pedido."}
            value={value.numero_inicial}
            disabled={off}
            onChange={(numero_inicial) => set({ numero_inicial })}
          />
        </div>
        <Toggle
          id={`${kind}-discount`}
          label="Permitir desconto"
          hint="Desligado, o pedido não aceita desconto nos itens nem no total."
          checked={value.permitir_desconto}
          disabled={off}
          onChange={(permitir_desconto) => set({ permitir_desconto })}
        />
        <Toggle
          id={`${kind}-increase`}
          label="Permitir acréscimo"
          hint="Desligado, o pedido não aceita acréscimo nos itens nem no total."
          checked={value.permitir_acrescimo}
          disabled={off}
          onChange={(permitir_acrescimo) => set({ permitir_acrescimo })}
        />
        <Toggle
          id={`${kind}-reopen`}
          label="Permitir alterar pedidos confirmados"
          hint="Um pedido confirmado pode voltar para rascunho e ser editado, desde que ainda não tenha movimentado o estoque."
          checked={value.permitir_reabrir}
          disabled={off}
          onChange={(permitir_reabrir) => set({ permitir_reabrir })}
        />
        <Toggle
          id={`${kind}-cancel`}
          label="Permitir cancelar pedidos concluídos"
          hint="O cancelamento estorna o estoque e cancela a conta gerada. Desligado, pedidos concluídos ficam definitivos."
          checked={value.permitir_cancelar_concluido}
          disabled={off}
          onChange={(permitir_cancelar_concluido) => set({ permitir_cancelar_concluido })}
        />
      </div>
    );
  };
  function submit() {
    const critical: string[] = [];
    for (const kind of ["entrada", "saida"] as const) {
      const before = initial[kind];
      const after = draft[kind];
      const name = kindLabels[kind]?.toLowerCase();
      if (after.numero_inicial !== before.numero_inicial)
        critical.push(`Os próximos ${name} serão numerados a partir de ${after.numero_inicial}.`);
      if (after.permitir_reabrir && !before.permitir_reabrir)
        critical.push(`${kindLabels[kind]} confirmados poderão voltar para rascunho e ser alterados.`);
      if (after.permitir_cancelar_concluido !== before.permitir_cancelar_concluido)
        critical.push(
          after.permitir_cancelar_concluido
            ? `${kindLabels[kind]} concluídos poderão ser cancelados.`
            : `${kindLabels[kind]} concluídos não poderão mais ser cancelados.`,
        );
    }
    save(
      "pedidos",
      {
        entrada: draft.entrada,
        saida: draft.saida,
        limites: admin.perfis.map((p) => ({
          perfil_id: p.id,
          limite_desconto: (draft.limites[p.id] ?? "").trim().replace(",", "."),
        })),
      },
      critical,
    );
  }
  return (
    <>
      <Card title="Regras dos pedidos" description="Regras separadas para pedidos de entrada (compras) e de saída (vendas). O banco de dados recusa o que não for permitido aqui.">
        <div className="settings-columns">
          {column("entrada")}
          {column("saida")}
        </div>
      </Card>
      <Card
        title="Limite de desconto por perfil"
        description="Percentual máximo de desconto (itens + total) que cada perfil pode conceder em pedidos de saída. Em branco, sem limite."
      >
        <div className="catalog-table-wrap">
          <table className="catalog-table">
            <thead>
              <tr>
                <th>Perfil de acesso</th>
                <th>Limite de desconto (%)</th>
              </tr>
            </thead>
            <tbody>
              {admin.perfis.map((profile) => (
                <tr key={profile.id}>
                  <td className="catalog-primary-cell">
                    {profile.nome}
                    {!profile.ativo && " (inativo)"}
                  </td>
                  <td>
                    <input
                      className="settings-cell-input"
                      aria-label={`Limite de desconto do perfil ${profile.nome}`}
                      inputMode="decimal"
                      placeholder="Sem limite"
                      value={draft.limites[profile.id] ?? ""}
                      disabled={off}
                      onChange={(e) =>
                        setDraft({ ...draft, limites: { ...draft.limites, [profile.id]: e.target.value } })
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Actions
          dirty={!same(draft, initial)}
          busy={busy}
          canEdit={canEdit}
          onReset={() => setDraft(initial)}
          onSave={submit}
        />
      </Card>
      <Card title="Regras fixas">
        <Fixed label="Numeração automática" value="Sempre ativa" hint="Cada pedido recebe o próximo número livre; números nunca se repetem." />
        <Fixed label="Motivo no cancelamento" value="Sempre exigido" hint="Todo cancelamento registra o motivo no histórico do pedido." />
        <Fixed label="Aprovação antes da confirmação" value="Indisponível" hint="Depende do fluxo de aprovações, ainda não implementado." />
      </Card>
    </>
  );
}
const priceKeys = [
  "preco_item_ausente",
  "preco_sem_tabela",
  "preco_arredondamento",
  "preco_acima_limite",
] as const;
function Prices({ settings, canEdit, busy, save }: SectionProps) {
  const initial = pick(settings.empresa, priceKeys);
  const [draft, setDraft] = useState(initial);
  const off = !canEdit || busy;
  const field = (
    id: string,
    label: string,
    hint: string,
    value: string,
    options: readonly { value: string; label: string }[],
    onChange: (value: string) => void,
  ) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} disabled={off} onChange={(e) => onChange(e.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <small className="settings-hint">{hint}</small>
    </div>
  );
  function submit() {
    const critical: string[] = [];
    if (draft.preco_sem_tabela === "bloquear" && initial.preco_sem_tabela !== "bloquear")
      critical.push("Produtos sem preço em uma tabela vigente não poderão mais ser vendidos.");
    if (draft.preco_acima_limite !== initial.preco_acima_limite)
      critical.push(
        draft.preco_acima_limite === "autorizar"
          ? "Pedidos com desconto acima do limite serão aceitos como rascunho e só poderão ser confirmados depois de autorizados."
          : "Descontos acima do limite do perfil voltarão a ser recusados.",
      );
    save("precos", draft, critical);
  }
  return (
    <Card
      title="Regras de preço"
      description="Valem para os pedidos de saída do ERP e do Nexo MK Vendas. A prioridade é sempre: tabela do cliente, tabela do vendedor, tabela geral."
    >
      <div className="form-grid">
        {field(
          "price-missing",
          "Produto que não está na tabela aplicada",
          "Ex.: a tabela do cliente só tem alguns produtos.",
          draft.preco_item_ausente,
          [
            { value: "proxima", label: "Procurar na próxima tabela da prioridade" },
            { value: "regra", label: "Aplicar direto a regra de venda sem tabela" },
          ],
          (value) => setDraft({ ...draft, preco_item_ausente: value === "regra" ? "regra" : "proxima" }),
        )}
        {field(
          "price-none",
          "Venda sem tabela de preços",
          "Quando nenhuma tabela vigente tem o produto.",
          draft.preco_sem_tabela,
          [
            { value: "cadastro", label: "Usar o preço de venda do cadastro" },
            { value: "bloquear", label: "Não permitir a venda" },
          ],
          (value) => setDraft({ ...draft, preco_sem_tabela: value === "bloquear" ? "bloquear" : "cadastro" }),
        )}
        {field(
          "price-limit",
          "Desconto acima do limite do perfil",
          "Preço abaixo da tabela conta como desconto. Os limites ficam na seção Pedidos.",
          draft.preco_acima_limite,
          [
            { value: "bloquear", label: "Recusar o pedido" },
            { value: "autorizar", label: "Exigir autorização antes de confirmar" },
          ],
          (value) => setDraft({ ...draft, preco_acima_limite: value === "autorizar" ? "autorizar" : "bloquear" }),
        )}
        {field(
          "price-rounding",
          "Arredondamento padrão dos reajustes",
          "Sugerido ao reajustar preços em lote.",
          draft.preco_arredondamento.toFixed(2),
          roundingOptions,
          (value) => setDraft({ ...draft, preco_arredondamento: Number(value) }),
        )}
      </div>
      <Actions
        dirty={!same(draft, initial)}
        busy={busy}
        canEdit={canEdit}
        onReset={() => setDraft(initial)}
        onSave={submit}
      />
    </Card>
  );
}
function Stock({ settings, canEdit, busy, save }: SectionProps) {
  const initial = settings.estoque;
  const [draft, setDraft] = useState(initial);
  const off = !canEdit || busy;
  function submit() {
    const critical: string[] = [];
    if (draft.controle_ativo !== initial.controle_ativo)
      critical.push(
        draft.controle_ativo
          ? "O controle de estoque será ativado: pedidos concluídos voltam a movimentar o estoque. Pedidos concluídos enquanto esteve desligado não serão lançados."
          : "O controle de estoque será desativado: pedidos serão concluídos sem movimentar o estoque e não será possível lançar movimentações, transferências ou inventários.",
      );
    if (draft.permitir_estoque_negativo !== initial.permitir_estoque_negativo)
      critical.push(
        draft.permitir_estoque_negativo
          ? "Saídas maiores que o saldo passarão a ser aceitas, deixando o estoque negativo."
          : "Saídas maiores que o saldo disponível passarão a ser recusadas.",
      );
    save("estoque", draft, critical);
  }
  return (
    <>
      <Card title="Controle de estoque" description="Estas regras valem para as próximas movimentações; o histórico já lançado nunca é alterado.">
        <Toggle id="stk-on" label="Controle de estoque ativo" hint="Desligado, os pedidos são concluídos sem movimentar o estoque." checked={draft.controle_ativo} disabled={off} onChange={(controle_ativo) => setDraft({ ...draft, controle_ativo })} />
        <Toggle id="stk-neg" label="Permitir estoque negativo" hint="Aceita saídas maiores que o saldo disponível no local." checked={draft.permitir_estoque_negativo} disabled={off} onChange={(permitir_estoque_negativo) => setDraft({ ...draft, permitir_estoque_negativo })} />
        <Toggle id="stk-manual" label="Permitir movimentação manual" hint="Entradas e saídas avulsas, sem pedido. Ajustes com justificativa continuam disponíveis." checked={draft.permitir_movimentacao_manual} disabled={off} onChange={(permitir_movimentacao_manual) => setDraft({ ...draft, permitir_movimentacao_manual })} />
        <Toggle id="stk-transfer" label="Permitir transferência entre locais" hint="Criação e efetivação de transferências entre locais de estoque." checked={draft.permitir_transferencia} disabled={off} onChange={(permitir_transferencia) => setDraft({ ...draft, permitir_transferencia })} />
        <div className="form-grid">
          <NumberField id="stk-min" label="Estoque mínimo padrão" hint="Sugerido ao cadastrar um novo produto." step="0.001" value={draft.estoque_minimo_padrao} disabled={off} onChange={(estoque_minimo_padrao) => setDraft({ ...draft, estoque_minimo_padrao })} />
          <NumberField id="stk-max" label="Estoque máximo padrão" hint="Sugerido ao cadastrar um novo produto." step="0.001" value={draft.estoque_maximo_padrao} disabled={off} onChange={(estoque_maximo_padrao) => setDraft({ ...draft, estoque_maximo_padrao })} />
        </div>
        <Actions dirty={!same(draft, initial)} busy={busy} canEdit={canEdit} onReset={() => setDraft(initial)} onSave={submit} />
      </Card>
      <Card title="Regras fixas">
        <Fixed label="Método de valorização" value="Custo médio ponderado" hint="Não pode ser trocado: mudar o método distorceria o custo das movimentações já lançadas." />
        <Fixed label="Justificativa nos ajustes" value="Sempre exigida" hint="Todo ajuste de estoque registra motivo e observação." />
        <Fixed label="Aprovação de ajustes" value="Indisponível" hint="Depende do fluxo de aprovações, ainda não implementado." />
      </Card>
    </>
  );
}
function Finance({ settings, canEdit, busy, save, admin }: SectionProps & { admin: Admin }) {
  const clean = (value: FinanceSettings) => ({
    ...value,
    categoria_padrao_id: value.categoria_padrao_id ?? "",
    conta_padrao_id: value.conta_padrao_id ?? "",
  });
  const initial = { pagar: clean(settings.financeiro.pagar), receber: clean(settings.financeiro.receber) };
  const [draft, setDraft] = useState(initial);
  const off = !canEdit || busy;
  const column = (kind: "pagar" | "receber") => {
    const value = draft[kind];
    const set = (patch: Partial<ReturnType<typeof clean>>) =>
      setDraft({ ...draft, [kind]: { ...value, ...patch } });
    const type = kind === "pagar" ? "despesa" : "receita";
    return (
      <div className="settings-column">
        <h3>{kindLabels[kind]}</h3>
        <div className="form-grid">
          <div className="field">
            <label htmlFor={`${kind}-cat`}>Categoria padrão de {type}s</label>
            <select id={`${kind}-cat`} value={value.categoria_padrao_id} disabled={off} onChange={(e) => set({ categoria_padrao_id: e.target.value })}>
              <option value="">Sem categoria padrão</option>
              {admin.categorias.filter((c) => c.tipo === type).map((c) => (
                <option key={c.id} value={c.id}>{c.nome}</option>
              ))}
            </select>
            <small className="settings-hint">Usada nas contas geradas por pedidos e sugerida nas novas contas.</small>
          </div>
          <div className="field">
            <label htmlFor={`${kind}-acc`}>Conta financeira padrão</label>
            <select id={`${kind}-acc`} value={value.conta_padrao_id} disabled={off} onChange={(e) => set({ conta_padrao_id: e.target.value })}>
              <option value="">Sem conta padrão</option>
              {admin.contas.map((c) => (
                <option key={c.id} value={c.id}>{c.nome}</option>
              ))}
            </select>
            <small className="settings-hint">Vem selecionada ao registrar uma baixa.</small>
          </div>
        </div>
        <Toggle id={`${kind}-partial`} label="Permitir baixa parcial" hint="Desligado, a baixa precisa quitar o saldo inteiro da parcela." checked={value.permitir_baixa_parcial} disabled={off} onChange={(permitir_baixa_parcial) => set({ permitir_baixa_parcial })} />
        <Toggle id={`${kind}-due`} label="Permitir alteração de vencimento" hint="Desligado, o vencimento de contas já lançadas não pode ser mudado." checked={value.permitir_alterar_vencimento} disabled={off} onChange={(permitir_alterar_vencimento) => set({ permitir_alterar_vencimento })} />
        <Toggle id={`${kind}-interest`} label="Permitir juros" hint="Aceita juros no registro da baixa." checked={value.permitir_juros} disabled={off} onChange={(permitir_juros) => set({ permitir_juros })} />
        <Toggle id={`${kind}-fine`} label="Permitir multa" hint="Aceita multa no registro da baixa." checked={value.permitir_multa} disabled={off} onChange={(permitir_multa) => set({ permitir_multa })} />
        <Toggle id={`${kind}-disc`} label="Permitir desconto financeiro" hint="Aceita desconto no registro da baixa." checked={value.permitir_desconto} disabled={off} onChange={(permitir_desconto) => set({ permitir_desconto })} />
        <div className="form-grid">
          <NumberField id={`${kind}-rate`} label="Juros padrão (% ao mês)" hint="Sugerido na baixa de parcelas vencidas, proporcional aos dias de atraso." step="0.001" value={value.juros_padrao} disabled={off} onChange={(juros_padrao) => set({ juros_padrao })} />
          <NumberField id={`${kind}-penalty`} label="Multa padrão (%)" hint="Sugerida na baixa de parcelas vencidas, sobre o saldo." step="0.001" value={value.multa_padrao} disabled={off} onChange={(multa_padrao) => set({ multa_padrao })} />
          <NumberField id={`${kind}-tol`} label="Tolerância de arredondamento (R$)" hint="Uma diferença de até este valor é lançada como desconto e a parcela é quitada." step="0.01" value={value.tolerancia} disabled={off} onChange={(tolerancia) => set({ tolerancia })} />
        </div>
      </div>
    );
  };
  function submit() {
    const critical: string[] = [];
    for (const kind of ["pagar", "receber"] as const) {
      if (!draft[kind].permitir_baixa_parcial && initial[kind].permitir_baixa_parcial)
        critical.push(`${kindLabels[kind]}: baixas parciais deixarão de ser aceitas.`);
      if (draft[kind].tolerancia !== initial[kind].tolerancia)
        critical.push(`${kindLabels[kind]}: diferenças de até R$ ${draft[kind].tolerancia.toFixed(2).replace(".", ",")} serão quitadas como desconto.`);
    }
    save("financeiro", draft, critical);
  }
  return (
    <>
      <Card title="Regras financeiras" description="Regras separadas para contas a pagar e a receber. Valem para os próximos lançamentos; baixas já registradas não mudam.">
        <div className="settings-columns">
          {column("pagar")}
          {column("receber")}
        </div>
        <Actions dirty={!same(draft, initial)} busy={busy} canEdit={canEdit} onReset={() => setDraft(initial)} onSave={submit} />
      </Card>
      <Card title="Regras fixas">
        <Fixed label="Justificativa nos estornos" value="Sempre exigida" hint="Todo estorno de baixa registra o motivo." />
        <Fixed label="Aprovação de estornos" value="Indisponível" hint="Depende do fluxo de aprovações, ainda não implementado." />
      </Card>
    </>
  );
}
function Documents({ settings, canEdit, busy, save }: SectionProps) {
  const initial = {
    entrada: pick(settings.pedidos.entrada, ["digitos", "observacoes_padrao"] as const),
    saida: pick(settings.pedidos.saida, ["digitos", "observacoes_padrao"] as const),
  };
  const [draft, setDraft] = useState(initial);
  const off = !canEdit || busy;
  const column = (kind: "entrada" | "saida") => {
    const value = draft[kind];
    const set = (patch: Partial<typeof value>) => setDraft({ ...draft, [kind]: { ...value, ...patch } });
    const digits = Number.isFinite(value.digitos) ? Math.min(Math.max(value.digitos, 0), 10) : 0;
    return (
      <div className="settings-column">
        <h3>{kindLabels[kind]}</h3>
        <NumberField id={`${kind}-digits`} label="Quantidade de dígitos" hint="Completa o número com zeros à esquerda. Use 0 para não completar." value={value.digitos} disabled={off} onChange={(digitos) => set({ digitos })} />
        <p className="settings-preview">
          Máscara: <strong>{orderNumber({ ...settings.pedidos[kind], digitos: digits }, 123)}</strong>
        </p>
        <div className="field">
          <label htmlFor={`${kind}-notes`}>Observações padrão</label>
          <textarea id={`${kind}-notes`} rows={4} maxLength={1000} value={value.observacoes_padrao} disabled={off} onChange={(e) => set({ observacoes_padrao: e.target.value })} />
          <small className="settings-hint">Texto que já vem preenchido nas observações de um novo pedido.</small>
        </div>
      </div>
    );
  };
  return (
    <>
      <Card title="Identificação dos documentos" description="O prefixo é definido em Pedidos. A máscara muda só a forma de exibir: o número gravado nunca é alterado, então não há risco de duplicidade.">
        <div className="settings-columns">
          {column("entrada")}
          {column("saida")}
        </div>
        <Actions dirty={!same(draft, initial)} busy={busy} canEdit={canEdit} onReset={() => setDraft(initial)} onSave={() => save("documentos", draft)} />
      </Card>
      <Card title="Regras fixas">
        <Fixed label="Numeração automática" value="Sempre ativa" hint="Pedidos, contas, baixas, movimentações, transferências e inventários são numerados em sequência por empresa." />
        <Fixed label="Reinicialização anual" value="Indisponível" hint="Os números são únicos por empresa e tipo; reiniciar a contagem criaria números repetidos." />
      </Card>
    </>
  );
}
const notices = [
  ["notif_pedidos_confirmados", "Pedidos confirmados", "Pedidos confirmados que aguardam processamento."],
  ["notif_estoque_minimo", "Estoque abaixo do mínimo", "Produtos com saldo abaixo do estoque mínimo cadastrado."],
  ["notif_sem_estoque", "Produtos sem estoque", "Produtos ativos com saldo zerado ou negativo."],
  ["notif_pagar_vencendo", "Contas a pagar próximas do vencimento", "Parcelas a pagar que vencem dentro da antecedência definida."],
  ["notif_receber_vencendo", "Contas a receber próximas do vencimento", "Parcelas a receber que vencem dentro da antecedência definida."],
  ["notif_vencidas", "Contas vencidas", "Parcelas a pagar e a receber em atraso."],
  ["notif_inventarios", "Inventários pendentes de aprovação", "Inventários em contagem que ainda não foram aprovados."],
] as const;
const noticeKeys = [...notices.map((item) => item[0]), "notif_dias_pagar", "notif_dias_receber"] as const;
function Notifications({ settings, canEdit, busy, save }: SectionProps) {
  const initial = pick(settings.empresa, noticeKeys);
  const [draft, setDraft] = useState(initial);
  const off = !canEdit || busy;
  return (
    <>
      <Card title="Notificações internas" description="Avisos exibidos no sino do topo da tela. Cada usuário vê apenas os avisos dos módulos que pode acessar.">
        {notices.map(([key, label, hint]) => (
          <Toggle key={key} id={key} label={label} hint={hint} checked={draft[key]} disabled={off} onChange={(value) => setDraft({ ...draft, [key]: value })} />
        ))}
        <div className="form-grid">
          <NumberField id="notif-pay" label="Antecedência das contas a pagar (dias)" hint="Ex.: 3 avisa sobre contas que vencem em até 3 dias." value={draft.notif_dias_pagar} disabled={off} onChange={(notif_dias_pagar) => setDraft({ ...draft, notif_dias_pagar })} />
          <NumberField id="notif-receive" label="Antecedência das contas a receber (dias)" value={draft.notif_dias_receber} disabled={off} onChange={(notif_dias_receber) => setDraft({ ...draft, notif_dias_receber })} />
        </div>
        <Actions dirty={!same(draft, initial)} busy={busy} canEdit={canEdit} onReset={() => setDraft(initial)} onSave={() => save("notificacoes", draft)} />
      </Card>
      <Card title="Regras fixas">
        <Fixed label="Pedidos pendentes de aprovação" value="Indisponível" hint="Depende do fluxo de aprovações, ainda não implementado." />
      </Card>
    </>
  );
}
const securityKeys = ["sessao_inatividade_min", "sessao_unica", "senha_minimo", "senha_maiuscula", "senha_simbolo"] as const;
function Security({ settings, canEdit, busy, save }: SectionProps) {
  const initial = pick(settings.empresa, securityKeys);
  const [draft, setDraft] = useState(initial);
  const off = !canEdit || busy;
  return (
    <>
      <Card title="Sessão" description="As regras de proteção do sistema (permissões, bloqueio de usuários inativos e auditoria) não podem ser desligadas.">
        <div className="field">
          <label htmlFor="sec-idle">Encerrar a sessão por inatividade</label>
          <select id="sec-idle" value={draft.sessao_inatividade_min} disabled={off} onChange={(e) => setDraft({ ...draft, sessao_inatividade_min: Number(e.target.value) })}>
            {idleOptions.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
          <small className="settings-hint">Sem uso do sistema por este tempo, o usuário é desconectado e precisa entrar de novo.</small>
        </div>
        <Toggle id="sec-single" label="Permitir apenas uma sessão por usuário" hint="Ao entrar em um novo computador ou navegador, as outras sessões do usuário são encerradas (em até uma hora)." checked={draft.sessao_unica} disabled={off} onChange={(sessao_unica) => setDraft({ ...draft, sessao_unica })} />
      </Card>
      <Card title="Política de senhas" description="A regra básica (8 caracteres, com letras e números) vale sempre; aqui só é possível torná-la mais exigente.">
        <div className="form-grid">
          <NumberField id="sec-min" label="Tamanho mínimo da senha" hint="De 8 a 64 caracteres." value={draft.senha_minimo} disabled={off} onChange={(senha_minimo) => setDraft({ ...draft, senha_minimo })} />
        </div>
        <Toggle id="sec-upper" label="Exigir letra maiúscula" hint="A senha precisa ter ao menos uma letra maiúscula." checked={draft.senha_maiuscula} disabled={off} onChange={(senha_maiuscula) => setDraft({ ...draft, senha_maiuscula })} />
        <Toggle id="sec-symbol" label="Exigir símbolo" hint="A senha precisa ter ao menos um caractere especial." checked={draft.senha_simbolo} disabled={off} onChange={(senha_simbolo) => setDraft({ ...draft, senha_simbolo })} />
        <p className="settings-preview">Regra atual: {passwordHint(Number.isFinite(draft.senha_minimo) ? draft : { ...draft, senha_minimo: 8 })}</p>
        <Actions dirty={!same(draft, initial)} busy={busy} canEdit={canEdit} onReset={() => setDraft(initial)} onSave={() => save("seguranca", draft, ["As regras de sessão e de senha passam a valer para todos os usuários da empresa. Senhas já cadastradas continuam válidas até a próxima troca."])} />
      </Card>
      <Card title="Regras fixas">
        <Fixed label="Confirmação em operações críticas" value="Sempre ativa" hint="Cancelamentos, estornos e exclusões sempre pedem confirmação." />
        <Fixed label="Registro de alterações administrativas" value="Sempre ativo" hint="Toda alteração de usuários, perfis, permissões e configurações fica na auditoria e não pode ser apagada." />
        <Fixed label="Tentativas de autenticação" value="Serviço de acesso" hint="As tentativas de entrada são registradas pelo serviço de autenticação da plataforma; a consulta dentro do sistema ainda não está disponível." />
      </Card>
    </>
  );
}
function Appearance({ settings, canEdit, busy, save }: SectionProps) {
  const initial = settings.empresa.cor_principal;
  const [color, setColor] = useState(initial);
  return (
    <>
      <Card title="Identidade da empresa" description="A cor principal vale para todos os usuários. O nome e o logotipo do sistema ficam na seção Geral.">
        <div className="settings-swatches" role="radiogroup" aria-label="Cor principal">
          {colorOptions.map((item) => (
            <button key={item.value} type="button" role="radio" aria-checked={color === item.value} data-cor={item.value} disabled={!canEdit || busy} onClick={() => setColor(item.value)}>
              <span aria-hidden />
              {item.label}
            </button>
          ))}
        </div>
        <Actions dirty={color !== initial} busy={busy} canEdit={canEdit} onReset={() => setColor(initial)} onSave={() => save("personalizacao", { cor_principal: color })} />
      </Card>
      <PreferencesForm />
    </>
  );
}
const reportKeys = ["rel_periodo", "rel_linhas", "rel_formato", "rel_totais", "rel_logo", "rel_cabecalho", "rel_rodape"] as const;
function Reports({ settings, canEdit, busy, save }: SectionProps) {
  const initial = pick(settings.empresa, reportKeys);
  const [draft, setDraft] = useState(initial);
  const off = !canEdit || busy;
  return (
    <Card title="Padrões dos relatórios" description="Valem ao abrir um relatório; o usuário ainda pode trocar o período e a paginação na própria tela.">
      <div className="form-grid">
        <div className="field">
          <label htmlFor="rel-period">Período padrão</label>
          <select id="rel-period" value={draft.rel_periodo} disabled={off} onChange={(e) => setDraft({ ...draft, rel_periodo: e.target.value as typeof draft.rel_periodo })}>
            {periodOptions.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="rel-size">Registros por página</label>
          <select id="rel-size" value={draft.rel_linhas} disabled={off} onChange={(e) => setDraft({ ...draft, rel_linhas: Number(e.target.value) as typeof draft.rel_linhas })}>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="rel-format">Formato padrão de exportação</label>
          <select id="rel-format" value={draft.rel_formato} disabled={off} onChange={(e) => setDraft({ ...draft, rel_formato: e.target.value as typeof draft.rel_formato })}>
            <option value="xlsx">Excel</option>
            <option value="pdf">PDF</option>
          </select>
          <small className="settings-hint">O botão deste formato aparece em destaque.</small>
        </div>
      </div>
      <Toggle id="rel-totals" label="Exibir totais" hint="Mostra a linha de totais na tela, na impressão e nos arquivos exportados." checked={draft.rel_totais} disabled={off} onChange={(rel_totais) => setDraft({ ...draft, rel_totais })} />
      <Toggle id="rel-logo" label="Incluir logotipo" hint="Coloca o logotipo da empresa no cabeçalho da impressão e do PDF." checked={draft.rel_logo} disabled={off} onChange={(rel_logo) => setDraft({ ...draft, rel_logo })} />
      <div className="form-grid">
        <div className="field">
          <label htmlFor="rel-head">Texto do cabeçalho</label>
          <input id="rel-head" maxLength={200} value={draft.rel_cabecalho} disabled={off} onChange={(e) => setDraft({ ...draft, rel_cabecalho: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="rel-foot">Texto do rodapé</label>
          <input id="rel-foot" maxLength={200} value={draft.rel_rodape} disabled={off} onChange={(e) => setDraft({ ...draft, rel_rodape: e.target.value })} />
        </div>
      </div>
      <Actions dirty={!same(draft, initial)} busy={busy} canEdit={canEdit} onReset={() => setDraft(initial)} onSave={() => save("relatorios", draft)} />
    </Card>
  );
}
function History({ companyId }: { companyId: string }) {
  const [page, setPage] = useState(1);
  const query = useQuery(settingsHistoryOptions(companyId, page));
  if (query.isPending) return <LoadingState />;
  if (query.isError)
    return <p className="error-message" role="alert">{query.error.message}</p>;
  const pages = Math.max(1, Math.ceil(query.data.total / HISTORY_PAGE));
  const lines = query.data.rows.flatMap((row) =>
    Object.keys(row.antes)
      .filter((key) => key !== "tipo" && key !== "perfil")
      .map((key) => ({
        id: `${row.id}-${key}`,
        when: new Date(row.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }),
        who: row.responsavel,
        area: [tableLabels[row.tabela] ?? row.tabela, kindLabels[String(row.depois["tipo"] ?? "")], row.depois["perfil"]].filter(Boolean).join(" · "),
        field: fieldLabels[key] ?? key,
        before: historyValue(row.antes[key]),
        after: historyValue(row.depois[key]),
      })),
  );
  return (
    <Card title="Histórico de alterações" description="Registro permanente de cada configuração alterada. Não pode ser editado nem apagado.">
      {lines.length === 0 ? (
        <p className="settings-note">Nenhuma configuração foi alterada até agora.</p>
      ) : (
        <div className="catalog-table-wrap">
          <table className="catalog-table">
            <thead>
              <tr>
                <th>Data e hora</th>
                <th>Responsável</th>
                <th>Módulo</th>
                <th>Configuração</th>
                <th>Valor anterior</th>
                <th>Valor novo</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.id}>
                  <td>{line.when}</td>
                  <td>{line.who}</td>
                  <td>{line.area}</td>
                  <td className="catalog-primary-cell">{line.field}</td>
                  <td>{line.before}</td>
                  <td>{line.after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <div className="form-actions">
          <Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</Button>
          <span className="settings-note">Página {page} de {pages}</span>
          <Button type="button" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Próxima</Button>
        </div>
      )}
    </Card>
  );
}
