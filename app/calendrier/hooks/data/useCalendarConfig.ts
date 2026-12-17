/**
 * Hook personnalisé pour gérer les configurations du calendrier
 * Centralise toute la logique de configuration et de dimension
 */

import { useState, useCallback, useRef } from 'react';
import { CalendarConfig, User } from '@/app/calendrier';
import calendarConfigService from '@/app/service/calendarConfig.service';
import { useAuth } from '../utils/AuthContext';

interface UseCalendarConfigProps {
  user: User;
  idPlanning: number;
  setCurrentCalendarConfig: (config: CalendarConfig | null) => void;
}

export function useCalendarConfig({ user, idPlanning, setCurrentCalendarConfig }: UseCalendarConfigProps) {
  const { currentVueId } = useAuth();
    
  const [configs, setConfigs] = useState<CalendarConfig[]>([]);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<CalendarConfig | null>(null);
  const configsRequestRef = useRef<Promise<{ success: boolean; data: CalendarConfig[] }> | null>(null);

  const loadConfigs = useCallback(async () => {
    if (configsRequestRef.current) {
      return configsRequestRef.current;
    }

    const request = (async () => {
      const response = await calendarConfigService.getCalendarConfigsByUserId(
        user.IdPersonnel,
        idPlanning
      );

      if (response?.success && Array.isArray(response.data?.Configs)) {
        const loadedConfigs = response.data.Configs;
        setConfigs(loadedConfigs);
        setCurrentCalendarConfig(
          loadedConfigs.find(
            (config: { IdPlanningVue: number | null }) =>
              Number(config.IdPlanningVue) === Number(currentVueId)
          ) ||
            loadedConfigs[0] ||
            null
        );
        return { success: true, data: loadedConfigs };
      }

      setConfigs([]);
      return {
        success: false,
        data: [],
        message: response?.message || "Impossible de charger les vues du planning.",
      };
    })();

    configsRequestRef.current = request;
    try {
      return await request;
    } finally {
      if (configsRequestRef.current === request) {
        configsRequestRef.current = null;
      }
    }
  }, [currentVueId, idPlanning, setCurrentCalendarConfig, user.IdPersonnel]);


  const openConfigModal = useCallback(() => {
    setIsConfigModalOpen(true);
  }, []);



  const saveConfig = useCallback(async (config: { planningVue: CalendarConfig; filtrePerso: any, utilisateursAutorises: number[] },  type: 'create' | 'update'): Promise<{ success: boolean; message?: string }> => {
    if (type === 'create') {
      const response = await calendarConfigService.createCalendarConfig(config);
      //console.log('Create Config Response:', response);
      if (response?.success) {
        //console.log('Config created successfully:', response.data);
        setConfigs(prev => [...prev, response.data]);
        
        return {success: true};
      }else {
        console.error('Failed to create config:', response?.message);
        return {success: false, message: response?.message};
      }
    } else if (type === 'update') {
      const response = await calendarConfigService.updateCalendarConfig(config.planningVue.IdPlanningVue, config);
      if (response?.success && (response.data || response.message)) {
        const isCurrentConfig = Number(currentVueId) === Number(config.planningVue.IdPlanningVue);
        if (response.data) {
          setConfigs(prev => prev.map(c => c.IdPlanningVue === config.planningVue.IdPlanningVue ? response.data : c));
          if (isCurrentConfig) {
            setCurrentCalendarConfig(response.data);
          }
        } else {
          await loadConfigs();
        }
        if (isCurrentConfig) {
          setRefreshVersion(prev => prev + 1);
        }
        return {success: true};
      } else {
        console.error('Failed to update config:', response?.message);
        return {success: false, message: response?.message};
      }
      
    }

    return {success: false, message: "Type d'opération inconnu. Aucune configuration en cours de création ou d'édition."};
  }, [currentVueId, loadConfigs, setCurrentCalendarConfig, user.IdPersonnel]);


  const deleteConfig = useCallback(async (configId: number): Promise<{success: boolean, message?: string} | void> => {
    try {
      const response = await calendarConfigService.deleteCalendarConfig(configId);
      
      // On vérifie si la réponse existe et si l'erreur est 0
      if (response && response.success) {
        setConfigs(prev => prev.filter(c => c.IdPlanningVue !== configId));
      }
      
      // On retourne la réponse pour que la modale puisse lire le code erreur (0 ou 1)
      return response;
    } catch (error) {
      console.error("Erreur lors de l'appel API de suppression:", error);
      // On retourne une structure d'erreur cohérente en cas de crash réseau
      return { success: false, message: "Erreur de communication avec le serveur." };
    }
  }, []);



  return {
    isConfigModalOpen,
    editingConfig,
    configs, setConfigs, refreshVersion,
    openConfigModal,
    saveConfig,
    deleteConfig,
    setIsConfigModalOpen,
    setEditingConfig,
    loadConfigs,
  };
}
