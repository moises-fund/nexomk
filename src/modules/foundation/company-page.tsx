import { useState, type FormEvent } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Save, Building2, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { foundationOptions } from "./queries";
import { saveCompany } from "./foundation.functions";
import { blankCompany, companySchema } from "./validation";
import { can } from "./navigation";
import { AccessDenied } from "@/components/shared/states";
import { toast } from "sonner";
const fields = [
  { key: "razao_social", label: "Razão social", required: true },
  { key: "nome_fantasia", label: "Nome fantasia" },
  { key: "cnpj", label: "CNPJ" },
  { key: "inscricao_estadual", label: "Inscrição estadual" },
  { key: "endereco", label: "Endereço" },
  { key: "cidade", label: "Cidade" },
  { key: "uf", label: "UF" },
  { key: "cep", label: "CEP" },
  { key: "telefone", label: "Telefone" },
  { key: "email", label: "E-mail" },
] as const;
export function CompanyPage() {
  const { data } = useSuspenseQuery(foundationOptions());
  const queryClient = useQueryClient();
  const save = useServerFn(saveCompany);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<ReturnType<typeof companySchema.parse> | null>(null);
  const company = data.company;
  const initial = company ? { ...company, cnpj: company.cnpj ?? "" } : blankCompany;
  if (company && !can(data.permissions, "empresa")) return <AccessDenied />;
  async function persist(values: ReturnType<typeof companySchema.parse>) {
    setBusy(true);
    setError("");
    try {
      await save({ data: { id: company?.id ?? null, company: values } });
      await queryClient.invalidateQueries({ queryKey: ["foundation"] });
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      toast.success(company ? "Empresa atualizada." : "Empresa cadastrada com sucesso.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
      setPending(null);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const result = companySchema.safeParse(values);
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Confira os dados.");
      return;
    }
    if (result.data.status === "inativa" && company?.status === "ativa") {
      setPending(result.data);
      return;
    }
    void persist(result.data);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{company ? "Empresa" : "Cadastre sua empresa"}</h1>
          <p>
            {company
              ? "Dados cadastrais da sua empresa."
              : "Configure seu ambiente de trabalho no Nexo MK."}
          </p>
        </div>
        <span className="status-tag active">
          <Building2 size={12} />
          {company ? "Cadastrada" : "Primeiro acesso"}
        </span>
      </div>
      <form onSubmit={submit} key={company?.id ?? "new"}>
        <section className="form-section">
          <h2>Informações da empresa</h2>
          <div className="form-grid">
            {fields.map((field) => (
              <div className="field" key={field.key}>
                <label htmlFor={field.key}>
                  {field.label}
                  {"required" in field && field.required ? " *" : ""}
                </label>
                <input
                  id={field.key}
                  name={field.key}
                  defaultValue={initial[field.key]}
                  required={"required" in field && field.required}
                  type={field.key === "email" ? "email" : "text"}
                  disabled={busy || (!!company && !can(data.permissions, "empresa", "editar"))}
                />
              </div>
            ))}
            <div className="field">
              <label htmlFor="status">Status</label>
              <select
                id="status"
                name="status"
                defaultValue={initial.status}
                disabled={busy || (!!company && !can(data.permissions, "empresa", "editar"))}
              >
                <option value="ativa">Ativa</option>
                <option value="inativa">Inativa</option>
              </select>
            </div>
          </div>
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
          {(!company || can(data.permissions, "empresa", "editar")) && (
            <div className="form-actions">
              <Button disabled={busy}>
                {busy ? <LoaderCircle className="animate-spin" /> : <Save />}
                {company ? "Salvar alterações" : "Cadastrar empresa"}
              </Button>
            </div>
          )}
        </section>
      </form>
      <AlertDialog
        open={!!pending}
        onOpenChange={(value) => {
          if (!value) setPending(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Inativar esta empresa?</AlertDialogTitle>
            <AlertDialogDescription>
              Os usuários perderão o acesso operacional desta empresa. A reativação precisará ser
              feita pela administração do ambiente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pending) void persist(pending);
              }}
            >
              Confirmar inativação
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
