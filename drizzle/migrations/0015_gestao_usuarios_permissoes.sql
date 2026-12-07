-- 1. Columns on existing structures
alter table public.profiles add column username text;
alter table public.profiles add constraint profiles_username_format check (username is null or username ~ '^[a-z0-9][a-z0-9._-]{2,29}$');
create unique index profiles_username_key on public.profiles (username) where username is not null;
revoke update on public.profiles from authenticated;
grant update (display_name, avatar_url, preferences) on public.profiles to authenticated;

alter table public.user_roles add column observacoes text not null default '';
alter table public.user_roles add column trocar_senha boolean not null default false;
alter table public.perfis add column status text not null default 'ativo' check (status in ('ativo','inativo'));
alter table public.permissoes add column disponivel boolean not null default false;

update public.permissoes set disponivel = true where
  (acao = 'visualizar')
  or (modulo in ('clientes','fornecedores','produtos','categorias','unidades','formas-pagamento','contas-bancarias','conciliacao-bancaria') and acao in ('criar','editar','excluir'))
  or (modulo in ('pedidos-entrada','pedidos-saida') and acao in ('criar','editar','aprovar','cancelar'))
  or (modulo = 'estoque-atual' and acao in ('criar','editar'))
  or (modulo = 'movimentacoes' and acao in ('criar','editar','estornar'))
  or (modulo = 'transferencias' and acao in ('criar','aprovar','cancelar'))
  or (modulo = 'inventario' and acao in ('criar','editar','aprovar','cancelar'))
  or (modulo in ('contas-pagar','contas-receber') and acao in ('criar','editar','cancelar','baixar','estornar'))
  or (modulo = 'transferencias-financeiras' and acao in ('criar','estornar'))
  or (modulo = 'categorias-financeiras' and acao in ('criar','editar'))
  or (modulo in ('usuarios','perfis') and acao in ('criar','editar'))
  or (modulo in ('permissoes','empresa') and acao = 'editar');

-- 2. Individual permissions
create table public.usuario_permissoes (
  user_role_id uuid not null references public.user_roles(id) on delete cascade,
  permissao_id uuid not null references public.permissoes(id),
  efeito text not null check (efeito in ('conceder','negar')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_role_id, permissao_id)
);
create index usuario_permissoes_permissao_idx on public.usuario_permissoes (permissao_id);
grant select on public.usuario_permissoes to authenticated;
grant all on public.usuario_permissoes to service_role;
alter table public.usuario_permissoes enable row level security;
create policy usuario_permissoes_read on public.usuario_permissoes for select to authenticated
  using (user_role_id in (select id from public.user_roles));
comment on table public.usuario_permissoes is 'Permissões individuais por vínculo: conceder soma ao perfil, negar prevalece sobre o perfil.';

-- 3. Writes only through the protected functions below
drop policy perfis_insert on public.perfis;
drop policy perfis_update on public.perfis;
drop policy perfis_delete on public.perfis;
drop policy roles_insert on public.user_roles;
drop policy roles_update on public.user_roles;
drop policy roles_delete on public.user_roles;
drop policy pp_insert on public.perfil_permissoes;
drop policy pp_delete on public.perfil_permissoes;
revoke insert, update, delete on public.perfis from authenticated;
revoke insert, update, delete on public.user_roles from authenticated;
revoke insert, delete on public.perfil_permissoes from authenticated;

-- 4. Internal helpers
create function public.access_actor() returns uuid language sql stable set search_path = public as $$
  select coalesce(auth.uid(), nullif(current_setting('nexo.actor', true), '')::uuid)
$$;

create function public.role_permissions(_role uuid) returns setof uuid language sql stable security definer set search_path = public as $$
  select p.id
  from public.user_roles r
  join public.perfis pf on pf.id = r.perfil_id
  cross join public.permissoes p
  left join public.usuario_permissoes up on up.user_role_id = r.id and up.permissao_id = p.id
  where r.id = _role
    and coalesce(up.efeito, '') <> 'negar'
    and (up.efeito = 'conceder'
      or (pf.status = 'ativo' and exists (select 1 from public.perfil_permissoes pp where pp.perfil_id = r.perfil_id and pp.permissao_id = p.id)))
