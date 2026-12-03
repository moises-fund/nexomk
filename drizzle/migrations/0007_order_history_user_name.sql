CREATE FUNCTION public.order_history_fill() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF coalesce(NEW.usuario_nome, '') = '' THEN
  NEW.usuario_nome := coalesce(
   (SELECT nullif(btrim(pr.display_name), '') FROM public.profiles pr WHERE pr.id = NEW.user_id),
   nullif(auth.jwt() ->> 'email', ''),
   '');
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.order_history_fill() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.order_history_fill() TO service_role;
CREATE TRIGGER pedido_historico_fill BEFORE INSERT ON public.pedido_historico FOR EACH ROW EXECUTE FUNCTION public.order_history_fill();