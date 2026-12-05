import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/auth/sign-in",
  publicRoutes: [
    "/",
    "/auth/sign-in",
    "/auth/sign-up",
    "/extension/pair",
    "/api/extension/pair-code",
    "/api/extension/exchange",
    "/api/extension/session",
    "/api/extension/sessions",
    "/api/transcription/authorize",
    "/api/transcription/reconcile",
  ],
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
