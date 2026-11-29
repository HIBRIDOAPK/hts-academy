-- Triggers run under the privileges established when they were registered.
-- Close direct execution of trigger routines while preserving their bindings.
REVOKE EXECUTE ON FUNCTION
  public.enforce_course_plan_limit(),
  public.enforce_student_plan_limit(),
  public.handle_automatic_issuance(),
  public.handle_comment_posted_xp(),
  public.handle_exam_submission_xp(),
  public.handle_exercise_completion_xp(),
  public.handle_lesson_completion_xp(),
  public.handle_new_user(),
  public.handle_review_posted_xp(),
  public.handle_subscription_status_change(),
  public.notify_certificate_issued(),
  public.on_exam_score_row_certificate_trigger(),
  public.on_exam_scored_certificate_trigger(),
  public.on_lesson_completed_trigger(),
  public.set_transaction_split_snapshot(),
  public.snapshot_exam_version(),
  public.snapshot_exercise_version(),
  public.snapshot_lesson_version(),
  public.snapshot_prompt_template_version(),
  public.trg_webhook_access_cutoff(),
  public.trg_webhook_billing_status(),
  public.trg_webhook_certificate_issued(),
  public.trg_webhook_certificate_revoked(),
  public.trg_webhook_community_comment(),
  public.trg_webhook_community_post(),
  public.trg_webhook_community_report(),
  public.trg_webhook_course_completed(),
  public.trg_webhook_course_published(),
  public.trg_webhook_enrollment_created(),
  public.trg_webhook_entitlement_granted(),
  public.trg_webhook_entitlement_revoked(),
  public.trg_webhook_exam_outcome(),
  public.trg_webhook_exam_submission(),
  public.trg_webhook_invitation_accepted(),
  public.trg_webhook_invitation_created(),
  public.trg_webhook_lesson_completed(),
  public.trg_webhook_lesson_published(),
  public.trg_webhook_member_joined(),
  public.trg_webhook_member_role(),
  public.trg_webhook_member_status(),
  public.trg_webhook_payment_failed(),
  public.trg_webhook_payment_refunded(),
  public.trg_webhook_payment_request_created(),
  public.trg_webhook_payment_request_status(),
  public.trg_webhook_payment_succeeded(),
  public.trg_webhook_payout_created(),
  public.trg_webhook_payout_status(),
  public.trg_webhook_platform_fee_statement(),
  public.trg_webhook_platform_payment_requested(),
  public.trg_webhook_platform_payment_status(),
  public.trg_webhook_platform_subscription(),
  public.trg_webhook_school(),
  public.trg_webhook_subscription(),
  public.update_community_poll_vote_count(),
  public.update_community_post_comment_count(),
  public.update_community_post_reaction_count()
FROM PUBLIC, anon, authenticated;

-- Hosted Supabase may install this platform event trigger independently of
-- application migrations. Fresh local stacks need not contain it.
DO $hts$
BEGIN
  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
  END IF;
END;
$hts$;

-- This RPC is used by authenticated students and server-side callers.
REVOKE EXECUTE ON FUNCTION public.increment_ai_chat_usage(uuid, uuid) FROM PUBLIC, anon;
