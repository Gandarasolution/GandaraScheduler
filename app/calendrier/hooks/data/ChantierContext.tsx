"use client";

import React, { createContext, useContext, useState, useCallback, useEffect, useRef, useMemo } from 'react';
import calendarConfigService from '@/app/service/calendarConfig.service';
import ressourceService from '@/app/service/ressource.service';
import { ChantierView, normalizeChantierView } from '../../components/Table/ChantierViewsControl';
import { ActiveFilters, FilterType } from '../../utils/searchAndFilterUtils';
import { useAuth, useCurrentUser } from '../utils/AuthContext';
import { useCalendarView } from '../index';
import configService from '@/app/service/parametre.service';
import parametreService from '@/app/service/parametre.service';

interface ChantierContextType {
  // Vues & Colonnes
  chantierColumns: string[] | null;
  chantierViewId: string | null;
  chantierViews: ChantierView[];
  setChantierViews: React.Dispatch<React.SetStateAction<ChantierView[]>>;
  chantierViewsLoading: boolean;
  keyOfFilter: { [key: string]: { label: string; type: FilterType; badgeColors?: Record<string, string> } };
  
  // Actions Vues & Filtres
  loadChantierViews: (appliedFilters?: ActiveFilters) => Promise<void>;
  saveChantierFilters: (filters: ActiveFilters) => Promise<boolean>;
  applyChantierFilters: (filters: ActiveFilters) => void;
  handleChantierViewChange: (view: ChantierView | null, onSuccessRefresh?: () => void) => void;
  getChantierPaginatedData: (limit?: number, pageNum?: number, timeoutMs?: number) => Promise<any> | undefined;
  
  // Gestion événements Mercure
  handleChantierMercureEvent: (action: string, data: any) => boolean;

  // Temps Journalier
  tempsJournalier: string | number;
  canEditTempsJournalier: boolean;
  isLoadingTempsJournalier: boolean;
  isSavingTempsJournalier: boolean;
  loadTempsJournalier: () => Promise<void>;
  saveTempsJournalier: (newValue: string | number) => Promise<boolean>;
}

const ChantierContext = createContext<ChantierContextType | undefined>(undefined);

