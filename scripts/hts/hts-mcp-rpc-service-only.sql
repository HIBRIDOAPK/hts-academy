-- Apply only after the corrected application is validated and deployed;
-- legacy CLI uses these RPCs, so rolling back application code requires
-- disabling CLI or retaining a secure compatible version.
REVOKE EXECUTE ON FUNCTION public.validate_mcp_api_token(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_token_last_used(bigint,inet) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_mcp_api_token(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.update_token_last_used(bigint,inet) TO service_role;
