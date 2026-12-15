-- Isolated candidate only. Requires identity.sql and the HTS assignment policies.
-- One read, using the authenticated user's privileges throughout. No writes.
begin;
create or replace function public.hts_course_snapshot(p_tenant uuid, p_role text, p_course integer default null)
returns table (viewer jsonb, payload jsonb)
language plpgsql stable security invoker set search_path = '' as $$
declare
  actor record;
begin
  if p_role not in ('teacher','student') or p_course < 1 then return; end if;
  select * into strict actor from public.hts_current_session() s
    where s.institution=p_tenant and s.role=p_role;
  viewer := to_jsonb(actor);
  if actor.needs_full_panel or not actor.verified then
    payload := null;
    return next;
    return;
  end if;

  with mine as materialized (
    select c.course_id, c.title, c.description, c.thumbnail_url, c.status, c.created_at, c.author_id,
      e.enrollment_date
    from public.courses c
    left join public.enrollments e on p_role='student' and e.user_id=actor.id and e.course_id=c.course_id
      and e.tenant_id=p_tenant and e.status='active'
    where c.tenant_id=p_tenant and c.deleted_at is null and (p_course is null or c.course_id=p_course)
      and (
        (p_role='teacher' and (c.author_id=actor.id or exists (
          select 1 from public.course_teacher_assignments a where a.course_id=c.course_id
            and a.tenant_id=p_tenant and a.teacher_id=actor.id and a.status='active'
        )))
        or (p_role='student' and c.status='published' and e.enrollment_id is not null
          and public.has_course_access(actor.id,c.course_id))
      )
  ), curriculum as materialized (
    select l.course_id,l.id,l.title,l.sequence,l.status,l.created_at,
      case when p_course is not null then l.description end description,
      p_role='student' and exists (
        select 1 from public.lesson_completions d where d.lesson_id=l.id and d.user_id=actor.id
      ) completed
    from mine m join public.lessons l on l.course_id=m.course_id and l.tenant_id=p_tenant
    where p_role='teacher' or (l.status='published' and (l.publish_at is null or l.publish_at<=now()))
  ), totals as (
    select l.course_id,count(*) lessons,count(*) filter(where l.completed) done,
      (array_agg(l.title order by l.sequence,l.id) filter(where p_role='student' and not l.completed))[1] next_title
    from curriculum l group by l.course_id
  ), exams as (
    -- No questions, keys or raw attempts in the projection. Respect the school's pass threshold.
    select x.course_id, count(*) total, count(*) filter(where p_role='student' and exists (
      select 1 from public.exam_submissions s
      left join public.exam_scores g on g.submission_id=s.submission_id
        and g.student_id=actor.id and g.exam_id=x.exam_id
      where s.student_id=actor.id and s.tenant_id=p_tenant and s.exam_id=x.exam_id
        and coalesce(g.score,s.score)>=coalesce((
          select t.min_exam_pass_score from public.certificate_templates t
          where t.tenant_id=p_tenant and t.course_id=x.course_id and t.is_active limit 1
        ),70)
    )) passed
    from mine m join public.exams x on m.course_id=x.course_id and x.tenant_id=p_tenant
    where p_role='teacher' or x.status='published'
    group by x.course_id
  ), summaries as (
    select m.course_id id,m.title,m.description,m.thumbnail_url,m.status,m.created_at,m.enrollment_date,
      coalesce(x.total,0) exams,coalesce(x.passed,0) passed,
      coalesce(l.lessons,0) lessons,coalesce(l.done,0) done,l.next_title,
      case when p_role='student' then exists (
        select 1 from public.entitlements a where a.tenant_id=p_tenant and a.user_id=actor.id
          and a.course_id=m.course_id and a.status='active' and (a.expires_at is null or a.expires_at>now())
          and a.source_type in ('product','free','admin_grant')
      ) end perpetual,
      case when p_role='teacher' then (
        select count(*) from public.enrollments e where e.tenant_id=p_tenant and e.course_id=m.course_id
          and e.status='active' and exists (
            select 1 from public.entitlements a where a.tenant_id=p_tenant and a.course_id=m.course_id
              and a.user_id=e.user_id and a.status='active' and (a.expires_at is null or a.expires_at>now())
          )
      ) end enrolled,
      case when p_course is not null then (
        select p.full_name from public.profiles p where p.id=m.author_id
      ) end instructor,
      case when p_course is not null then (
        select count(*) from public.exercises e where e.tenant_id=p_tenant and e.course_id=m.course_id
          and (p_role='teacher' or e.status='published') and not exists (
            select 1 from public.lesson_checkpoints cp
            where cp.tenant_id=p_tenant and cp.exercise_id=e.id and cp.is_enabled
          )
      ) end exercises
    from mine m left join exams x using(course_id) left join totals l using(course_id)
  )
  select jsonb_build_object(
    'courses', coalesce((select jsonb_agg(to_jsonb(s) order by s.enrollment_date desc nulls last,
      s.created_at desc,s.id) from summaries s),'[]'::jsonb),
    'items', case when p_course is not null then coalesce((
      select jsonb_agg(to_jsonb(l) || jsonb_build_object('resources',(
        select count(*) from public.lesson_resources r where r.tenant_id=p_tenant and r.lesson_id=l.id
      )) order by l.sequence,l.id) from curriculum l
    ),'[]'::jsonb) end,
    'certificates', case when p_role='student' and p_course is null then (
      select count(*) from public.certificates c where c.tenant_id=p_tenant and c.user_id=actor.id
        and c.revoked_at is null
    ) end
  ) into payload;
  return next;
exception when no_data_found then
  return;
end;
$$;
revoke all on function public.hts_course_snapshot(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.hts_course_snapshot(uuid,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