export function ChantierProvider({
  children,
  onNotification,
  onTableRefresh,
}: {
  children: React.ReactNode;
  onNotification: (msg: string | null) => void;
  onTableRefresh?: () => void;
}) {
  const { hasPermission, currentPlanningId } = useAuth();
  const user = useCurrentUser();
  const { viewType, searchInput, activeFilters, setActiveFilters } = useCalendarView();

  // --- ÉTATS VUES CHANTIER ---
  const [chantierColumns, setChantierColumns] = useState<string[] | null>(null);
  const [chantierViewId, setChantierViewId] = useState<string | null>(null);
  const [chantierViews, setChantierViews] = useState<ChantierView[]>([]);
  const [chantierViewsLoading, setChantierViewsLoading] = useState(false);
  const activeFiltersRef = useRef<ActiveFilters>({});

  // --- ÉTATS TEMPS JOURNALIER ---
  const [tempsJournalier, setTempsJournalier] = useState<string | number>('');
  const [isLoadingTempsJournalier, setIsLoadingTempsJournalier] = useState(false);
  const [isSavingTempsJournalier, setIsSavingTempsJournalier] = useState(false);

  const canEditTempsJournalier = useMemo(() => hasPermission(235, 3), [hasPermission]);

  useEffect(() => {
    activeFiltersRef.current = activeFilters;
  }, [activeFilters]);

  const keyOfFilter = useMemo((): { [key: string]: { label: string; type: FilterType; badgeColors?: Record<string, string> } } => ({
    etat: {
      label: 'État',
      type: 'badge' as FilterType,
      badgeColors: {},
    },
    chargeAffaire: { label: "Chargé d'Affaires", type: 'combobox' as FilterType },
    chefChantier: { label: 'Chef de Chantier', type: 'combobox' as FilterType },
  }), []);

  // --- CHARGEMENT DES VUES ---
  const loadChantierViews = useCallback(async (appliedFilters?: ActiveFilters) => {
    if (viewType !== 'chantier-table' || !user?.IdPersonnel || currentPlanningId <= 0) return;

    setChantierViewsLoading(true);
    try {
      const response = await calendarConfigService.getChantierViewsByUserId(user.IdPersonnel);
      if (response?.success === false) {
        throw new Error(response.message || 'Impossible de charger les vues chantier.');
      }

      const payload = response?.data ?? response;
      const rawViews = Array.isArray(payload) ? payload : payload?.vues ?? payload?.Vues ?? [];
      const loadedViews = rawViews.map((view: any) => normalizeChantierView(view));
      if (!loadedViews.length) {
        throw new Error('Aucune vue chantier disponible.');
      }

      const hasFilters = Boolean(payload?.hasFiltres ?? payload?.HasFiltres);
      let selectedView = loadedViews[0];

      const rep = await calendarConfigService.getLastChantierView();
      if (rep?.success === false) {
        throw new Error(rep.message || 'Impossible de charger la dernière vue chantier.');
      } else if (!rep?.data || (!rep.data.IdPlanningVue && !rep.data.IdPlanningChantierVue)) {
        console.warn('Aucune vue chantier trouvée pour l’utilisateur. Chargement de la première vue disponible.');
        setChantierViewId(selectedView.id ? String(selectedView.id) : null);
      } else {
        const lastViewId = rep.data.IdPlanningVue ?? rep.data.IdPlanningChantierVue;
        selectedView = loadedViews.find((v: any) => String(v.id) === String(lastViewId)) || selectedView;
        setChantierViewId(hasFilters ? 'ephemeral' : String(lastViewId));
      }

      const initialView = hasFilters
        ? {
            ...selectedView,
            id: 'ephemeral',
            sourceViewId: selectedView.id,
            name: `Vue éphémère(${selectedView.name})`,
            isEphemeral: true,
            filters: appliedFilters ?? activeFiltersRef.current,
          }
        : selectedView;

      setChantierViews(hasFilters ? [initialView, ...loadedViews] : loadedViews);
      setChantierColumns(initialView.columns);

      if (appliedFilters) {
        setActiveFilters(hasFilters ? appliedFilters : {});
      } else if (!hasFilters) {
        setActiveFilters(selectedView.filters);
      }
    } catch (error) {
      console.error('Impossible de charger les vues chantier.', error);
      onNotification(error instanceof Error ? error.message : 'Impossible de charger les vues chantier.');
    } finally {
      setChantierViewsLoading(false);
    }
  }, [currentPlanningId, user?.IdPersonnel, setActiveFilters, viewType, onNotification]);

  // --- SAUVEGARDE & APPLICATION DES FILTRES ---
  const saveChantierFilters = useCallback(async (filters: ActiveFilters): Promise<boolean> => {
    try {
      const response = await ressourceService.saveFilterOptions(viewType, filters);
      if (response?.success === false) {
        console.error('Impossible de sauvegarder les filtres utilisateur.', response.message);
        return false;
      }
      await loadChantierViews(filters);
      return true;
    } catch (error) {
      console.error('Impossible de sauvegarder les filtres utilisateur.', error);
      return false;
    }
  }, [loadChantierViews, viewType]);

  const applyChantierFilters = useCallback((filters: ActiveFilters) => {
    activeFiltersRef.current = filters;
    setActiveFilters(filters);
  }, [setActiveFilters]);

  // --- CHANGEMENT DE VUE ---
  const handleChantierViewChange = useCallback((view: ChantierView | null, onSuccessRefresh?: () => void) => {
    setChantierColumns(view?.columns || null);
    const actualView = chantierViews.find((v) => String(v.id) === String(chantierViewId));

    setChantierViews((prevViews) =>
      prevViews.map((v) =>
        v.isEphemeral
          ? { ...v, columns: view?.columns || [], name: `Vue éphémère(${view?.name})` }
          : v
      )
    );

    if (!actualView?.isEphemeral) {
      setChantierViewId(view?.id ? String(view.id) : null);
    }

    onSuccessRefresh?.();
  }, [chantierViewId, chantierViews]);

  // --- RECHERCHE PAGINÉE DES CHANTIERS ---
  const getChantierPaginatedData = useCallback((limit: number = 20, pageNum: number = 1, timeoutMs: number = 15000) => {
    if (!hasPermission(232, 2)) return undefined;
    const view = chantierViews.find((v) => String(v.id) === String(chantierViewId));
    const targetViewId = Number(view?.sourceViewId ?? view?.id);

    return ressourceService.getRessourcesProjet(
      limit,
      pageNum,
      searchInput,
      'chantier-table',
      activeFilters,
      targetViewId,
      timeoutMs
    );
  }, [chantierViews, chantierViewId, searchInput, activeFilters, hasPermission]);

  // --- GESTION MERCURE POUR LES VUES CHANTIER ---
  const handleChantierMercureEvent = useCallback((action: string, data: any): boolean => {
    switch (action) {
      case 'CREATE_CHANTIER_VUE': {
        const payload = data?.vue ?? data?.data ?? data;
        const createdView = normalizeChantierView(payload);
        if (!createdView.id || createdView.id === 'undefined') return true;
        setChantierViews((prev) =>
          prev.some((view) => view.id === createdView.id) ? prev : [...prev, createdView]
        );
        return true;
      }

      case 'SET_CHANTIER_VUE': {
        const payload = data?.vue ?? data?.data ?? data;
        const updatedView = normalizeChantierView(payload);
        if (!updatedView.id || updatedView.id === 'undefined') return true;
        setChantierViews((prev) =>
          prev.map((view) => {
            if (view.id !== updatedView.id) return view;
            return {
              ...view,
              ...updatedView,
              columns: updatedView.columns.length ? updatedView.columns : view.columns,
              filters: Object.keys(updatedView.filters).length ? updatedView.filters : view.filters,
            };
          })
        );
        setChantierColumns((prev) =>
          String(chantierViewId) === updatedView.id
            ? (updatedView.columns.length ? updatedView.columns : prev)
            : prev
        );
        return true;
      }

      case 'DELETE_CHANTIER_VUE': {
        const payload = data?.vue ?? data?.data ?? data;
        const deletedViewId = String(payload?.id ?? payload?.IdPlanningVue ?? payload?.IdPlanningChantierVue);
        setChantierViews((prev) => {
          const remaining = prev.filter((view) => String(view.id) !== deletedViewId);
          if (String(chantierViewId) === deletedViewId) {
            if (remaining.length > 0) {
              setChantierViewId(String(remaining[0].id));
              setChantierColumns(remaining[0].columns);
            } else {
              setChantierViewId(null);
              setChantierColumns(null);
            }
          }
          return remaining;
        });
        return true;
      }

      default:
        return false;
    }
  }, [chantierViewId]);

  // --- API : RÉCUPÉRER LE TEMPS JOURNALIER ---
  const loadTempsJournalier = useCallback(async () => {
    if (viewType !== 'chantier-table' || currentPlanningId <= 0) return;

    setIsLoadingTempsJournalier(true);
    try {
      const response = await parametreService.getTempsJournalier();
      if (response?.success !== false) {
        const val = response?.data?.tempsJournalier ?? response?.data ?? '';
        const resolvedVal = Array.isArray(val) ? val[0]?.valeurParametre : (val?.valeurParametre ?? val);
        setTempsJournalier(resolvedVal ?? '');
      }
    } catch (error) {
      console.error('Erreur lors de la récupération du temps journalier :', error);
    } finally {
      setIsLoadingTempsJournalier(false);
    }
  }, [viewType, currentPlanningId]);

  // --- API : MODIFIER LE TEMPS JOURNALIER ---
  const saveTempsJournalier = useCallback(async (newValue: string | number): Promise<boolean> => {
    if (!canEditTempsJournalier) return false;

    setIsSavingTempsJournalier(true);
    try {
      const response = await configService.updateTempsJournalier(newValue);
      if (response?.success === false) {
        onNotification(response.message || 'Impossible de modifier le temps journalier.');
        return false;
      }
      setTempsJournalier(newValue);
      onTableRefresh?.();
      return true;
    } catch (error) {
      console.error('Erreur lors de la mise à jour du temps journalier :', error);
      onNotification('Erreur lors de la mise à jour du temps journalier.');
      return false;
    } finally {
      setIsSavingTempsJournalier(false);
    }
  }, [canEditTempsJournalier, onNotification, onTableRefresh]);

  // Chargement automatique à l'ouverture de la vue chantier
  useEffect(() => {
    if (viewType === 'chantier-table') {
      void loadChantierViews();
      void loadTempsJournalier();
    }
  }, [viewType, loadChantierViews, loadTempsJournalier]);

  return (
    <ChantierContext.Provider
      value={{
        chantierColumns,
        chantierViewId,
        chantierViews,
        setChantierViews,
        chantierViewsLoading,
        keyOfFilter,
        loadChantierViews,
        saveChantierFilters,
        applyChantierFilters,
        handleChantierViewChange,
        getChantierPaginatedData,
        handleChantierMercureEvent,
        tempsJournalier,
        canEditTempsJournalier,
        isLoadingTempsJournalier,
        isSavingTempsJournalier,
        loadTempsJournalier,
        saveTempsJournalier,
      }}
    >
      {children}
    </ChantierContext.Provider>
  );
}

export function useChantierContext() {
  const context = useContext(ChantierContext);
  if (!context) {
    throw new Error('useChantierContext doit être utilisé à l’intérieur d’un ChantierProvider');
  }
  return context;
}