$$;

create function public.effective_permissions(_uid uuid, _empresa uuid) returns table(permissao_id uuid, modulo text, acao text)
language sql stable security definer set search_path = public as $$
  select p.id, p.modulo, p.acao
  from public.user_roles r
  join public.empresas e on e.id = r.empresa_id
  join public.permissoes p on p.id in (select public.role_permissions(r.id))
  where r.user_id = _uid and r.empresa_id = _empresa and r.status = 'ativo' and e.status = 'ativa'
$$;

create function public.access_has(_uid uuid, _empresa uuid, _modulo text, _acao text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.effective_permissions(_uid, _empresa) e where e.modulo = _modulo and e.acao = _acao)
$$;

create function public.access_is_admin(_uid uuid, _empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select count(*) = 3 from public.effective_permissions(_uid, _empresa) e
  where e.modulo in ('usuarios','perfis','permissoes') and e.acao = 'editar'
$$;

create function public.access_require(_empresa uuid, _modulo text, _acao text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if public.access_actor() is null or not public.access_has(public.access_actor(), _empresa, _modulo, _acao) then
    raise exception 'Você não tem permissão para esta ação.' using errcode = '42501';
  end if;
end $$;

create function public.access_guard(_empresa uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from public.empresas where id = _empresa and status = 'ativa')
    and not exists (select 1 from public.user_roles r where r.empresa_id = _empresa and r.status = 'ativo' and public.access_is_admin(r.user_id, _empresa)) then
    raise exception 'Esta alteração deixaria a empresa sem nenhum administrador ativo. Mantenha pelo menos um usuário ativo que possa gerenciar usuários, perfis e permissões.' using errcode = 'NX001';
  end if;
end $$;

create function public.access_require_valid(_ids uuid[]) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from unnest(_ids) x(id) where not exists (select 1 from public.permissoes p where p.id = x.id and p.disponivel)) then
    raise exception 'Uma das permissões informadas não existe.' using errcode = 'NX001';
  end if;
end $$;

create function public.access_require_hold(_empresa uuid, _ids uuid[]) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from unnest(_ids) x(id)
    where x.id not in (select e.permissao_id from public.effective_permissions(public.access_actor(), _empresa) e)) then
    raise exception 'Você só pode conceder ou alterar permissões que você mesmo possui.' using errcode = 'NX001';
  end if;
end $$;

create function public.access_require_manage(_empresa uuid, _role uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from public.role_permissions(_role) t(id)
    join public.permissoes p on p.id = t.id and p.disponivel
    where t.id not in (select e.permissao_id from public.effective_permissions(public.access_actor(), _empresa) e)) then
    raise exception 'Você não pode alterar um usuário que tem mais permissões que as suas.' using errcode = 'NX001';
  end if;
end $$;

create function public.access_profile_check(_empresa uuid, _perfil uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.perfis where id = _perfil and empresa_id = _empresa and status = 'ativo') then
    raise exception 'Escolha um perfil de acesso ativo desta empresa.' using errcode = 'NX001';
  end if;
  perform public.access_require_hold(_empresa, array(
    select pp.permissao_id from public.perfil_permissoes pp join public.permissoes p on p.id = pp.permissao_id and p.disponivel
    where pp.perfil_id = _perfil));
end $$;

create function public.access_person_check(_nome text, _username text) returns void
language plpgsql immutable set search_path = public as $$
begin
  if length(_nome) < 2 or length(_nome) > 120 then
    raise exception 'Informe o nome completo.' using errcode = 'NX001';
  end if;
  if _username !~ '^[a-z0-9][a-z0-9._-]{2,29}$' then
    raise exception 'O nome de usuário deve ter de 3 a 30 caracteres: letras minúsculas, números, ponto, hífen ou sublinhado.' using errcode = 'NX001';
  end if;
end $$;

