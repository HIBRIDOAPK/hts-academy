# HTS admissions — staged release
The forms are disabled by default. They never create accounts or memberships.
1. Generate a migration using `supabase migration new hts_admissions` in an authenticated CLI environment. Copy the reviewed staged SQL from `docs/hts-admissions-schema.sql` into the generated migration. Apply and verify it, checking grants, RLS, tenant isolation and the daily cap.
2. Verify the existing invitation/account onboarding flow end to end. A review decision is not an account or invitation. Use Users to issue individual invitations.
3. Enable HTS_ADMISSIONS_ENABLED=true only in a controlled environment. Verify that duplicate submissions do not enumerate emails, that non-admins cannot review, and that requests remain tenant-scoped. Check consent/privacy text and retention process before public launch. The in-memory throttle is not a distributed anti-bot solution; add verified edge rate limiting or Turnstile before anonymous public traffic.
4. Keep existing Cloudflare Access rules and public registration closed until security and load tests pass. Test the two routes on the intended protected hostname and confirm a safe path to admit approved users.
