-- Apply only to an isolated integration database after review. No general access to auth tables.
begin;
create or replace function public.hts_current_session()
returns table (id uuid, institution uuid, role text, email text, name text,
  verified boolean, needs_full_panel boolean, unread bigint)
language sql stable security definer set search_path = '' as $$
  select u.id, t.id, m.role::text, u.email::text,
    left(coalesce(u.raw_user_meta_data->>'full_name',''),120),
    u.email_confirmed_at is not null,
    m.role::text='admin' and (t.access_cutoff_at is not null or exists (
      select 1 from public.tenant_fee_standing fs where fs.tenant_id=t.id and fs.state::text <> 'ok'
    )),
    (select count(*) from public.user_notifications r
      join public.notifications n on n.id=r.notification_id and n.tenant_id=t.id
      where r.user_id=u.id and r.in_app_read is not true and r.dismissed is not true)
  from auth.users u
  join auth.sessions s on s.user_id=u.id and s.id=(auth.jwt()->>'session_id')::uuid
  join public.tenant_users m on m.user_id=u.id and m.status='active'
  join public.tenants t on t.id=m.tenant_id and t.status='active'
  where u.id=auth.uid() and m.tenant_id=public.get_tenant_id()
    and (s.not_after is null or s.not_after>now())
    and u.deleted_at is null and not coalesce(u.is_anonymous,false)
    and (u.banned_until is null or u.banned_until<=now())
    and (auth.jwt()->>'exp')::bigint > extract(epoch from now())
$$;
revoke all on function public.hts_current_session() from public, anon, authenticated;
grant execute on function public.hts_current_session() to authenticated;
notify pgrst,'reload schema';
commit;