revoke execute on function public.access_actor(), public.role_permissions(uuid), public.effective_permissions(uuid, uuid),
  public.access_has(uuid, uuid, text, text), public.access_is_admin(uuid, uuid), public.access_require(uuid, text, text),
  public.access_guard(uuid), public.access_require_valid(uuid[]), public.access_require_hold(uuid, uuid[]),
  public.access_require_manage(uuid, uuid), public.access_profile_check(uuid, uuid), public.access_person_check(text, text)
  from public, anon, authenticated;

-- 5. Existing permission readers now honour individual permissions and profile status
create or replace function public.allowed_companies(_modulo text, _acao text) returns setof uuid
language sql stable security definer set search_path = public as $$
  select r.empresa_id
  from public.user_roles r
  join public.empresas e on e.id = r.empresa_id
  join public.perfis pf on pf.id = r.perfil_id
  join public.permissoes p on p.modulo = _modulo and p.acao = _acao
  left join public.usuario_permissoes up on up.user_role_id = r.id and up.permissao_id = p.id
  where r.user_id = auth.uid() and r.status = 'ativo' and e.status = 'ativa'
    and coalesce(up.efeito, '') <> 'negar'
    and (up.efeito = 'conceder'
      or (pf.status = 'ativo' and exists (select 1 from public.perfil_permissoes pp where pp.perfil_id = r.perfil_id and pp.permissao_id = p.id)))
$$;

create or replace function public.my_permissions(_empresa uuid) returns table(modulo text, acao text)
language sql stable security definer set search_path = public as $$
  select e.modulo, e.acao from public.effective_permissions(auth.uid(), _empresa) e
$$;

create or replace function public.stock_companies() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct r.empresa_id from public.user_roles r
  join public.empresas e on e.id = r.empresa_id
  where r.user_id = auth.uid() and r.status = 'ativo' and e.status = 'ativa'
    and exists (select 1 from public.role_permissions(r.id) t(id) join public.permissoes p on p.id = t.id
      where p.acao = 'visualizar' and p.modulo in ('estoque-atual','movimentacoes','transferencias','inventario'))
$$;

create or replace function public.finance_companies() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct r.empresa_id from public.user_roles r
  join public.empresas e on e.id = r.empresa_id
  where r.user_id = auth.uid() and r.status = 'ativo' and e.status = 'ativa'
    and exists (select 1 from public.role_permissions(r.id) t(id) join public.permissoes p on p.id = t.id
      where p.acao = 'visualizar' and p.modulo in ('contas-pagar','contas-receber','baixa-documentos','contas-bancarias','fluxo-caixa','categorias-financeiras','transferencias-financeiras'))
$$;

-- 6. Audit: identify the responsible user also for server-side operations, cover individual permissions
create or replace function public.audit_change() returns trigger language plpgsql security definer set search_path = public as $$
declare oldrow jsonb; newrow jsonb; rowdata jsonb; company uuid;
begin
  if tg_op <> 'INSERT' then oldrow = to_jsonb(old); end if;
  if tg_op <> 'DELETE' then newrow = to_jsonb(new); end if;
  rowdata = coalesce(newrow, oldrow);
  if tg_table_name = 'empresas' then company = (rowdata->>'id')::uuid;
  elsif tg_table_name = 'perfil_permissoes' then select empresa_id into company from public.perfis where id = (rowdata->>'perfil_id')::uuid;
  elsif tg_table_name = 'usuario_permissoes' then select empresa_id into company from public.user_roles where id = (rowdata->>'user_role_id')::uuid;
  else company = (rowdata->>'empresa_id')::uuid; end if;
  if company is null then return coalesce(new, old); end if;
  insert into public.auditoria(empresa_id, user_id, acao, modulo, tabela, registro_id, valores_anteriores, valores_posteriores)
  values (company, public.access_actor(), lower(tg_op), 'administracao', tg_table_name,
    coalesce((rowdata->>'id')::uuid, (rowdata->>'perfil_id')::uuid, (rowdata->>'user_role_id')::uuid), oldrow, newrow);
  return coalesce(new, old);
