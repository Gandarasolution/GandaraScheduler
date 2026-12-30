import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

async function handler(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<Response> {
  const { path } = await context.params;
  const cookieHeader = req.headers.get('cookie') || '';

  // 1. Extraire l'URL cible depuis le cookie (ou fallback si besoin)
  const match = cookieHeader.match(/(?:^|;\s*)client_api_url=([^;]+)/);
  if (!match) {
    return new Response('Cookie client_api_url manquant', { status: 400 });
  }

  const targetBaseUrl = decodeURIComponent(match[1]).replace(/\/$/, '');
  const targetUrl = `${targetBaseUrl}/api/${path.join('/')}${req.nextUrl.search}`;

  // 2. Préparer les headers à transférer (en retirant ceux qui posent problème)
  const headers = new Headers(req.headers);
  headers.delete('host');
  headers.delete('content-length');

  // 3. Relayer la requête (avec le body uniquement pour les méthodes qui en ont)
  const hasBody = !['GET', 'HEAD'].includes(req.method);
  const upstreamResponse = await fetch(targetUrl, {
    method: req.method,
    headers,
    body: hasBody ? req.body : undefined,
    // Nécessaire en Node.js quand on forward un ReadableStream en body
    ...(hasBody ? { duplex: 'half' } : {}),
    redirect: 'manual',
  } as RequestInit);

  // 4. Renvoyer la réponse telle quelle (status, headers, Set-Cookie, body)
  const responseHeaders = new Headers(upstreamResponse.headers);
  responseHeaders.delete('content-encoding');
  responseHeaders.delete('content-length');

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: responseHeaders,
  });
}

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
export const OPTIONS = handler;