REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.auditoria FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.usuario_permissoes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.auditoria, public.usuario_permissoes FROM anon;