end $$;
create trigger audit_usuario_permissoes after insert or update or delete on public.usuario_permissoes
  for each row execute function public.audit_change();
create trigger touch_usuario_permissoes before update on public.usuario_permissoes
  for each row execute function public.touch_updated_at();

-- 7. Read functions
create function public.access_catalog(_empresa uuid) returns table(id uuid, modulo text, acao text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.access_has(auth.uid(), _empresa, 'usuarios', 'visualizar')
    or public.access_has(auth.uid(), _empresa, 'perfis', 'visualizar')
    or public.access_has(auth.uid(), _empresa, 'permissoes', 'visualizar')) then
    raise exception 'Você não tem permissão para esta ação.' using errcode = '42501';
  end if;
  return query select p.id, p.modulo, p.acao from public.permissoes p where p.disponivel order by p.modulo, p.acao;
end $$;

create function public.access_profiles(_empresa uuid)
returns table(id uuid, nome text, descricao text, status text, usuarios integer, permissoes uuid[], created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.access_has(auth.uid(), _empresa, 'usuarios', 'visualizar')
    or public.access_has(auth.uid(), _empresa, 'perfis', 'visualizar')
    or public.access_has(auth.uid(), _empresa, 'permissoes', 'visualizar')) then
    raise exception 'Você não tem permissão para esta ação.' using errcode = '42501';
  end if;
  return query
  select pf.id, pf.nome, pf.descricao, pf.status,
    (select count(*)::integer from public.user_roles r where r.perfil_id = pf.id),
    array(select pp.permissao_id from public.perfil_permissoes pp join public.permissoes p on p.id = pp.permissao_id and p.disponivel where pp.perfil_id = pf.id),
    pf.created_at
  from public.perfis pf where pf.empresa_id = _empresa order by pf.created_at, pf.nome;
end $$;

