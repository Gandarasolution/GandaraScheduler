import axios, { type AxiosRequestConfig } from 'axios';
import Cookies from 'js-cookie';

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: unknown) => void;
  reject: (reason?: unknown) => void;
}> = [];

const processQueue = (error: unknown) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve();
    }
  });
  failedQueue = [];
};

export const axiosAgent = axios.create({
    withCredentials: true,
    headers: {
        'Accept': 'application/json'
    },
})

axiosAgent.interceptors.request.use((config) => {
  const clientApiUrl = '' //|| Cookies.get('client_api_url');

  if (clientApiUrl) {
    config.baseURL = clientApiUrl;
  }

    config.baseURL = process.env.NODE_ENV === 'development' ? 'http://localhost:8000/' : clientApiUrl;

  if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
  }

  return config;
});

axiosAgent.interceptors.response.use(
  (response) => {
    const expiresAt =
      response.data?.token_expires_at ??
      response.data?.data?.token_expires_at;

    if (expiresAt) {
      Cookies.set('is_logged_in', 'true', {
        expires: 7,
        path: '/',
        sameSite: 'lax',
        secure: typeof window !== 'undefined' && window.location.protocol === 'https:',
      });
    }

    return response;
  },

  async (error) => {
    const originalRequest = error.config;

    if (
      !error.response ||
      error.response.status !== 401 ||
      originalRequest._retry ||
      originalRequest.url?.includes('/login') ||
      originalRequest.url?.includes('/token/refresh')
    ) {
      return Promise.reject(error);
    }

    // Si un refresh est déjà en cours, on met les autres requêtes en attente
    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      })
        .then(() => axiosAgent(originalRequest))
        .catch((err) => Promise.reject(err));
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      // Appel à votre route Gesdinet (le navigateur envoie automatiquement le cookie HttpOnly)
      await axiosAgent.post('/demo/token/refresh');

      processQueue(null);
      // On rejoue la requête initiale qui avait échoué
      return axiosAgent(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError);
      // Le Refresh Token est expiré ou révoqué dans Redis -> déconnexion réelle
      window.dispatchEvent(new Event('auth:expired'));
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);




function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function handleError(serviceName: string, err: unknown) {
    console.log("handleError called for service " + serviceName + " with error: " + err);
    const axiosError = axios.isAxiosError(err) ? err : null;
    if (axiosError?.response) {
       
        console.log("ERROR while calling SERVICE " + serviceName + ": " + JSON.stringify(axiosError.response));
        const responseData: unknown = axiosError.response.data;
        const status = axiosError.response.status;
        return {
            data: isRecord(responseData)
                ? {
                    ...responseData,
                    httpStatus: status,
                    ...(status >= 500 && !responseData.message
                        ? { message: 'Une erreur interne est survenue sur le serveur.' }
                        : {}),
                }
                : {
                    error: 1,
                    httpStatus: status,
                    message: status >= 500
                        ? 'Une erreur interne est survenue sur le serveur.'
                        : responseData,
                },
        };
    }
    else if (axiosError?.request) {
        console.log("NETWORK ERROR while calling SERVICE "+serviceName+ ": " + JSON.stringify(axiosError.request));
        
        return {
            data: {
                error: 1,
                message: 'Le serveur est injoignable ou l\'URL demandée n\'existe pas'
            }
        };
    }
    else {
        console.log("UNKNOWN ERROR while calling SERVICE "+serviceName);
        
        return {
            data: {
                error: 1,
                message: 'Erreur inconnue'
            }
        };
    }
}



async function getRequest(uri: string, name: string = 'getRequest', config: AxiosRequestConfig = {}) {
    let response = null
    try {
        response = await axiosAgent.get(uri, config)
    } catch (err) {
        
        response = handleError(name, err);
    }
    return response.data;
}

async function postRequest(uri: string, data: unknown, name: string = 'postRequest', config: AxiosRequestConfig = {}) {
    let response = null
    try {
        response = await axiosAgent.post(uri, data, config)
    } catch (err) {
        
        response = handleError(name, err);
    }
   
    return response.data;
}

async function patchRequest(uri: string, data: unknown, name: string = 'patchRequest', config: AxiosRequestConfig = {}) {
    let response = null
    try {
        response = await axiosAgent.patch(uri, data, config)
    } catch (err) {
        
        response = handleError(name, err);
    }
    return response.data;
}

async function putRequest(uri: string, data: unknown, name: string = 'putRequest', config: AxiosRequestConfig = {}){
    let response = null
    try {
        response = await axiosAgent.put(uri, data, config)
    } catch (err){
        response = handleError(name, err);
    }
    return response.data;
}

async function deleteRequest(uri: string, data: unknown, name: string = 'deleteRequest', config: AxiosRequestConfig = {}){
    let response = null
    try {
        response = await axiosAgent.delete(uri, { ...config, data });
    } catch (err){
        response = handleError(name, err);
    }
    return response.data;
}

export {
    getRequest,
    postRequest,
    patchRequest,
    putRequest,
    deleteRequest
}