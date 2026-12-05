# Svaram Web

The initial web foundation for Svaram: a Next.js App Router application with Neon Managed Better Auth email/password sign-up, sign-in, session-protected dashboard access, and Neon service configuration.

## Local setup

Requirements: Node.js 20.19 or later and npm.

```powershell
npm install
Copy-Item .env.example .env.local
```

Set `NEON_AUTH_BASE_URL` to the Auth URL for the Neon branch used by this app. Generate a unique local cookie secret with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Put the generated value in `NEON_AUTH_COOKIE_SECRET`. Do not commit `.env.local`.

Run locally:

```powershell
npm run dev
```

Open `http://localhost:3000`. Sign-up, sign-in, sign-out, and protected `/dashboard` access use the Managed Better Auth server on the linked Neon branch.

## Neon services

`neon.ts` declares Managed Auth and AI Gateway. PostgreSQL is provided by the linked Neon project; Managed Auth stores its own users and sessions. The AI Gateway is provisioned for future AI features but is not called by the current voice-typing foundation (transcription is planned through Deepgram).

Link this workspace and reconcile the config against the requested production branch:

```powershell
neon init -y --org-id org-lively-frog-97117348 --project-id old-butterfly-58941693 --branch production --services postgres,auth,ai-gateway
neon deploy
```

For production, set `NEON_AUTH_BASE_URL` and a newly generated `NEON_AUTH_COOKIE_SECRET` in the hosting provider. Add the deployed HTTPS origin to the production branch's Neon Auth trusted domains before opening sign-up.

## Production launch checklist

Managed Auth is already enabled on the requested Neon branch, but its current settings are development defaults. Before launch:

- Add the production app origin to Neon Auth's trusted domains.
- Configure custom SMTP and enable email verification.
- Disable localhost access on the production branch.
- Configure owned OAuth credentials if social login is introduced.
- Set app secrets in the hosting provider; never commit them.
- Publish and link the privacy policy and terms before opening registration to the public.

The web dashboard, database-backed profile/usage/history, Deepgram authorization, billing, and transcription are not implemented in the initial account foundation.

## Browser extension foundation

The WXT project in `extension/` builds Manifest V3 packages for Chrome and Edge:

```powershell
npm --prefix extension install
npm run extension:dev
npm run extension:build
npm run extension:build:edge
npm run extension:typecheck
```

Load `extension/.output/chrome-mv3` (or `edge-mv3`) as an unpacked extension from the browser's extensions page. The current foundation includes a popup, service worker, `Alt+Space` command, and a draggable Shadow DOM voice bar. Transcription remains disabled until secure account pairing, session revocation, and the authorization/usage APIs are implemented; no microphone capture or mock transcription is enabled.

Copy `extension/.env.example` to `extension/.env.local` and set `WXT_APP_URL` to the app origin used by the popup. It defaults to `https://svaram.app`.