create function public.access_users(_empresa uuid)
returns table(role_id uuid, user_id uuid, nome text, username text, email text, perfil_id uuid, perfil_nome text, status text,
  observacoes text, trocar_senha boolean, individuais integer, administrador boolean, proprio boolean, ultimo_acesso timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.access_require(_empresa, 'usuarios', 'visualizar');
  return query
  select r.id, r.user_id, coalesce(pr.display_name, ''), coalesce(pr.username, ''), coalesce(u.email, '')::text, r.perfil_id, pf.nome, r.status,
    r.observacoes, r.trocar_senha,
    (select count(*)::integer from public.usuario_permissoes up where up.user_role_id = r.id),
    public.access_is_admin(r.user_id, _empresa), r.user_id = auth.uid(), u.last_sign_in_at, r.created_at
  from public.user_roles r
  join public.perfis pf on pf.id = r.perfil_id
  left join public.profiles pr on pr.id = r.user_id
  left join auth.users u on u.id = r.user_id
  where r.empresa_id = _empresa
  order by coalesce(nullif(pr.display_name, ''), u.email), r.created_at
  limit 500;
end $$;

create function public.access_user_detail(_empresa uuid, _role uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_user uuid; v_res jsonb;
begin
  perform public.access_require(_empresa, 'usuarios', 'visualizar');
  select r.user_id into v_user from public.user_roles r where r.id = _role and r.empresa_id = _empresa;
  if v_user is null then
    raise exception 'Usuário não encontrado nesta empresa.' using errcode = 'NX001';
  end if;
  select jsonb_build_object(
    'usuario', (select to_jsonb(t) from public.access_users(_empresa) t where t.role_id = _role),
    'individuais', coalesce((select jsonb_agg(jsonb_build_object('permissao_id', up.permissao_id, 'efeito', up.efeito))
      from public.usuario_permissoes up join public.permissoes p on p.id = up.permissao_id and p.disponivel where up.user_role_id = _role), '[]'::jsonb),
    'atividades', case when public.access_has(auth.uid(), _empresa, 'auditoria', 'visualizar') then
      coalesce((select jsonb_agg(to_jsonb(x)) from (
        select a.id, a.created_at, a.acao, a.modulo, a.tabela, a.user_id = v_user as autor,
          coalesce(nullif(pr.display_name, ''), 'Sistema') as responsavel
        from public.auditoria a left join public.profiles pr on pr.id = a.user_id
        where a.empresa_id = _empresa and (a.user_id = v_user or a.registro_id in (_role, v_user))
        order by a.created_at desc limit 30) x), '[]'::jsonb)
      else null end
  ) into v_res;
  return v_res;
end $$;

create function public.access_audit(_empresa uuid, _usuario uuid, _de date, _ate date, _modulo text, _limit integer, _offset integer) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_res jsonb;
begin
  perform public.access_require(_empresa, 'auditoria', 'visualizar');
  with base as (
    select a.* from public.auditoria a
    where a.empresa_id = _empresa
      and (_usuario is null or a.user_id = _usuario)
      and (_modulo is null or _modulo = '' or a.modulo = _modulo)
      and (_de is null or a.created_at >= (_de::timestamp at time zone 'America/Sao_Paulo'))
      and (_ate is null or a.created_at < ((_ate + 1)::timestamp at time zone 'America/Sao_Paulo'))
  )
  select jsonb_build_object(
    'total', (select count(*) from base),
    'rows', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select b.id, b.created_at, b.acao, b.modulo, b.tabela, b.registro_id, b.user_id,
        coalesce(nullif(pr.display_name, ''), case when b.user_id is null then 'Sistema' else 'Usuário' end) as responsavel,
        b.valores_anteriores as antes, b.valores_posteriores as depois
      from base b left join public.profiles pr on pr.id = b.user_id
      order by b.created_at desc limit least(greatest(_limit, 1), 100) offset greatest(_offset, 0)) x), '[]'::jsonb),
    'usuarios', coalesce((select jsonb_agg(jsonb_build_object('id', r.user_id, 'nome', coalesce(nullif(pr.display_name, ''), 'Usuário')) order by pr.display_name)
      from public.user_roles r left join public.profiles pr on pr.id = r.user_id where r.empresa_id = _empresa), '[]'::jsonb),
    'modulos', coalesce((select jsonb_agg(distinct a.modulo) from public.auditoria a where a.empresa_id = _empresa), '[]'::jsonb)
  ) into v_res;
  return v_res;
end $$;

