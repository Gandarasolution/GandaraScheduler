import { useEffect, useRef } from 'react';
import Cookies from 'js-cookie';
import { useCurrentUser } from './AuthContext'; 
import { MERCURE_TOPIC } from '../..';

export const useMercureSync = (
  planningId: number | null, 
  onEventReceived: (action: string, data: any) => void,
  setNotification: (message: string) => void
) => {
  const user = useCurrentUser();
  const callbacksRef = useRef({ onEventReceived, setNotification, userId: user.IdPersonnel });
  callbacksRef.current = { onEventReceived, setNotification, userId: user.IdPersonnel };

  useEffect(() => {
    if (planningId === null || planningId <= 0) return;

    const mercureBaseUrl = Cookies.get('client_mercure_url');
    if (!mercureBaseUrl) {
      console.warn('Aucune URL Mercure disponible pour le client.');
      return;
    }

    
    const mercureHubUrl = `${mercureBaseUrl.replace(/\/$/, '')}/.well-known/mercure?topic=${MERCURE_TOPIC}`;

    const eventSource = new EventSource(mercureHubUrl, {
      withCredentials: true
    });

    // 4. On écoute les messages entrants
    eventSource.onmessage = (event) => {
      //console.log("📡 SIGNAL BRUT REÇU DE MERCURE :", event.data);
      try {
        const payload = JSON.parse(event.data);

        const callbacks = callbacksRef.current;
        if (Number(payload.updatedBy) === Number(callbacks.userId)) {
          return;
        }

        // 5. On transmet l'action au composant parent (le Calendrier)
        callbacks.onEventReceived(payload.action, payload.data);

      } catch (error) {
        console.error("Erreur lors de la lecture du message Mercure", error);
      }
    };

    eventSource.onerror = (error) => {
      if (eventSource.readyState === 0) {
        console.info("🔌 Connexion à Mercure interrompue. Tentative de reconnexion...");
      }
      else {
        callbacksRef.current.setNotification("Erreur de connexion à Mercure. Veuillez vérifier votre connexion ou réessayer plus tard.");
        console.error("Erreur de connexion à Mercure", error);
      }
    };

    eventSource.onopen = () => {
        //console.log("✅ Connecté à Mercure avec succès ! Le serveur a accepté le cookie.");
    };

    return () => {
      eventSource.close();
    };
    
  }, [planningId]);
};