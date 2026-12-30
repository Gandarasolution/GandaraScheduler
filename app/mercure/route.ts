export const dynamic = 'force-dynamic';
export const preferredRegion = 'cdg1'


export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const cookieHeader = req.headers.get('cookie') || '';

  // 1. Priorité au header de test, sinon lecture du cookie client_mercure_url
  const testUrlHeader = req.headers.get('x-target-url');
  const match = cookieHeader.match(/(?:^|;\s*)client_mercure_url=([^;]+)/);

  const rawBaseUrl = testUrlHeader ?? (match ? decodeURIComponent(match[1]) : null);
  if (!rawBaseUrl) {
    return new Response('URL cible ou cookie client_mercure_url manquant', { status: 400 });
  }

  const targetBaseUrl = rawBaseUrl.replace(/\/$/, '');
  const targetUrl = `${targetBaseUrl}/.well-known/mercure${url.search}`;

  // 2. Relayer la requête vers le bon serveur Mercure avec les cookies
  const upstreamResponse = await fetch(targetUrl, {
    method: 'GET',
    headers: {
      Accept: 'text/event-stream',
      Cookie: cookieHeader,
    },
  });

  // 3. Renvoyer le flux SSE directement au navigateur
  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}