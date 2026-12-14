export const API_SECURITY_HEADERS = Object.freeze({
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
});

export function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...API_SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

export function textResponse(body, contentType = 'text/plain; charset=utf-8', status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': contentType,
      ...API_SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

export function methodNotAllowed(allowedMethods = ['GET']) {
  return jsonResponse(
    { status: 'ERROR', error: 'Method not allowed' },
    405,
    { Allow: allowedMethods.join(', ') }
  );
}
