# Security notes

Corpscope has no public accounts or login. Public content is anonymous; edit and delete rights are tied to a random token returned once at submission and stored only in the submitter's browser. The database stores only the token's SHA-256 hash. Losing the browser token means the author cannot edit or delete that post.

## Public write routes

All write handlers are Next.js route handlers. They validate request bodies with Zod, use the shared `guardPublicWrite` checks (Turnstile, honeypot, content filtering and a per-IP-hash rolling 24-hour limit), and use the Supabase service role only on the server. Never expose `SUPABASE_SERVICE_ROLE_KEY` to a client bundle.

PATCH handlers for reviews, issues, questions and answers require the post's delete token. The matching database RPC checks its hash before updating data. The same token authorizes deletion; issue authors can also mark their issue resolved. Public item queries expose `edited_at`, never the token hash or IP hash.

The shared content filter rejects links, email addresses, Nigerian phone numbers, blocked words and configured names. `PUBLIC_BLOCKED_NAMES` is a comma-separated server-side environment variable. Keep its values suitable for exact-name matching and do not place secrets in it.

## Database permissions

Row Level Security is enabled for public tables. The `anon` role can only read visible records in visible parent chains. It cannot write, read reports, or read IP and token hashes. Public writes and security-definer RPC calls are restricted to `service_role`; the public role cannot execute those RPCs.

The abuse-protection migration is not automatically applied by application builds. Review and apply pending Supabase migrations deliberately. Run database policy and RPC tests with the Supabase CLI in an environment that has Docker or Podman configured.

## Environment

Copy `.env.example` to `.env.local` for local development and configure the required Supabase, Turnstile, IP hash salt, admin and takedown values. Do not commit environment files or share secrets in issue reports. Rotate the Supabase service-role key and IP hash salt if exposed.
