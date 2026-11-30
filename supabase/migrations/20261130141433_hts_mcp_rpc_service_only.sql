-- The corrected application validates the caller and records token usage with
-- the server-only Supabase client. Browser roles no longer need direct access
-- to these SECURITY DEFINER routines.
REVOKE EXECUTE ON FUNCTION public.validate_mcp_api_token(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_token_last_used(bigint,inet) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_mcp_api_token(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.update_token_last_used(bigint,inet) TO service_role;
