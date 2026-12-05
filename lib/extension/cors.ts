const extensionOriginPattern = /^(chrome|edge)-extension:\/\/[a-p]{32}$/i;

export function isExtensionOrigin(origin: string | null): origin is string {
  return origin !== null && extensionOriginPattern.test(origin);
}

export function isAllowedExtensionOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin === null || isExtensionOrigin(origin);
}

export function isAllowedTranscriptionOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return (
    origin === null ||
    isExtensionOrigin(origin) ||
    origin === new URL(request.url).origin
  );
}

function getCorsHeaders(request: Request): Headers {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  });
  const origin = request.headers.get("origin");

  if (isExtensionOrigin(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
  }

  return headers;
}

export function extensionJson(
  request: Request,
  body: unknown,
  status = 200,
): Response {
  const headers = getCorsHeaders(request);
  headers.set("Cache-Control", "no-store");
  return Response.json(body, { status, headers });
}

export function extensionOptions(request: Request): Response {
  if (!isAllowedExtensionOrigin(request)) {
    return Response.json({ error: "Origin is not allowed." }, { status: 403 });
  }
  return new Response(null, { status: 204, headers: getCorsHeaders(request) });
}

export function transcriptionOptions(request: Request): Response {
  if (!isAllowedTranscriptionOrigin(request)) {
    return Response.json({ error: "Origin is not allowed." }, { status: 403 });
  }
  return new Response(null, { status: 204, headers: getCorsHeaders(request) });
}
