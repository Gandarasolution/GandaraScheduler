import { MERCURE_TOPIC } from "../calendrier";
import { getRequest, postRequest } from "./axios.service";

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
  return await postRequest("/demo/login", payload, "login");
}

async function me() {
  return await getRequest("/demo/me", "me");
}

async function logout() {
  return await postRequest("/demo/logout", {}, "logout");
}

async function refreshToken() {
  return await postRequest("/demo/token/refresh", {}, "refreshToken");
}

async function invalidateToken() {
  return await postRequest("/demo/token/invalidate", {}, "invalidateToken");
}

async function isApiReachable(url: string | null | undefined, timeoutMs = 10000): Promise<boolean> {
  if (!url) return false;

  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const cleanUrl = url.trim();
    const response = await fetch(cleanUrl, {
      method: 'GET',
      mode: 'cors',
      cache: 'no-store',
      signal: controller.signal,
    });

    clearTimeout(id);

    return response.status < 500
  } catch (error) {
    console.warn('URL API non accessible:', url, error);
    return false;
  }finally {
    clearTimeout(id);
  }
}

async function isMercureReachable(url: string, timeoutMs = 3000): Promise<boolean> {
  const controller = new AbortController();

  const id = setTimeout(() => controller.abort(), timeoutMs);

  try {
  
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
    });

    controller.abort();
    clearTimeout(id);

    return response.status < 500;
  } catch (error: any) {
    clearTimeout(id);
    console.warn(`Mercure inaccessible : ${url}`, error);
    if (error.name === 'AbortError' && !controller.signal.aborted) {
      return false; // Vrai timeout de 3s
    }
    return false;
  }
}

async function resolveApiEnvironment(
  payload: ClientEnvironmentPayload | null | undefined,
): Promise<ResolvedClientEnvironment | null> {
  if (!payload) return null;

  const apiCandidates = [
    process.env.NODE_ENV === 'development' ? 'http://localhost:8000/' : null,
    payload.urlAPI,
    payload.urlAPIInterne,
  ].filter((url): url is string => Boolean(url && url.trim()));

  const mercureCandidates = [
    process.env.NODE_ENV === 'development'  ? 'http://localhost:8000' : null,
    payload.urlMercure,
    payload.urlMercureInterne,
  ].filter((url): url is string => Boolean(url && url.trim()));

  // 1. Recherche de la première API accessible
  let resolvedApiUrl: string | null = null;

  for (const candidate of apiCandidates) {
    const cleanUrl = candidate.trim();
    
    // Sécurisation de l'URL pour le test
    const testUrl = cleanUrl.endsWith('/') ? cleanUrl : `${cleanUrl}/`;

    if (await isApiReachable(testUrl)) {
      resolvedApiUrl = cleanUrl;
      break;
    }
  }

  // Sans API fonctionnelle, l'environnement n'est pas valide
  if (!resolvedApiUrl) {
    return null;
  }

  // 2. Recherche du premier Mercure accessible
  let resolvedMercureUrl = '';

  for (const candidate of mercureCandidates) {
    const mercureUrl = candidate?.trim();

    if (!mercureUrl) continue;

    if (await isMercureReachable(`${mercureUrl.replace(/\/$/, '')}/.well-known/mercure?topic=${MERCURE_TOPIC}`)) {
      resolvedMercureUrl = mercureUrl;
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
