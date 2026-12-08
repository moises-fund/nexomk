CREATE FUNCTION public.access_lock(_empresa uuid) RETURNS void LANGUAGE sql VOLATILE SET search_path=public AS $$ SELECT pg_advisory_xact_lock(hashtextextended('access:' || _empresa::text, 0)) $$;
REVOKE EXECUTE ON FUNCTION public.access_lock(uuid) FROM PUBLIC, anon, authenticated;
ALTER TABLE public.permissoes DROP CONSTRAINT permissoes_acao_check;
ALTER TABLE public.permissoes ADD CONSTRAINT permissoes_acao_check CHECK(acao IN ('visualizar','criar','editar','excluir','aprovar','cancelar','baixar','estornar','confirmar','processar','concluir','entrada','saida','ajustar'));
INSERT INTO public.permissoes(modulo,acao,disponivel) VALUES
('pedidos-entrada','confirmar',true),('pedidos-entrada','processar',true),('pedidos-entrada','concluir',true),
('pedidos-saida','confirmar',true),('pedidos-saida','processar',true),('pedidos-saida','concluir',true),
('movimentacoes','entrada',true),('movimentacoes','saida',true),('movimentacoes','ajustar',true) ON CONFLICT(modulo,acao) DO NOTHING;
INSERT INTO public.perfil_permissoes(perfil_id,permissao_id)
SELECT pp.perfil_id, n.id FROM public.perfil_permissoes pp JOIN public.permissoes p ON p.id=pp.permissao_id
JOIN public.permissoes n ON n.modulo=p.modulo AND ((p.modulo IN ('pedidos-entrada','pedidos-saida') AND p.acao='aprovar' AND n.acao IN ('confirmar','processar','concluir')) OR (p.modulo='movimentacoes' AND ((p.acao='criar' AND n.acao IN ('entrada','saida')) OR (p.acao='editar' AND n.acao='ajustar')))) ON CONFLICT DO NOTHING;
INSERT INTO public.usuario_permissoes(user_role_id,permissao_id,efeito)
SELECT up.user_role_id,n.id,up.efeito FROM public.usuario_permissoes up JOIN public.permissoes p ON p.id=up.permissao_id
JOIN public.permissoes n ON n.modulo=p.modulo AND ((p.modulo IN ('pedidos-entrada','pedidos-saida') AND p.acao='aprovar' AND n.acao IN ('confirmar','processar','concluir')) OR (p.modulo='movimentacoes' AND ((p.acao='criar' AND n.acao IN ('entrada','saida')) OR (p.acao='editar' AND n.acao='ajustar')))) ON CONFLICT DO NOTHING;
UPDATE public.permissoes SET disponivel=false WHERE modulo LIKE 'relatorios-%' OR modulo='configuracoes' OR (modulo IN ('pedidos-entrada','pedidos-saida') AND acao='aprovar') OR (modulo='movimentacoes' AND acao='editar');
CREATE OR REPLACE FUNCTION public.access_is_admin(_uid uuid, _empresa uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT count(*)=8 FROM public.effective_permissions(_uid,_empresa) e WHERE (e.modulo IN ('usuarios','perfis','permissoes') AND e.acao IN ('visualizar','editar')) OR (e.modulo IN ('usuarios','perfis') AND e.acao='criar')
$$;
CREATE FUNCTION public.access_password_updated() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password AND coalesce(NEW.encrypted_password,'')<>'' THEN
    PERFORM set_config('nexo.actor',NEW.id::text,true);
    UPDATE public.user_roles SET trocar_senha=false WHERE user_id=NEW.id AND trocar_senha;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.access_password_updated() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER nexo_password_updated AFTER UPDATE OF encrypted_password ON auth.users FOR EACH ROW EXECUTE FUNCTION public.access_password_updated();
CREATE OR REPLACE FUNCTION public.password_changed() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF auth.uid() IS NULL OR EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND trocar_senha) THEN RAISE EXCEPTION 'Altere a senha antes de continuar.' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION public.access_identity_ready(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=_uid AND (u.banned_until IS NULL OR u.banned_until<=now()))
 AND (auth.uid() IS DISTINCT FROM _uid OR nullif(auth.jwt()->>'session_id','') IS NULL OR EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=(auth.jwt()->>'session_id')::uuid AND s.user_id=_uid))
$$;
REVOKE EXECUTE ON FUNCTION public.access_identity_ready(uuid) FROM PUBLIC,anon,authenticated;
DO $$ DECLARE f record; d text;
BEGIN
FOR f IN SELECT oid,proname FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('effective_permissions','allowed_companies','stock_companies','finance_companies') LOOP
 d:=pg_get_functiondef(f.oid);
 IF f.proname='effective_permissions' THEN d:=replace(d, 'r.user_id = _uid', 'r.user_id = _uid and not r.trocar_senha and public.access_identity_ready(_uid)');
 ELSE d:=replace(d, 'r.user_id = auth.uid()', 'r.user_id = auth.uid() and not r.trocar_senha and public.access_identity_ready(auth.uid())'); END IF;
 EXECUTE d;
END LOOP;
END $$;
DO $$ DECLARE f record; d text;
BEGIN
FOR f IN SELECT oid FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('save_access_profile','save_access_user','save_user_permissions','access_attach_user','access_admin_event') LOOP
 d:=pg_get_functiondef(f.oid);
 d:=regexp_replace(d,E'begin\n',E'begin\n  perform public.access_lock(_empresa);\n','i');
 EXECUTE d;
END LOOP;
END $$;
DO $$ DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.save_access_profile(uuid,uuid,jsonb)'::regprocedure);
 d:=replace(d, '  perform public.access_guard(_empresa);', E'  if exists(select 1 from public.user_roles r where r.user_id=public.access_actor() and r.empresa_id=_empresa and r.perfil_id=v_id) and not public.access_is_admin(public.access_actor(),_empresa) then\n    raise exception ''Você não pode remover o próprio acesso administrativo pelo perfil.'' using errcode=''NX001'';\n  end if;\n  perform public.access_guard(_empresa);');
 EXECUTE d;
 d:=pg_get_functiondef('public.change_order_status(uuid,uuid,text,text)'::regprocedure);
 d:=replace(d, 'CASE WHEN _status = ''cancelado'' THEN ''cancelar'' ELSE ''aprovar'' END', 'CASE _status WHEN ''cancelado'' THEN ''cancelar'' WHEN ''confirmado'' THEN ''confirmar'' WHEN ''em_processamento'' THEN ''processar'' ELSE ''concluir'' END');
 EXECUTE d;
 d:=pg_get_functiondef('public.stock_manual(uuid,jsonb)'::regprocedure);
 d:=replace(d, 'CASE WHEN v_tipo = ''ajuste'' THEN ''editar'' ELSE ''criar'' END', 'CASE WHEN v_tipo = ''ajuste'' THEN ''ajustar'' ELSE v_tipo END');
 EXECUTE d;
END $$;