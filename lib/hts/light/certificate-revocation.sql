-- QA only, after the guarded issuer (20261129072749). Keep the original
-- function owner, ACL and SECURITY INVOKER. This readiness check never writes.
-- Rollback: restore only check_and_issue_certificate from 20260216000100.
begin;
do $$
begin
  if position('pg_advisory_xact_lock' in pg_get_functiondef(
    'public.issue_certificate_if_eligible(uuid,integer)'::regprocedure
  )) = 0 then
    raise exception 'Guarded certificate issuer required';
  end if;
end;
$$;

create or replace function public.check_and_issue_certificate(p_user_id uuid, p_course_id integer)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  prior record;
  completion jsonb;
begin
  -- The guarded issuer owns the per-user/course advisory lock through INSERT.
  -- A single snapshot sees either an outstanding certificate or its revocation.
  select c.certificate_id, c.revoked_at, c.tenant_id into prior
  from public.certificates c
  where c.user_id = p_user_id and c.course_id = p_course_id
  order by c.revoked_at desc nulls first, c.issued_at desc
  limit 1;

  if found then
    if prior.revoked_at is null then
      return jsonb_build_object('success', false, 'reason', 'Certificate already issued',
        'certificateId', prior.certificate_id);
    end if;
    -- Only a different active administrator calling the guarded RPC explicitly
    -- can authorize a replacement. Never infer approval from a service key,
    -- an exam/lesson trigger, a stale role claim, or the student's own request.
    if pg_trigger_depth() <> 0 or auth.uid() is null or auth.uid() = p_user_id
       or not exists (
         select 1 from public.tenant_users tu
         join public.courses co on co.course_id = p_course_id and co.tenant_id = tu.tenant_id
         where tu.user_id = auth.uid() and tu.tenant_id = prior.tenant_id
           and tu.status = 'active' and tu.role = 'admin'
       ) then
      return jsonb_build_object('success', false, 'reason', 'Certificate revoked');
    end if;
  end if;

  completion := public.calculate_course_completion(p_user_id, p_course_id);
  if (completion->>'eligible')::boolean is distinct from true then
    return jsonb_build_object('success', false, 'reason', 'Not eligible for certificate',
      'completion', completion);
  end if;
  return jsonb_build_object('success', true, 'eligible', true, 'completion', completion,
    'message', 'Ready to issue certificate');
end;
$$;
commit;