-- 8. Write functions
create function public.save_access_profile(_empresa uuid, _id uuid, _dados jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_novo boolean := _id is null; v_id uuid := _id; v_old public.perfis;
  v_nome text := btrim(coalesce(_dados->>'nome', '')); v_desc text := btrim(coalesce(_dados->>'descricao', ''));
  v_status text := coalesce(_dados->>'status', 'ativo');
  v_ids uuid[]; v_cur uuid[]; v_changed uuid[];
begin
  perform public.access_require(_empresa, 'perfis', case when v_novo then 'criar' else 'editar' end);
  if length(v_nome) < 2 or length(v_nome) > 60 then
    raise exception 'Informe o nome do perfil (2 a 60 caracteres).' using errcode = 'NX001';
  end if;
  if v_status not in ('ativo','inativo') or length(v_desc) > 300 then
    raise exception 'Dados do perfil inválidos.' using errcode = 'NX001';
  end if;
  begin
    if v_novo then
      insert into public.perfis(empresa_id, nome, descricao, status) values (_empresa, v_nome, v_desc, v_status) returning id into v_id;
    else
      select * into v_old from public.perfis where id = _id and empresa_id = _empresa for update;
      if not found then raise exception 'Perfil não encontrado nesta empresa.' using errcode = 'NX001'; end if;
      if v_status = 'inativo' and v_old.status = 'ativo'
        and exists (select 1 from public.user_roles r where r.perfil_id = _id and r.status = 'ativo') then
        raise exception 'Este perfil está atribuído a usuários ativos. Troque o perfil desses usuários antes de desativá-lo.' using errcode = 'NX001';
      end if;
      update public.perfis set nome = v_nome, descricao = v_desc, status = v_status
      where id = _id and (nome, descricao, status) is distinct from (v_nome, v_desc, v_status);
    end if;
  exception when unique_violation then
    raise exception 'Já existe um perfil com este nome.' using errcode = 'NX001';
  end;
  if _dados ? 'permissoes' then
    v_ids := array(select distinct value::uuid from jsonb_array_elements_text(_dados->'permissoes'));
    perform public.access_require_valid(v_ids);
    v_cur := array(select pp.permissao_id from public.perfil_permissoes pp
      join public.permissoes p on p.id = pp.permissao_id and p.disponivel where pp.perfil_id = v_id);
    v_changed := array(select x from unnest(v_ids) x where x <> all(v_cur) union all select x from unnest(v_cur) x where x <> all(v_ids));
    if cardinality(v_changed) > 0 then
      perform public.access_require(_empresa, 'permissoes', 'editar');
      perform public.access_require_hold(_empresa, v_changed);
      delete from public.perfil_permissoes where perfil_id = v_id and permissao_id = any(v_cur) and permissao_id <> all(v_ids);
      insert into public.perfil_permissoes(perfil_id, permissao_id)
        select v_id, x from unnest(v_ids) x where x <> all(v_cur) on conflict do nothing;
    end if;
  end if;
  perform public.access_guard(_empresa);
  return v_id;
end $$;

create function public.save_access_user(_empresa uuid, _role uuid, _dados jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := public.access_actor(); v_role public.user_roles; v_old public.profiles;
  v_nome text := btrim(coalesce(_dados->>'nome', '')); v_username text := lower(btrim(coalesce(_dados->>'username', '')));
  v_perfil uuid := (_dados->>'perfil_id')::uuid; v_status text := coalesce(_dados->>'status', 'ativo');
  v_obs text := btrim(coalesce(_dados->>'observacoes', ''));
begin
  perform public.access_require(_empresa, 'usuarios', 'editar');
  select * into v_role from public.user_roles where id = _role and empresa_id = _empresa for update;
  if not found then raise exception 'Usuário não encontrado nesta empresa.' using errcode = 'NX001'; end if;
  perform public.access_person_check(v_nome, v_username);
  if v_status not in ('ativo','inativo') or length(v_obs) > 500 or v_perfil is null then
    raise exception 'Dados do usuário inválidos.' using errcode = 'NX001';
  end if;
  if v_role.user_id = v_actor then
    if v_status <> v_role.status or v_perfil <> v_role.perfil_id then
      raise exception 'Você não pode alterar o próprio perfil de acesso nem desativar a própria conta.' using errcode = 'NX001';
    end if;
  else
    perform public.access_require_manage(_empresa, _role);
  end if;
  if v_perfil <> v_role.perfil_id then
    perform public.access_profile_check(_empresa, v_perfil);
  end if;
  select * into v_old from public.profiles where id = v_role.user_id;
  if v_old.display_name is distinct from v_nome or v_old.username is distinct from v_username then
    begin
      update public.profiles set display_name = v_nome, username = v_username where id = v_role.user_id;
    exception when unique_violation then
      raise exception 'Este nome de usuário já está em uso.' using errcode = 'NX001';
    end;
    insert into public.auditoria(empresa_id, user_id, acao, modulo, tabela, registro_id, valores_anteriores, valores_posteriores)
    values (_empresa, v_actor, 'update', 'administracao', 'profiles', v_role.user_id,
      jsonb_build_object('display_name', v_old.display_name, 'username', v_old.username),
      jsonb_build_object('display_name', v_nome, 'username', v_username));
  end if;
  update public.user_roles set perfil_id = v_perfil, status = v_status, observacoes = v_obs
  where id = _role and (perfil_id, status, observacoes) is distinct from (v_perfil, v_status, v_obs);
  perform public.access_guard(_empresa);
  return v_role.user_id;
end $$;

create function public.save_user_permissions(_empresa uuid, _role uuid, _itens jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare v_role public.user_roles; v_changed uuid[]; v_total integer;
begin
  perform public.access_require(_empresa, 'permissoes', 'editar');
  select * into v_role from public.user_roles where id = _role and empresa_id = _empresa for update;
  if not found then raise exception 'Usuário não encontrado nesta empresa.' using errcode = 'NX001'; end if;
  if v_role.user_id = public.access_actor() then
    raise exception 'Você não pode alterar as próprias permissões.' using errcode = 'NX001';
  end if;
  perform public.access_require_manage(_empresa, _role);
  if jsonb_typeof(_itens) <> 'array' or exists (select 1 from jsonb_to_recordset(_itens) i(permissao_id uuid, efeito text)
    where i.permissao_id is null or i.efeito is null or i.efeito not in ('conceder','negar')) then
    raise exception 'Permissões individuais inválidas.' using errcode = 'NX001';
  end if;
  if (select count(*) <> count(distinct i.permissao_id) from jsonb_to_recordset(_itens) i(permissao_id uuid, efeito text)) then
    raise exception 'Permissões individuais repetidas.' using errcode = 'NX001';
  end if;
  perform public.access_require_valid(array(select i.permissao_id from jsonb_to_recordset(_itens) i(permissao_id uuid, efeito text)));
  v_changed := array(
    select coalesce(i.permissao_id, up.permissao_id)
    from jsonb_to_recordset(_itens) i(permissao_id uuid, efeito text)
    full join (select u.permissao_id, u.efeito from public.usuario_permissoes u
      join public.permissoes p on p.id = u.permissao_id and p.disponivel where u.user_role_id = _role) up
      on up.permissao_id = i.permissao_id
    where i.efeito is distinct from up.efeito);
  perform public.access_require_hold(_empresa, v_changed);
  delete from public.usuario_permissoes where user_role_id = _role and permissao_id = any(v_changed);
  insert into public.usuario_permissoes(user_role_id, permissao_id, efeito)
    select _role, i.permissao_id, i.efeito from jsonb_to_recordset(_itens) i(permissao_id uuid, efeito text)
    where i.permissao_id = any(v_changed);
  perform public.access_guard(_empresa);
  select count(*)::integer into v_total from public.usuario_permissoes where user_role_id = _role;
  return v_total;
end $$;

create function public.access_check_new_user(_empresa uuid, _nome text, _username text, _email text, _perfil uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.access_require(_empresa, 'usuarios', 'criar');
  perform public.access_person_check(btrim(coalesce(_nome, '')), lower(btrim(coalesce(_username, ''))));
  if exists (select 1 from public.profiles where username = lower(btrim(_username))) then
    raise exception 'Este nome de usuário já está em uso.' using errcode = 'NX001';
  end if;
  if exists (select 1 from auth.users u where lower(u.email) = lower(btrim(_email))) then
    raise exception 'Este e-mail já está cadastrado.' using errcode = 'NX001';
  end if;
  perform public.access_profile_check(_empresa, _perfil);
end $$;

create function public.access_attach_user(_actor uuid, _empresa uuid, _user uuid, _dados jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_nome text := btrim(coalesce(_dados->>'nome', '')); v_username text := lower(btrim(coalesce(_dados->>'username', '')));
  v_perfil uuid := (_dados->>'perfil_id')::uuid; v_status text := coalesce(_dados->>'status', 'ativo');
  v_obs text := btrim(coalesce(_dados->>'observacoes', ''));
begin
  if auth.uid() is not null or _actor is null then
    raise exception 'Você não tem permissão para esta ação.' using errcode = '42501';
  end if;
  perform set_config('nexo.actor', _actor::text, true);
  perform public.access_require(_empresa, 'usuarios', 'criar');
  perform public.access_person_check(v_nome, v_username);
  if v_status not in ('ativo','inativo') or length(v_obs) > 500 then
    raise exception 'Dados do usuário inválidos.' using errcode = 'NX001';
  end if;
  perform public.access_profile_check(_empresa, v_perfil);
  if exists (select 1 from public.user_roles where user_id = _user) then
    raise exception 'Este usuário já está vinculado a uma empresa.' using errcode = 'NX001';
  end if;
  begin
    insert into public.profiles(id, display_name, username) values (_user, v_nome, v_username)
    on conflict (id) do update set display_name = excluded.display_name, username = excluded.username;
  exception when unique_violation then
    raise exception 'Este nome de usuário já está em uso.' using errcode = 'NX001';
  end;
  insert into public.user_roles(user_id, empresa_id, perfil_id, status, observacoes, trocar_senha)
  values (_user, _empresa, v_perfil, v_status, v_obs, coalesce((_dados->>'trocar_senha')::boolean, true)) returning id into v_id;
  return v_id;
end $$;

create function public.access_target(_empresa uuid, _role uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v_user uuid;
begin
  perform public.access_require(_empresa, 'usuarios', 'editar');
  select user_id into v_user from public.user_roles where id = _role and empresa_id = _empresa;
  if v_user is null then raise exception 'Usuário não encontrado nesta empresa.' using errcode = 'NX001'; end if;
  if v_user = auth.uid() then
    raise exception 'Use a tela Minha conta para alterar os seus próprios dados de acesso.' using errcode = 'NX001';
  end if;
  perform public.access_require_manage(_empresa, _role);
  return v_user;
end $$;

create function public.access_admin_event(_empresa uuid, _role uuid, _evento text, _detalhes jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.access_target(_empresa, _role);
  if _evento not in ('redefinir_senha','alterar_email','bloquear_login','liberar_login') then
    raise exception 'Evento inválido.' using errcode = 'NX001';
  end if;
  if _evento = 'redefinir_senha' then
    update public.user_roles set trocar_senha = coalesce((_detalhes->>'trocar_senha')::boolean, true)
    where id = _role and trocar_senha is distinct from coalesce((_detalhes->>'trocar_senha')::boolean, true);
  end if;
  insert into public.auditoria(empresa_id, user_id, acao, modulo, tabela, registro_id, valores_anteriores, valores_posteriores)
  values (_empresa, auth.uid(), _evento, 'administracao', 'usuarios', _role, null, coalesce(_detalhes, '{}'::jsonb) - 'password' - 'senha');
end $$;

create function public.password_changed() returns void
language sql security definer set search_path = public as $$
  update public.user_roles set trocar_senha = false where user_id = auth.uid() and trocar_senha
$$;

revoke execute on function public.access_catalog(uuid), public.access_profiles(uuid), public.access_users(uuid),
  public.access_user_detail(uuid, uuid), public.access_audit(uuid, uuid, date, date, text, integer, integer),
  public.save_access_profile(uuid, uuid, jsonb), public.save_access_user(uuid, uuid, jsonb),
  public.save_user_permissions(uuid, uuid, jsonb), public.access_check_new_user(uuid, text, text, text, uuid),
  public.access_attach_user(uuid, uuid, uuid, jsonb), public.access_target(uuid, uuid),
  public.access_admin_event(uuid, uuid, text, jsonb), public.password_changed()
  from public, anon;
revoke execute on function public.access_attach_user(uuid, uuid, uuid, jsonb) from authenticated;
grant execute on function public.access_catalog(uuid), public.access_profiles(uuid), public.access_users(uuid),
  public.access_user_detail(uuid, uuid), public.access_audit(uuid, uuid, date, date, text, integer, integer),
  public.save_access_profile(uuid, uuid, jsonb), public.save_access_user(uuid, uuid, jsonb),
  public.save_user_permissions(uuid, uuid, jsonb), public.access_check_new_user(uuid, text, text, text, uuid),
  public.access_target(uuid, uuid), public.access_admin_event(uuid, uuid, text, jsonb), public.password_changed()
  to authenticated, service_role;
grant execute on function public.access_attach_user(uuid, uuid, uuid, jsonb) to service_role;
grant execute on function public.access_actor(), public.role_permissions(uuid), public.effective_permissions(uuid, uuid),
  public.access_has(uuid, uuid, text, text), public.access_require(uuid, text, text) to service_role;