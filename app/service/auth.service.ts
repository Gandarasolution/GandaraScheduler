import { MERCURE_TOPIC } from "../calendrier";
import { getRequest, postRequest } from "./axios.service";


const isDev = process.env.NODE_ENV === 'development';

type LoginPayload = {
  login: string;
  password: string;
};

type ClientEnvironmentPayload = {
  urlAPI?: string | null;
  urlMercure?: string | null;
  urlAPIInterne?: string | null;
  urlMercureInterne?: string | null;
  logoClient?: string | null;
};

type ResolvedClientEnvironment = {
  apiUrl: string;
  mercureUrl: string;
  logoClient?: string;
};

async function login(payload: LoginPayload) {
  return await postRequest("/api/login", payload, "login");
}

async function me() {
  return await getRequest("/api/me", "me");
}

async function logout() {
  return await postRequest("/api/logout", {}, "logout");
}

async function refreshToken() {
  return await postRequest("/api/token/refresh", {}, "refreshToken");
}

async function invalidateToken() {
  return await postRequest("/api/token/invalidate", {}, "invalidateToken");
}



async function isApiReachable(url: string | null | undefined, timeoutMs = 10000): Promise<boolean> {
  if (!url) return false;

  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const cleanUrl = url.trim().replace(/\/$/, '');

    // En dev : appel direct sur l'URL brute (ex: https://mon-api.com)
    // En prod : passage par le proxy Next.js avec x-target-url
    const response = isDev
      ? await fetch(cleanUrl, {
          method: 'GET',
          mode: 'cors',
          cache: 'no-store',
          signal: controller.signal,
        })
      : await fetch('/api/', {
          method: 'GET',
          cache: 'no-store',
          headers: {
            'x-target-url': cleanUrl,
          },
          signal: controller.signal,
        });

    return response.status < 500;
  } catch (error) {
    console.warn('URL API non accessible:', url, error);
    return false;
  } finally {
    clearTimeout(id);
  }
}

async function isMercureReachable(url: string, timeoutMs = 3000): Promise<boolean> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const cleanUrl = url.trim().replace(/\/$/, '');
    const topicParam = `topic=${encodeURIComponent(MERCURE_TOPIC)}`;

    // En dev : appel direct sur le hub Mercure
    // En prod : passage par le proxy Next.js /mercure (comme dans useMercureSync)
    const response = isDev
      ? await fetch(`${cleanUrl}/.well-known/mercure?${topicParam}`, {
          method: 'GET',
          signal: controller.signal,
        })
      : await fetch(`/mercure?${topicParam}`, {
          method: 'GET',
          headers: {
            'x-target-url': cleanUrl,
          },
          signal: controller.signal,
        });

    controller.abort();
    return response.status < 500;
  } catch (error: any) {
    console.warn(`Mercure inaccessible : ${url}`, error);
    return false;
  } finally {
    clearTimeout(id);
  }
}

async function resolveApiEnvironment(
  payload: ClientEnvironmentPayload | null | undefined,
): Promise<ResolvedClientEnvironment | null> {
  if (!payload) return null;

  const apiCandidates = [
    payload.urlAPI,
    payload.urlAPIInterne,
  ].filter((url): url is string => Boolean(url && url.trim()));

  const mercureCandidates = [
    payload.urlMercure,
    payload.urlMercureInterne,
  ].filter((url): url is string => Boolean(url && url.trim()));

  let resolvedApiUrl: string | null = null;
  for (const candidate of apiCandidates) {
    const cleanUrl = candidate.trim();
    if (await isApiReachable(cleanUrl)) {
      resolvedApiUrl = cleanUrl;
      break;
    }
  }

  if (!resolvedApiUrl) {
    return null;
  }

  // 2. Recherche du premier Mercure accessible via le proxy Next.js
  let resolvedMercureUrl = '';
  for (const candidate of mercureCandidates) {
    const cleanUrl = candidate.trim();
    if (await isMercureReachable(cleanUrl)) {
      resolvedMercureUrl = cleanUrl;
      break;
    }
  }

  return {
    apiUrl: resolvedApiUrl,
    mercureUrl: resolvedMercureUrl,
    logoClient: payload.logoClient?.trim() || undefined,
  };
}

async function SchedulerIsURICannonical(hostname: string): Promise<boolean> {
  try {
    const response = await fetch("https://extranet.palissot.fr/extranet/inc_librairie/API/routes.php?endpoint=SchedulerIsURICannonical", {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ uri: hostname })
    });

    const data = await response.json();
    //console.log('SchedulerIsURICannonical response:', data);

    return data === 1;
  } catch (error) {
    console.error('Erreur lors de la vérification de l\'URL canonique:', error);
    return false;
  }
}

async function SchedulerGetAPI(hostname: string): Promise<ClientEnvironmentPayload | null> {
  try {
    const response = await fetch("https://extranet.palissot.fr/extranet/inc_librairie/API/routes.php?endpoint=SchedulerGetAPI", {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ codeEntreprise: hostname })
    });

    const data = await response.json();
    const payload = data?.data ?? data;

    if (!payload || typeof payload !== 'object') {
      return null;
    }

    return {
      urlAPI: payload.urlAPI ?? null,
      urlMercure: payload.urlMercure ?? null,
      urlAPIInterne: payload.urlAPIInterne ?? null,
      urlMercureInterne: payload.urlMercureInterne ?? null,
      logoClient: payload.logoClient ?? null,
    };
  } catch (error) {
    console.error('Erreur lors de la récupération de l\'API:', error);
    return null;
  }
}

export default {
  login,
  me,
  logout,
  refreshToken,
  resolveApiEnvironment,
  SchedulerIsURICannonical,
  SchedulerGetAPI,
  invalidateToken,
};
