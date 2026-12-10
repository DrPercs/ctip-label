# CTIP Website

The Website is the desktop-oriented CTIP client. It preserves the legacy Supabase Auth accounts and the existing Website data model while CTIP's shared identity is being introduced.

## Current Website features

- Supabase Auth email/password registration and login.
- Legacy member profiles and avatar editing.
- Audio release publishing and feed.
- Likes.
- Artist reference requests and beat submissions.
- Contest archive / Hall of Fame.
- Public CTIP Store browsing with live catalog data, covers and playable previews from the shared CTIP backend.
- Explicit Website-to-Telegram account linking for existing members.

The Website Store is currently read-only: Website checkout and seller management are not enabled yet.

The Website and Telegram CTIP system use the same Supabase project, but they remain separate identities until the owner completes the explicit one-time linking flow. Do not merge accounts by username, display name or email.

## Account linking

The profile page now contains **Connect your Telegram account**. The intended flow is:

1. Sign in with the existing Website account.
2. Generate a one-time code in My Profile.
3. Send `/link CODE` to `@CTIPtm_bot`.
4. The backend links the Telegram CTIP row to the authenticated `profiles.id`.

The Website calls the CTIP backend at `https://ctip-bot.onrender.com/api/account` with the current Supabase access token. The service-role key is never sent to the browser.

**Important:** backend support and migrations `017_ctip_unified_identity.sql` and `019_ctip_account_link_rate_limit.sql` are prepared in `DrPercs/ctip-bot`, but neither migration has been executed. The linking panel is visible, but code generation will return a temporary-unavailable message until both migrations are reviewed, approved and applied in that order. Existing data is not automatically merged or rewritten. Once linked, the Website profile displays the CTIP ID, roles, member number and bio from the existing Telegram identity.

## Deployment and configuration

- Frontend repository: `DrPercs/ctip-label`
- Production website origin: `https://ctip-label.vercel.app`
- Supabase project is shared with the CTIP bot.
- The backend CORS allowlist must match the exact production Website origin.

Do not place Supabase service-role credentials in this repository or frontend code.

## Development checks

GitHub Actions runs `node --check` against every JavaScript file in `js/` on pushes and pull requests.

The shared identity model and backend API contract are documented in [`DrPercs/ctip-bot/docs/UNIFIED_IDENTITY_AND_API.md`](https://github.com/DrPercs/ctip-bot/blob/main/docs/UNIFIED_IDENTITY_AND_API.md).
