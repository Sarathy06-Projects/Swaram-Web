# Svaram Web

Svaram is a Next.js app and Chrome/Edge extension with Neon Managed Better Auth and a Deepgram Nova-3 transcription flow.

## Local setup

Requirements: Node.js 20.19 or later and npm.

```powershell
npm install
Copy-Item .env.example .env.local -NoClobber
```

Configure the following variables in `.env.local` and in Vercel Production:

| Variable | Purpose |
| --- | --- |
| `NEON_AUTH_BASE_URL` | Neon Managed Auth URL for the app's branch. |
| `NEON_AUTH_COOKIE_SECRET` | Private cookie/session signing secret; generate a unique value. |
| `DATABASE_URL` | Pooled Neon connection string for app queries. |
| `DATABASE_URL_UNPOOLED` | Direct Neon connection string used only by migrations. |
| `DEEPGRAM_API_KEY` | Private Deepgram key with Member-level access or higher, used to mint temporary JWTs and verify usage. |
| `DEEPGRAM_PROJECT_ID` | Deepgram project whose request records are reconciled. |

Generate the cookie secret with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Put the generated value in `NEON_AUTH_COOKIE_SECRET`. Never prefix the Deepgram key with `NEXT_PUBLIC_` or put it in the extension environment. Neon CLI may also provide `NEON_AUTH_JWKS_URL` and `NEON_AI_GATEWAY_*` variables; the current app does not consume them.

Apply the additive database migration with:

```powershell
npm run db:migrate
```

The migration command requires `DATABASE_URL_UNPOOLED` and creates the extension-pairing, plan, and transcription-reservation tables. Do not commit `.env.local`.

Run locally:

```powershell
npm run dev
```

Open `http://localhost:3000`. Sign-up, sign-in, sign-out, extension pairing, protected `/dashboard` access, and transcription authorization use the linked Neon branch.

## Neon services

`neon.ts` declares Managed Auth and AI Gateway. Managed Auth stores its users and sessions in Neon. The AI Gateway is provisioned separately; speech transcription uses Deepgram.

Link this workspace and reconcile the config against the requested production branch:

```powershell
neon init -y --org-id org-lively-frog-97117348 --project-id old-butterfly-58941693 --branch production --services postgres,auth,ai-gateway
neon deploy
```

For production, configure `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, pooled `DATABASE_URL`, `DEEPGRAM_API_KEY`, and `DEEPGRAM_PROJECT_ID` in the hosting provider. Apply the migration using a direct `DATABASE_URL_UNPOOLED`. Add the deployed HTTPS origin to Neon Auth's trusted domains.

## Deepgram transcription

The extension asks the app server to reserve up to two minutes of usage and request a 30-second Deepgram JWT. It uploads recorded audio directly from the extension service worker to Deepgram's Nova-3 REST endpoint; audio is not sent to Vercel. The app verifies the Deepgram request record and reconciles usage idempotently. Permanent Deepgram credentials stay server-side.

Extension pairing uses a one-time, five-minute code generated while signed in to `/extension/pair`. Extension sessions expire after 30 days and can be revoked from the dashboard or the extension popup.

Free accounts receive 10 minutes per calendar month; Pro accounts receive 120 minutes. New users default to Free. Until billing is connected, Pro plan assignment must be managed in `svaram_user_plans`.

## Production launch checklist

Managed Auth is already enabled on the requested Neon branch, but its current settings are development defaults. Before launch:

- Add the production app origin to Neon Auth's trusted domains.
- Configure custom SMTP and enable email verification.
- Disable localhost access on the production branch.
- Configure owned OAuth credentials if social login is introduced.
- Set app secrets in the hosting provider; never commit them.
- Publish and link the privacy policy and terms before opening registration to the public.

## In-app voice typing

Signed-in users can open `/dashboard/transcribe` from the dashboard and transcribe without installing or pairing the browser extension. Recording begins only after the user presses the microphone button. The browser requests a temporary Deepgram token from the authenticated app API, then uploads audio directly to Deepgram; audio is not sent through Vercel. Nova-3 uses multilingual detection by default, and the optional language preference is sent as a language hint so it doesn't disable code-switching. The page shows the transcript and supports copying it.

Run `npm run db:migrate` to apply the extension and web transcription schema migrations. `002_web_transcription.sql` allows usage reservations created by the signed-in web app to exist without an extension session.

Billing, profile management, and saved transcription history are not implemented yet.

## Browser extension foundation

The WXT project in `extension/` builds Manifest V3 packages for Chrome and Edge:

```powershell
npm --prefix extension install
npm run extension:dev
npm run extension:build
npm run extension:build:edge
npm run extension:typecheck
```

Load `extension/.output/chrome-mv3` (or `edge-mv3`) as an unpacked extension from the browser's extensions page. The extension requests access to all websites so its content script and voice bar can work across normal browser pages. Browser-internal pages (such as `chrome://` settings) and the Chrome Web Store do not allow extension content scripts. The extension includes one-time account pairing, revocable sessions, a popup, `Alt+Space` command, and a draggable Shadow DOM voice bar. Recording starts only after the user presses the microphone button. Chrome requests microphone permission for each website where you record; allow it in that site's settings. The extension supports direct Deepgram upload, transcript preview/copy, and insertion into text inputs, textareas, and contenteditable editors.

`WXT_APP_URL` is an optional extension build-time variable documented in `extension/.env.example`; it defaults to `https://swaram-one.vercel.app`. A custom app origin must also be added to `host_permissions` in `extension/wxt.config.ts`.
