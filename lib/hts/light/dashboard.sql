-- Read projections for an isolated installation. Requires identity.sql.
-- Keep queries under the caller's RLS policies. Never take a user ID from the client.
begin;
create or replace function public.hts_dashboard_snapshot(p_tenant uuid, p_role text)
returns table (viewer jsonb, payload jsonb)
language plpgsql stable security invoker set search_path = '' as $$
declare
  actor record;
  prefs jsonb;
begin
  select * into strict actor from public.hts_current_session() s
    where s.institution=p_tenant and s.role=p_role;
  viewer := to_jsonb(actor);
  if actor.needs_full_panel or not actor.verified then
    payload := null;
    return next;
    return;
  end if;

  if p_role = 'admin' then
    select jsonb_build_object(
      'students',m.students,'teachers',m.teachers,
      'published',c.published,'drafts',c.drafts,
      'payments',(select count(*) from public.payment_requests p where p.tenant_id=p_tenant
        and p.status in ('pending','contacted','payment_received'))
    ) into payload
    from (select count(*) filter(where role='student') as students,
                 count(*) filter(where role='teacher') as teachers
          from public.tenant_users where tenant_id=p_tenant and status='active') m
    cross join (select count(*) filter(where status='published') as published,
                       count(*) filter(where status='draft') as drafts
                from public.courses where tenant_id=p_tenant and deleted_at is null) c;
    return next;
    return;
  end if;

  select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into prefs
  from public.user_ui_state where user_id=actor.id
    and key in ('tours_enabled','tour:'||p_role||'-dashboard','checklist:'||p_role);

  if p_role = 'teacher' then
    with owned as materialized (
      select c.course_id,c.title,c.status,c.created_at from public.courses c
      where c.tenant_id=p_tenant and (c.author_id=actor.id or exists (
        select 1 from public.course_teacher_assignments a
        where a.course_id=c.course_id and a.tenant_id=p_tenant and a.teacher_id=actor.id and a.status='active'
      ))
    ), learners as materialized (
      select e.course_id,e.user_id,e.enrollment_date
      from public.enrollments e join owned c using(course_id) where e.tenant_id=p_tenant
    ), recent as (
      select * from learners order by enrollment_date desc,user_id limit 5
    )
    select jsonb_build_object(
      'prefs',prefs,
      'name',coalesce((select full_name from public.profiles where id=actor.id),''),
      'courses',coalesce((select jsonb_agg(jsonb_build_object(
        'id',o.course_id,'title',o.title,'status',o.status,
        'lessons',(select count(*) from public.lessons l where l.tenant_id=p_tenant and l.course_id=o.course_id),
        'enrolled',coalesce(ec.n,0)) order by o.created_at desc,o.course_id)
        from owned o left join (select course_id,count(*) n from learners group by course_id) ec using(course_id)),'[]'::jsonb),
      'activity',coalesce((select jsonb_agg(jsonb_build_object(
        'course',r.course_id,'at',r.enrollment_date,'student',coalesce(p.full_name,'')) order by r.enrollment_date desc,r.user_id)
        from recent r left join public.profiles p on p.id=r.user_id),'[]'::jsonb),
      'submissions',(select count(*) from public.exam_submissions sub
        join public.exams x using(exam_id) join owned using(course_id)
        where x.tenant_id=p_tenant and sub.tenant_id=p_tenant)
    ) into payload;
  elsif p_role = 'student' then
    with allowed as materialized (
      select distinct e.course_id from public.entitlements e
      where e.tenant_id=p_tenant and e.user_id=actor.id and e.status='active'
        and public.has_course_access(actor.id,e.course_id)
    ), mine as (
      select c.course_id,c.title,left(c.description,96) description,
        count(l.id) lessons, count(l.id) filter(where exists(
          select 1 from public.lesson_completions lc where lc.lesson_id=l.id and lc.user_id=actor.id
        )) done
      from allowed a join public.courses c using(course_id)
      left join public.lessons l on l.course_id=c.course_id and l.tenant_id=p_tenant
      where c.status='published' and c.tenant_id=p_tenant and c.deleted_at is null
        and exists(select 1 from public.enrollments e where e.tenant_id=p_tenant
          and e.user_id=actor.id and e.course_id=c.course_id and e.status='active')
      group by c.course_id,c.title,c.description
    ), upcoming as (
      select x.title,x.exam_date as at from public.exams x join allowed using(course_id)
      join public.courses c using(course_id)
      where x.status='published' and x.tenant_id=p_tenant and x.exam_date>=now()
        and c.status='published' and c.tenant_id=p_tenant and c.deleted_at is null
      order by x.exam_date,x.exam_id limit 3
    ), recent as (
      select score,submission_date from public.exam_submissions
      where tenant_id=p_tenant and student_id=actor.id order by submission_date desc limit 5
    )
    select jsonb_build_object(
      'prefs',prefs,'name',actor.name,
      'courses',coalesce((select jsonb_agg(to_jsonb(mine) order by course_id) from mine),'[]'::jsonb),
      'upcoming',coalesce((select jsonb_agg(to_jsonb(upcoming) order by at) from upcoming),'[]'::jsonb),
      'recent',coalesce((select jsonb_agg(to_jsonb(recent) order by submission_date desc) from recent),'[]'::jsonb),
      'completed',(select count(*) from public.lesson_completions lc join public.lessons l on lc.lesson_id=l.id
        where lc.user_id=actor.id and l.tenant_id=p_tenant),
      'due',(select count(*) from public.review_cards where user_id=actor.id and tenant_id=p_tenant
        and suspended=false and due_at<=now()),
      'plan',(select coalesce(p.plan_name,'HTS') from public.subscriptions s
        left join public.plans p on p.plan_id=s.plan_id and p.tenant_id=p_tenant
        where s.tenant_id=p_tenant and s.user_id=actor.id and s.subscription_status='active'
          and s.end_date>=now() order by s.end_date desc limit 1)
    ) into payload;
  else
    return;
  end if;
  return next;
exception when no_data_found then
  return;
end;
$$;
revoke all on function public.hts_dashboard_snapshot(uuid,text) from public,anon,authenticated;
grant execute on function public.hts_dashboard_snapshot(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
