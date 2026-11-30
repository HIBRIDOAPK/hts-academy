-- Restore the least-privilege ACLs that the defining migrations intended.
-- The initial schema granted EXECUTE on every future public function to anon,
-- so later REVOKE ... FROM PUBLIC statements did not remove anon's explicit
-- grant. Keep public/RLS helpers that genuinely serve anonymous reads intact.

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;

-- Internal plan-limit helpers: invoked by privileged trigger/RPC code only.
REVOKE EXECUTE ON FUNCTION public.assert_plan_limit_headroom(uuid, text)
  FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.count_plan_limit_usage(uuid, text)
  FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.tenant_plan_limit(uuid, text)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.assert_plan_limit_headroom(uuid, text) TO service_role;

GRANT EXECUTE ON FUNCTION public.count_plan_limit_usage(uuid, text) TO service_role;

GRANT EXECUTE ON FUNCTION public.tenant_plan_limit(uuid, text) TO service_role;

-- Authenticated preflight: the body also enforces tenant membership.
REVOKE EXECUTE ON FUNCTION public.get_tenant_plan_usage(uuid)
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_tenant_plan_usage(uuid)
  TO authenticated, service_role;

-- User-scoped write/read RPCs. Every body requires auth.uid(), and their
-- defining migrations documented authenticated-only access.
REVOKE EXECUTE ON FUNCTION public.register_push_token(text, text, text)
  FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.self_enroll_subscription_course(integer)
  FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.get_league_standings()
  FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.set_league_opt_out(boolean)
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.register_push_token(text, text, text)
  TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.self_enroll_subscription_course(integer)
  TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_league_standings()
  TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.set_league_opt_out(boolean)
  TO authenticated, service_role;

-- These gamification counters accept arbitrary user ids and have no public
-- application caller. Preserve signed-in/server use without exposing them as
-- anonymous RPC endpoints.
REVOKE EXECUTE ON FUNCTION public.get_completed_courses_count(uuid)
  FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION public.get_likes_received_count(uuid)
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_completed_courses_count(uuid)
  TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_likes_received_count(uuid)
  TO authenticated, service_role;
