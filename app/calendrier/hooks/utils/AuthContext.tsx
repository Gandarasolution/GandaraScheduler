"use client";

import { authService, calendarConfigService } from '@/app/service';
import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { User } from '../../types';
import Loader from '../../components/ui/Loader';
import { axiosAgent } from '@/app/service/axios.service';
import Cookies from 'js-cookie';

export type PlanningOption = {
  IdPlanning: number;
  NomPlanning: string;
  IdPlanningImage: number | null;
};

interface AuthContextType {
  user: User | undefined;
  UserPlanning: PlanningOption[];
  setUser: React.Dispatch<React.SetStateAction<User | undefined>>;
  currentPlanningId: number;
  setCurrentPlanningId: React.Dispatch<React.SetStateAction<number>>;
  droits: { idDroit: number; idDroitNiveau: number; gestionParNiveau: boolean }[];
  currentVueId: number | null;
  setCurrentVueId: React.Dispatch<React.SetStateAction<number | null>>;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (login: string, password: string) => Promise<{ success: boolean; message?: string }>;
  logout: (reason?: 'inactive' | 'expired') => Promise<void>;
  hasPermission: (idDroit: number, niveauMinimum: number) => boolean;
  setLastVueForUser: (idVue: number) => void;
  checkEnvironment: () => Promise<{ error?: string; success: boolean }>;
  resolveCompanyCode: (codeEntreprise: string) => Promise<{ error?: string; success: boolean }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_STATE_KEY = 'isAuthenticated';
const SESSION_EXPIRED_KEY = 'session_expired';
const PAGE_CLOSED_KEY = 'page_closed';
const LOGIN_COOKIE_NAME = 'is_logged_in';

const SESSION_EXPIRED_MESSAGE = 'Vous avez été déconnecté à cause de votre inactivité.';
const SESSION_EXPIRED_AUTH_MESSAGE = 'Votre session a expiré, veuillez vous reconnecter.';

const IDLE_WARNING_MS = 5 * 60 * 1000;  // 5 minutes -> voile flou Zzz
const IDLE_LOGOUT_MS = 30 * 60 * 1000;  // 30 minutes -> déconnexion complète

const IdleOverlay = ({ isIdle, onWakeUp }: { isIdle: boolean; onWakeUp: () => void }) => {
  return (
    <div
      onClick={onWakeUp}
      aria-hidden={!isIdle}
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center transition-all ease-in-out select-none ${
        isIdle
          ? 'duration-[3000ms] opacity-100 bg-slate-900/40 backdrop-blur-md pointer-events-auto cursor-pointer'
          : 'duration-200 opacity-0 bg-slate-900/0 backdrop-blur-none pointer-events-none'
      }`}
    >
      <div
        className={`flex flex-col items-center gap-4 rounded-2xl bg-white/90 px-8 py-6 shadow-2xl border border-white/50 text-center transition-all ease-in-out ${
          isIdle
            ? 'duration-[5000ms] opacity-100 scale-100 translate-y-0'
            : 'duration-200 opacity-0 scale-95 translate-y-2'
        }`}
      >
        <div className="relative flex items-center justify-center w-16 h-16 rounded-full bg-indigo-50 text-indigo-600">
          <span className="text-2xl font-bold tracking-tighter animate-pulse">
            Z<span className="text-lg">z</span><span className="text-sm">z</span>
          </span>
        </div>

        <div>
          <h3 className="text-lg font-semibold text-slate-800">
            Session en veille
          </h3>
          <p className="text-sm text-slate-500 mt-1">
            Bougez la souris ou cliquez pour reprendre votre activité
          </p>
        </div>
      </div>
    </div>
  );
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User>();
  const [UserPlanning, setUserPlanning] = useState<PlanningOption[]>([]);
  const [droits, setDroits] = useState<{ idDroit: number; idDroitNiveau: number; gestionParNiveau: boolean }[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isIdle, setIsIdle] = useState(false);
  const isAuthenticated = !!user;
  const [currentPlanningId, setCurrentPlanningId] = useState<number>(-1);
  const [currentVueId, setCurrentVueId] = useState<number | null>(null);

  useEffect(() => {
    if (currentPlanningId > 0) {
      axiosAgent.defaults.headers.common['X-Planning-Id'] = currentPlanningId;
    }
  }, [currentPlanningId]);

  const login = async (login: string, password: string): Promise<{ success: boolean; message?: string }> => {
    const response = await authService.login({
      login: login,
      password: password,
    });

    if (response?.success && response.user) {
      const id = response.planning[0]?.IdPlanning || -1;
      if (id >= 0) {
        axiosAgent.defaults.headers.common['X-Planning-Id'] = id;
        if (response.planning.length === 1) {
          setCurrentPlanningId(id);
        } else {
          setCurrentPlanningId(-1);
        }
      } else {
        return { success: false, message: "Aucun planning valide trouvé pour l'utilisateur." };
      }

      setCurrentVueId(null);
      setUserPlanning(response.planning || []);
      setUser(response.user);
      setDroits(response.droits || []);
      setIsIdle(false);
      localStorage.setItem(AUTH_STATE_KEY, 'true');
      localStorage.removeItem(SESSION_EXPIRED_KEY);
      return { success: true };
    }

    return { success: false, message: response?.data || response?.message || 'Identifiants incorrects' };
  };

  const logout = useCallback(async (reason?: 'inactive' | 'expired') => {
    try {
      await axiosAgent.post('/demo/token/invalidate');
    } catch {
      // On poursuit le nettoyage local même si l'appel échoue
    }

    localStorage.removeItem(AUTH_STATE_KEY);
    if (reason) {
      localStorage.setItem(
        SESSION_EXPIRED_KEY,
        reason === 'expired' ? SESSION_EXPIRED_AUTH_MESSAGE : SESSION_EXPIRED_MESSAGE,
      );
    }

    Cookies.remove(LOGIN_COOKIE_NAME, {
      path: '/',
    });

    setIsIdle(false);
    setUser(undefined);
    setDroits([]);
    setUserPlanning([]);
    setCurrentPlanningId(-1);
    setCurrentVueId(null);
    axiosAgent.defaults.headers.common['X-Planning-Id'] = '';
  }, []);

  const hasPermission = useCallback((idDroit: number, niveauMinimum: number): boolean => {
    if (Number(user?.IdPersonnel) === -1) return true; // Super Admin

    const droit = droits.find(d => Number(d.idDroit) === Number(idDroit));
    if (!droit) return false;

    return Number(droit.idDroitNiveau) >= Number(niveauMinimum);
  }, [droits, user?.IdPersonnel]);

  const setLastVueForUser = async (idVue: number) => {
    setCurrentVueId(idVue);
    calendarConfigService.setLastVueForUser(idVue)
      .then(response => {
        if (response.success) {
          axiosAgent.defaults.headers.common['X-PlanningVue-Id'] = idVue;
        }
      })
      .catch(error => {
        console.error(`❌ Erreur lors de l'appel à l'API pour enregistrer la dernière vue :`, error);
      });
  };

  const checkEnvironment = async (): Promise<{ success: boolean; error?: string }> => {
    const host = window.location.host;

    if (process.env.NODE_ENV === 'development') return { success: true };

    const isCanonical = await authService.SchedulerIsURICannonical(host);

    if (isCanonical) {
      return { success: true };
    } else {
      Cookies.remove('client_mercure_url');
      Cookies.remove('client_api_url');
      localStorage.removeItem('client_logo_url');
      return { success: false };
    }
  };

  const resolveCompanyCode = async (codeEntreprise: string): Promise<{ error?: string; success: boolean }> => {
    try {
      const response = await authService.SchedulerGetAPI(
        process.env.NODE_ENV === 'development' ? 'gandara-scheduler.vercel.app' : codeEntreprise
      );

      if (!response) {
        return { error: "Impossible de récupérer les informations de l'entreprise. Veuillez vérifier l'adresse ou contacter le support.", success: false };
      }

      const resolvedEnvironment = await authService.resolveApiEnvironment(response);

      if (!resolvedEnvironment) {
        return { error: "Aucune URL d'API accessible. Vérifiez le réseau ou votre environnement.", success: false };
      }

      Cookies.set('client_api_url', resolvedEnvironment.apiUrl, {
        expires: 1 / 24,
        path: '/',
        sameSite: 'lax',
        secure: window.location.protocol === 'https:',
      });

      if (resolvedEnvironment.mercureUrl) {
        Cookies.set('client_mercure_url', resolvedEnvironment.mercureUrl, {
          expires: 1 / 24,
          path: '/',
          sameSite: 'lax',
          secure: window.location.protocol === 'https:',
        });
      } else {
        Cookies.remove('client_mercure_url');
      }

      if (resolvedEnvironment.logoClient) {
        localStorage.setItem('client_logo_url', resolvedEnvironment.logoClient);
      } else {
        localStorage.removeItem('client_logo_url');
      }

      return { success: true };
    } catch (error) {
      console.error("Erreur lors de la résolution du code entreprise :", error);
      return { error: "Erreur lors de la résolution du code entreprise. Veuillez vérifier l'adresse ou contacter le support.", success: false };
    }
  };

  // Vérification initiale de la session au chargement de l'application
  useEffect(() => {
    let isMounted = true;

    const checkAuth = async () => {
      if (localStorage.getItem(AUTH_STATE_KEY) !== 'true') {
        if (isMounted) {
          setUser(undefined);
          setIsLoading(false);
        }
        return;
      }

      if (Cookies.get(LOGIN_COOKIE_NAME) !== 'true') {
        const pageWasClosed = localStorage.getItem(PAGE_CLOSED_KEY) === 'true';
        localStorage.removeItem(PAGE_CLOSED_KEY);
        await logout(pageWasClosed ? undefined : 'inactive');
        if (isMounted) setIsLoading(false);
        return;
      }

      const clientApiUrl = Cookies.get('client_api_url');
      if (!clientApiUrl) {
        if (isMounted) {
          setUser(undefined);
          setIsLoading(false);
        }
        return;
      }

      try {
        // Si l'Access Token est expiré au rechargement, l'intercepteur Axios appellera /refresh automatiquement
        const response = await authService.me();
        if (!isMounted) return;

        const id = response.planning[0]?.IdPlanning || -1;
        if (id >= 0) {
          axiosAgent.defaults.headers.common['X-Planning-Id'] = id;
          setCurrentPlanningId(response.planning.length === 1 ? id : -1);
        }
        setUserPlanning(response.planning || []);
        setUser(response.user);
        setDroits(response.droits || []);
        setCurrentVueId(null);
        localStorage.setItem(AUTH_STATE_KEY, 'true');
      } catch {
        if (isMounted) {
          setUser(undefined);
          localStorage.removeItem(AUTH_STATE_KEY);
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    const check = async () => {
      try {
        const result = await checkEnvironment();
        if (!isMounted) return;

        if (result.success) {
          const host = window.location.host;
          const resolveResult = await resolveCompanyCode(host);

          if (!isMounted) return;

          if (resolveResult.success) {
            await checkAuth();
          } else {
            setIsLoading(false);
          }
        } else {
          setUser(undefined);
          localStorage.removeItem(AUTH_STATE_KEY);
          if (isMounted) setIsLoading(false);
        }
      } catch {
        if (isMounted) setIsLoading(false);
      }
    };

    check();

    const markPageClosed = () => {
      localStorage.setItem(PAGE_CLOSED_KEY, 'true');
    };

    window.addEventListener('pagehide', markPageClosed);

    return () => {
      isMounted = false;
      window.removeEventListener('pagehide', markPageClosed);
    };
  }, [logout]);

  // Gestion de l'inactivité (5 min -> voile flou Zzz, 30 min -> déconnexion) + expiration du Refresh Token
  useEffect(() => {
    const handleAuthExpired = () => {
      logout('expired');
    };
    window.addEventListener('auth:expired', handleAuthExpired);

    if (!isAuthenticated) {
      setIsIdle(false);
      return () => window.removeEventListener('auth:expired', handleAuthExpired);
    }

    let warningTimer: number;
    let logoutTimer: number;
    let lastActivity = Date.now();

    const resetTimers = () => {
      setIsIdle(false);
      window.clearTimeout(warningTimer);
      window.clearTimeout(logoutTimer);

      warningTimer = window.setTimeout(() => {
        setIsIdle(true);
      }, IDLE_WARNING_MS);

      logoutTimer = window.setTimeout(() => {
        logout('inactive');
      }, IDLE_LOGOUT_MS);
    };

    const handleUserActivity = () => {
      const now = Date.now();
      if (now - lastActivity > 500) {
        lastActivity = now;
        resetTimers();
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((event) => window.addEventListener(event, handleUserActivity, { passive: true }));

    resetTimers();

    return () => {
      window.removeEventListener('auth:expired', handleAuthExpired);
      events.forEach((event) => window.removeEventListener(event, handleUserActivity));
      window.clearTimeout(warningTimer);
      window.clearTimeout(logoutTimer);
    };
  }, [isAuthenticated, logout]);

  return (
    <AuthContext.Provider
      value={{
        user,
        droits,
        isAuthenticated,
        isLoading,
        login,
        logout,
        hasPermission,
        setUser,
        UserPlanning,
        currentPlanningId,
        setCurrentPlanningId,
        currentVueId,
        setCurrentVueId,
        setLastVueForUser,
        checkEnvironment,
        resolveCompanyCode,
      }}
    >
      {isLoading ? (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-ultra-light via-white to-primary-lighter">
          <Loader size="lg" />
        </div>
      ) : (
        <>
          <IdleOverlay isIdle={isIdle} onWakeUp={() => setIsIdle(false)} />
          {children}
        </>
      )}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth doit être utilisé à l'intérieur d'un AuthProvider");
  }
  return context;
};

export const useCurrentUser = (): User => {
  const { user } = useAuth();
  if (!user) throw new Error("useCurrentUser a été appelé mais l'utilisateur n'est pas connecté.");
  return user;
};