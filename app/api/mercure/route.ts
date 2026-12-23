export const dynamic = 'force-dynamic';


export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const cookieHeader = req.headers.get('cookie') || '';

  console.log('cookieHeader', cookieHeader);

  // 1. Extraire l'URL Mercure dynamique depuis le cookie client_mercure_url
  const match = cookieHeader.match(/(?:^|;\s*)client_mercure_url=([^;]+)/);
  if (!match) {
    return new Response('Cookie client_mercure_url manquant', { status: 400 });
  }

  const targetBaseUrl = decodeURIComponent(match[1]).replace(/\/$/, '');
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