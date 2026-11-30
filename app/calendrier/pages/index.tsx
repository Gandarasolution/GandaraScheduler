/**
 * @fileoverview Page principale du calendrier Gandara Scheduler
 * * Point d'entrée de l'application.
 * Ce composant agit comme un "Orchestrateur" :
 * 1. Il initialise les Hooks de logique métier (Data, Time, Interaction, Logic).
 * 2. Il connecte ces hooks aux composants UI (Header, Grid, Modals).
 * 3. Il ne contient AUCUNE logique métier complexe (tout est délégué).
 * * @author Gandara Solutions
 * @version 2.1.0 (Responsive Mobile/Tablet/Desktop Matrix)
 */

"use client";

import '../styles/custom.scss';
import React, { useEffect, useRef, useMemo, useCallback, lazy, Suspense, useState } from "react";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import { endOfMonth, format, startOfMonth } from "date-fns";

// --- COMPOSANTS UI (Eager loading pour éviter le flash) ---
import { 
  RightClickComponent, 
  NotificationsPanel, 
  AlertModal, 
  SearchOverlay, 
  CalendarHeader, 
  CalendarModals, 
  TransferPlanningModal, 
  DraggableSource, 
  Loader,
  PlanningErrorState
} from '@/app/calendrier/components';
import type { SearchableItem } from '@/app/calendrier/components/modals/SearchOverlay';
import { getTableStructure } from '../components/Table/tableConfig';
import {
  ChantierView,
  normalizeChantierView,
} from '../components/Table/ChantierViewsControl';
import type { ChantierViewsControlProps } from '../components/Table/ChantierViewsControl';


// --- COMPOSANTS UI AVEC CODE SPLITTING ---
const CalendarGrid = lazy(() => import('@/app/calendrier/components').then(mod => ({ default: mod.CalendarGrid })));
const DataTableFrame = lazy(() => import('@/app/calendrier/components').then(mod => ({ default: mod.DataTableFrame })));

// --- CUSTOM HOOKS ---
import { 
  useCalendarView, 
  useTimeline, 
  useDataLayer, 
  useAppointmentLogic, 
  useInteraction, 
  useNotifications
 } from "@/app/calendrier/hooks";
import type { MobileCalendarState } from '../components/Calendar/MobileCalendar/MobileCalendar';

import { useTheme } from '../utils/themeManager';

// --- CONTEXTES & SERVICES ---
import employeeService from '@/app/service/employee.service';
import evenementService from '@/app/service/evenement.service';
import ressourceService from '@/app/service/ressource.service';
import calendarConfigService from '@/app/service/calendarConfig.service';

// --- UTILITAIRES ---
import { createSearchAndFilterUtils, FilterType, ActiveFilters } from "../utils/searchAndFilterUtils";
import { Appointment, User, Item } from '../types';
import type { ImageType, Notification } from '../types';
import { useAuth, useCurrentUser } from '../hooks/utils/AuthContext';
import { useMercureSync } from '../hooks/utils/useMercureSync';
import TopNotification from '../components/ui/TopNotification';
import { DayTypesProvider, useDayTypesContext } from '../hooks/data/dayTypesContext';
import { axiosAgent } from '@/app/service/axios.service';
import { DataLayerProvider } from '../hooks/data/DataLayerContext';


/**
 * Composant wrapper pour éviter les erreurs d'hydratation Next.js
 * sur les composants utilisant `window` ou `localStorage`.
 */
function NoSSR({ children }: { children: React.ReactNode }) {
  const [hasMounted, setHasMounted] = React.useState(false);
  useEffect(() => setHasMounted(true), []);
  if (!hasMounted) return null;
  return <>{children}</>;
}

export default function HomePage({
  isMobile,
  isTablet,
}: {
  isMobile: boolean;
  isTablet: boolean;
}) {
  const { hasPermission } = useAuth();
  const [globalEmployees, setGlobalEmployees] = useState<User[]>([]);
  const [lockNotification, setLockNotification] = useState<string | null>(null);

  // Calcul de effectiveIsMobile (remonté ici pour le passer au Provider)
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );

  useEffect(() => {
    const updateOrientation = () => setIsPortrait(window.innerHeight > window.innerWidth);
    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

  const hasDesktopPermission = useMemo(() => Boolean(hasPermission(229, 3)), [hasPermission]);

  const effectiveIsMobile = useMemo(() => {
    if (isMobile) return true;
    if (isTablet) return isPortrait ? true : !hasDesktopPermission;
    return !hasDesktopPermission;
  }, [isMobile, isTablet, isPortrait, hasDesktopPermission]);

  return (
    <DataLayerProvider
      globalEmployees={globalEmployees}
      setGlobalEmployees={setGlobalEmployees}
      setNotification={setLockNotification}
      isMobile={effectiveIsMobile}
      onError={setLockNotification}
    >
      <HomePageContent
        effectiveIsMobile={effectiveIsMobile}
        globalEmployees={globalEmployees}
        setGlobalEmployees={setGlobalEmployees}
        lockNotification={lockNotification}
        setLockNotification={setLockNotification}
      />
    </DataLayerProvider>
  );
}


function HomePageContent({
    effectiveIsMobile,
    globalEmployees,
    setGlobalEmployees,
    lockNotification,
    setLockNotification,
}: {
    effectiveIsMobile: boolean;
    globalEmployees: User[];
    setGlobalEmployees: React.Dispatch<React.SetStateAction<User[]>>;
    lockNotification: string | null;
    setLockNotification: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  const { hasPermission, currentPlanningId, logout, currentVueId, setCurrentVueId } = useAuth();

  const { nonWorkingDates, loadNonWorkingDates, setNonWorkingDates } = useDayTypesContext();

  const dataLayer = useDataLayer();
  
  const user = useCurrentUser();

  const { 
    isDisplayWeekend,
    setIsDisplayWeekend,
    includeWeekend,
    setIncludeWeekend,
    isExpanded,
    setIsExpanded,
    isFullDay,
    setIsFullDay,
    respectNonWorkingDays,
    setRespectNonWorkingDays,
    tagPlacement,
    setTagPlacement,
    overlapDisplayMode,
    setOverlapDisplayMode,
    getParametres,

    mobileAppointmentDisplay,
    mobileAppointmentFieldOptions,
    mobileAppointmentSettingsLoading,
    loadMobileAppointmentSettings,
    handleSaveMobileAppointmentDisplay,

    viewType,
    setViewType,
    isViewDropdownOpen,
    setIsViewDropdownOpen,
    viewDropdownRef,

    
    isFilterModalOpen,
    setIsFilterModalOpen,
    isSearchOverlayOpen,
    setIsSearchOverlayOpen,
    activeFilters,
    setActiveFilters,
    selectedDate,
    setSelectedDate,
    lastPositionEmployeeId,
    setLastPositionEmployeeId,
    handleCalendarPositionChange,
    lastPositionLoaded,
    modalInfo,
    setModalInfo,
    isNotificationsPanelOpen,
    setIsNotificationsPanelOpen,
    searchInput,
    setSearchInput,
    dimensionSearchInput,
    setDimensionsSearchInput,

    calendarConfigHook,
    currentCalendarConfig,
    onCalendarConfigChange,
    availableConfigs,
    setAvailableConfigs,
    loadConfigs,
    constants,
} = useCalendarView();
  
  const [loadCalendar, setLoadCalendar] = useState(true); 
  const [lastMercureEvent, setLastMercureEvent] = useState<{ action: string; data: any } | null>(null);
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showAppointmentForm, setShowAppointmentForm] = useState(false);


  const [tableRefreshVersion, setTableRefreshVersion] = useState(0);
  const [chantierColumns, setChantierColumns] = useState<string[] | null>(null);
  const [chantierViewId, setChantierViewId] = useState<string | null>(null);
  const [chantierViews, setChantierViews] = useState<ChantierView[]>([]);
  const [chantierViewsLoading, setChantierViewsLoading] = useState(false);
  const activeFiltersRef = useRef<ActiveFilters>({});


  const [transferEmployee, setTransferEmployee] = useState<User | null>(null);
  
  

  // 1. SERVICES GLOBAUX
  const { theme, setTheme } = useTheme();
  const notifications = useNotifications(setLockNotification);

  useEffect(() => {
    if (!user?.IdPersonnel) return;
    void notifications.loadNotifications();
  }, [notifications.loadNotifications]);

  // État pour la confirmation de suppression de rubrique
  const [deleteConfirmData, setDeleteConfirmData] = useState<{ item: Item, isUsedInPlanning: boolean, isActive: boolean } | null>(null);
  const [, setEmployeesVersion] = useState(0);
  const hasInitializedPlanningRef = useRef(false);
  const hasInitializedTeamsRef = useRef(false);
  const hasInitializedEmployeesRef = useRef(false);
  const loadedYearsRef = useRef(new Map<number, Set<number>>());
  const loadingYearsRef = useRef(new Map<number, Set<number>>());
  const isFirstRenderRef = useRef(true);
  const [errorPlanning, setErrorPlanning] = useState<{
    code?: string | number;
    message: string;
  } | null>(null);


  // Réinitialise l'initialisation du planning lors d'un basculement mobile <-> desktop (ex: rotation tablette)
  const prevEffectiveIsMobileRef = useRef(effectiveIsMobile);
  useEffect(() => {
    if (prevEffectiveIsMobileRef.current !== effectiveIsMobile) {
      prevEffectiveIsMobileRef.current = effectiveIsMobile;
      hasInitializedPlanningRef.current = false;
      hasInitializedTeamsRef.current = false;
      setLoadCalendar(true);
    }
  }, [effectiveIsMobile]);


  // 4. LOGIQUE TEMPORELLE (Scroll, Dates)
  const timeline = useTimeline({
    isDisplayWeekend: isDisplayWeekend,
    selectedDate: selectedDate,
    setSelectedDate: setSelectedDate,
    isLoading: dataLayer.isLoading,
    setIsLoading: dataLayer.setIsLoading,
  });

  const lastPositionNavigationRef = useRef<string | null>(null);
  useEffect(() => {
    if (!lastPositionLoaded || currentPlanningId <= 0) return;
    const navigationKey = `${currentPlanningId}-${lastPositionLoaded}`;
    if (lastPositionNavigationRef.current === navigationKey) return;
    lastPositionNavigationRef.current = navigationKey;
    timeline.goToDate(selectedDate);
  }, [currentPlanningId, timeline.goToDate, lastPositionLoaded]);

  // 5. LOGIQUE MÉTIER (CRUD, Règles de gestion, Historique)
  const timelineState = useMemo(() => ({
    isFullDay: isFullDay, 
    isDisplayWeekend: isDisplayWeekend,
    includeWeekend: includeWeekend,
    respectNonWorkingDays: respectNonWorkingDays,
    nonWorkingDates: nonWorkingDates
  }), [isFullDay, isDisplayWeekend, includeWeekend, respectNonWorkingDays, nonWorkingDates]);

  const appointmentLogic = useAppointmentLogic({
    employees: globalEmployees,
    appointmentsRef: dataLayer.appointmentsRef,
    eventsRef: dataLayer.itemsRef,
    timelineState,
    onUpdate: dataLayer.refreshData, // Callback pour rafraichir l'UI après modification des Refs
    setIsSearchOverlayOpen: setIsSearchOverlayOpen,
    setDimensionsSearchInput: setDimensionsSearchInput,
    onLockedError: setLockNotification,
    api: {
      updateEvenementAndRessource: evenementService.updateEvenementAndRessource,
      createEvenement: evenementService.createEvenement,
      updateEvenement: evenementService.updateEvenement,
      deleteEvenement: evenementService.deleteEvenement,
      deleteEvenements: evenementService.deleteEvenements,
      divideEvenement: evenementService.divideEvenement,
      repeatEvenement: evenementService.repeatEvenement,
      unlockEvenement: evenementService.unlockEvenement,
      lockEvenement: evenementService.lockQuickEvenement,
      addImage: dataLayer.addImage,
    },
  });


  
  // 6. INTERACTIONS UTILISATEUR (Clic droit, Clavier, Copier/Coller)
  const interaction = useInteraction({
    selectedAppointment: appointmentLogic.selectedAppointment,
    setSelectedAppointment: appointmentLogic.setSelectedAppointment,
    selectedCell: appointmentLogic.selectedCell,
    setSelectedCell: appointmentLogic.setSelectedCell,
    setSelectedEmployee: appointmentLogic.setSelectedEmployee,
    initialTeams: dataLayer.initialTeams,
    updateEmployeeGroup: dataLayer.updateEmployeeTeam,
    copyAppointment: appointmentLogic.copyAppointmentToClipboard,
    pasteAppointment: appointmentLogic.pasteAppointment,
    undoAction: appointmentLogic.undoLastAction,
    canUndo: appointmentLogic.canUndo,
    deleteAction: appointmentLogic.handleDeleteAppointmentConfirm,
    openSearch: () => setIsSearchOverlayOpen(true),
    handleOpenEditModal: appointmentLogic.handleOpenEditModal,
    handleRepeat: () => appointmentLogic.setRepeatData({
      numberCount: 1,       // "Tous les 1..."
      repeatCount: 1,       // "1 fois" (par défaut)
      repeatInterval: 'day', // "...jours"
      endDate: null,        // Pas de date de fin par défaut
    }),
    handleExtend: () => appointmentLogic.setExtendData(appointmentLogic.selectedAppointment?.FinPlanningEvenement || Date.now()),
    handleDivide: (appointment) => appointmentLogic.handleDivideConfirm(appointment),
    
    // Constantes pour calculs d'interaction
    isFullDay: isFullDay,
    DAY_INTERVALS: constants.intervals,
    HALF_DAY_INTERVALS: constants.intervals,
    viewType: viewType,
    addImage: dataLayer.addImage,

    setIsViewDropdownOpen: setIsViewDropdownOpen

  });  

  const handleCellDoubleClick = useCallback(() => {
    setIsSearchOverlayOpen(true);
  }, [setIsSearchOverlayOpen]);

  const handleTableRowClick = useCallback((item: any) => {
    if (viewType === 'employee-table') return;

    if (item.Type === 'Projet' && !hasPermission(232, 3)) return;
    if (item.Type === 'Paie' && !hasPermission(231, 3)) return;
    if (item.Type === 'Rubrique Perso' && !hasPermission(233, 3)) return;

    const resourceId = Number(item.IdPlanningRessource);
    if (!Number.isFinite(resourceId)) return;

    dataLayer.itemsRef.current[resourceId] = {
      ...item,
      IdPlanningRessource: resourceId,
    };

    const now = Date.now();
    appointmentLogic.handleOpenEditModal({
      IdPlanningEvenement: 0,
      AnnotationPlanningEvenement: '',
      IdPlanningRessource: resourceId,
      DebutPlanningEvenement: now,
      FinPlanningEvenement: now,
      IdEmploye: Number(item.IdEmploye) || 0,
      isLocked: false,
    });
  }, [appointmentLogic.handleOpenEditModal, dataLayer.itemsRef, viewType]);


  

  const handleSearchOverlayItemAction = useCallback((item: SearchableItem) => {
    if (effectiveIsMobile) {
      // Vérifier les permissions selon le type d'événement
      const canCreate = (item.Type === 'Projet' && hasPermission(231, 3)) || 
                        (item.Type === 'Paie' && hasPermission(232, 3)) || 
                        (item.Type === 'Rubrique Perso' && hasPermission(233, 3));
      
      if (!canCreate) {
        return;
      }
      
      setSelectedItem(item as unknown as Item);
      setShowSearchModal(false);
      setShowAppointmentForm(true);
      return;
    }
    if (!appointmentLogic.selectedCell) {
      return;
    }
    
    appointmentLogic.handleSearchItemAction(item as unknown as Item);
  }, [appointmentLogic.selectedCell, appointmentLogic.handleSearchItemAction, effectiveIsMobile, hasPermission]);

  const searchOverlayItems = useCallback(async (query: string): Promise<{ success: boolean; data: SearchableItem[]; message?: string }> => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      return { success: true, data: [] };
    }

    const response = await ressourceService.searchRessources(trimmedQuery, [], 20);
    if (response?.success === false || !Array.isArray(response.data)) {
      return { success: false, data: [], message: 'Erreur lors de la recherche. Veuillez réessayer.' };
    }

    const data = (response.data as Item[])
      .filter((item) => {
        if ('Actif' in item) {
          return item.Actif !== false && item.Actif !== null;
        }
        return true;
      })
      .map((item) => ({
        ...item,
        id: item.IdPlanningRessource,
        label: item.LibellePlanningRessource,
      }));
    
    return { success: true, data };
  }, []);

  const handleOpenMobileAppointment = useCallback(() => {
    setShowSearchModal(true);
  }, []);

  const handleSelectMobileItem = useCallback((item: Item) => {
    const canCreate = (item.Type === 'Projet' && hasPermission(232, 3)) ||
      (item.Type === 'Paie' && hasPermission(231, 3)) ||
      (item.Type === 'Rubrique Perso' && hasPermission(233, 3));
    if (!canCreate) return;
    setSelectedItem(item);
    setShowSearchModal(false);
    setShowAppointmentForm(true);
  }, [hasPermission]);

  const handleSaveMobileAppointment = useCallback(async (
    appointment: Appointment,
    item: Item,
    includeAllNonWorkingDays: boolean
  ) => {
    const result = await appointmentLogic.handleSaveAppointment(
      appointment,
      item,
      includeAllNonWorkingDays,
      appointment.IdPlanningEvenement <= 0 ? 'create' : 'update'
    );
    if (result.success) {
      setShowAppointmentForm(false);
      setSelectedItem(null);
    }
    return result;
  }, [appointmentLogic.handleSaveAppointment]);

  
  const mobileState: MobileCalendarState = {
    selectedDate: new Date(selectedDate),
    setSelectedDate: (date) => setSelectedDate(date.getTime()),
    notifications: notifications.notifications as Notification[],
    selectedItem: selectedItem,
    setSelectedItem: setSelectedItem,
    showAppointmentForm: showAppointmentForm,
    setShowAppointmentForm: setShowAppointmentForm,
    unreadCount: notifications.unreadCount,
    markAsRead: notifications.markAsRead,
    logout,
    handleOpenAddAppointment: handleOpenMobileAppointment,
    searchOverlayItems,
    handleSelectItem: handleSelectMobileItem,
    handleSaveAppointment: handleSaveMobileAppointment,
    onLoadAppointmentsInRange: dataLayer.loadAppointmentsInRange,
    onAddAppointment: appointmentLogic.handleSaveAppointment,
  };

  // --- FONCTIONS DE RECHERCHE PAGINÉE (Mémorisées pour éviter les re-rendus inutiles) ---
  const handlePaginatedSearch = useCallback(( limit: number = 20, pageNum: number = 1, timeoutMs: number = 15000) => {    
    return viewType === 'chantier-table' && hasPermission(232, 2)
      ? ressourceService.getRessourcesProjet(
          limit, 
          pageNum, 
          searchInput, 
          viewType, 
          activeFilters, 
          Number((() => {
            const view = chantierViews.find(
              (v) => String(v.id) === String(chantierViewId)
            );
            return view?.sourceViewId ?? view?.id;
          })()), 
          timeoutMs
        )
      : viewType === 'employee-table' && hasPermission(234, 2) 
        ? (employeeService.getEmployeesPag as any)(limit, pageNum, searchInput, activeFilters, timeoutMs) 
        : viewType === 'manual-event-table' && hasPermission(232, 2) 
          ? (ressourceService.getManualEvents as any)(limit, pageNum, searchInput, activeFilters, timeoutMs) 
          : viewType === 'paie-table' && hasPermission(231, 2) 
            ? (ressourceService.getRubriquePaie as any)(limit, pageNum, searchInput, activeFilters, timeoutMs) 
            : undefined;
  }, [chantierViewId, viewType, searchInput, activeFilters]);

  const handleTransferEmployee = useCallback((employee: User) => {
    setTransferEmployee(employee);
  }, []);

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
      }
      else if (!rep?.data && (!rep.data.IdPlanningVue || !rep.data.IdPlanningChantierVue)) {
        console.warn('Aucune vue chantier trouvée pour l’utilisateur. Chargement de la première vue disponible.');
      }
      else if (rep?.data && (rep.data.IdPlanningVue || rep.data.IdPlanningChantierVue)) {
        const lastViewId = rep.data.IdPlanningVue ?? rep.data.IdPlanningChantierVue;
        selectedView = loadedViews.find((v: any) => String(v.id) === String(lastViewId)) || selectedView;
        setChantierViewId(hasFilters ? `ephemeral` : String(lastViewId));
      } else {
        setChantierViewId(selectedView.id ? String(selectedView.id) : null);
      }


      const initialView = hasFilters
        ? {
          ...selectedView,
          id: `ephemeral`,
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
      setLockNotification(error instanceof Error ? error.message : 'Impossible de charger les vues chantier.');
    } finally {
      setChantierViewsLoading(false);
    }
  }, [currentPlanningId, user?.IdPersonnel, setActiveFilters, viewType]);

  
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

  useEffect(() => {
    activeFiltersRef.current = activeFilters;
  }, [activeFilters]);

  // --- FILTRES ---
  const searchUtils = useMemo(() => createSearchAndFilterUtils(), []);
  
  const keyOfFilter = useMemo((): { [key: string]: { label: string; type: FilterType; badgeColors?: Record<string, string> } } => {
    // Définition des colonnes filtrables selon la vue
    if (viewType === 'chantier-table') {
        return { 
          etat: { 
            label: 'État', 
            type: 'badge' as FilterType,
            badgeColors: {}
          },
          chargeAffaire: { label: 'Chargé d\'Affaires', type: 'combobox' as FilterType },
          chefChantier: { label: 'Chef de Chantier', type: 'combobox' as FilterType },
        };
    }
    // Par défaut ou autres vues
    return { 
        code: { label: 'Code', type: 'combobox' as FilterType },
    };
  }, [viewType]);

  const chantierStructure = useMemo(() => getTableStructure('chantier-table', {
    handleOpenEditModal: appointmentLogic.handleOpenEditModal,
    onImageClick: interaction.handleOpenImageModal,
    initialTeams: dataLayer.initialTeams,
    onTeamChange: dataLayer.updateEmployeeTeam,
    onTransfer: handleTransferEmployee,
    ressources: dataLayer.itemsRef.current,
    hasPermission: hasPermission,
  }) || [], [appointmentLogic.handleOpenEditModal, dataLayer.initialTeams, dataLayer.updateEmployeeTeam, handleTransferEmployee, interaction.handleOpenImageModal]);

  useEffect(() => {
    void loadChantierViews();
  }, [loadChantierViews]);

  const handleChantierViewChange = useCallback((view: ChantierView | null) => {
    setChantierColumns(view?.columns || null);

    const actualView = chantierViews.find(v => String(v.id) === String(chantierViewId));

    setChantierViews(prevViews => {
      const updatedViews = prevViews.map(v => {
        if (v.isEphemeral) {
          return { ...v, columns: view?.columns || [], name: `Vue éphémère(${view?.name})` };
        }
        return v;
      });
      return updatedViews;
    });

    !actualView?.isEphemeral && setChantierViewId(view?.id ? String(view.id) : null);

    setTableRefreshVersion(version => version + 1);
  }, [chantierViewId, chantierViews]);


  const filteredCalendarAppointments = useMemo(() => {
    if (viewType !== 'calendar') {
      return dataLayer.appointmentsRef.current;
    }

    return searchUtils.searchAppointments(
      dataLayer.appointmentsRef.current,
      Object.values(dataLayer.itemsRef.current),
      searchInput
    );
  }, [
    searchUtils,
    viewType,
    searchInput,
    dataLayer.appointmentsVersion,
  ]);
        
  // --- EFFETS DE BORD ---

  // Init global: notifications + theme (indépendant de la vue)
  useEffect(() => {
    if (user.theme) {
      setTheme(user.theme as any);
    }
  }, [user.theme, setTheme]);

  // Init unique: configuration utilisateur + données planning (employés, équipes, RDV)
  useEffect(() => {
    if (!currentPlanningId || currentPlanningId <= 0) return;

    let isMounted = true;

    const ensurePlanningViewHeader = async () => {
      axiosAgent.defaults.headers.common['X-Planning-Id'] = currentPlanningId;

      // Si on n'est pas en vue calendrier, en mode mobile effectif, ou que la vue est déjà chargée
      const hasValidVueId = currentVueId !== null && currentVueId > 0;
      if (hasValidVueId || viewType !== 'calendar' || effectiveIsMobile) {
        if (hasValidVueId) {
          axiosAgent.defaults.headers.common['X-PlanningVue-Id'] = currentVueId;
        }
        return true;
      }

      try {
        const response = await calendarConfigService.getLastVueForUser();
        if (!isMounted) return false;

        const payload = response?.data;
        const rawViews = payload?.Configs ?? payload?.configs ?? payload;
        const views = Array.isArray(rawViews) ? rawViews : rawViews ? [rawViews] : [];
        const viewId = Number(
          views[0]?.IdPlanningVue ??
          views[0]?.IdPlanningChantierVue ??
          views[0]?.ValeurParametre
        );

        if (!Number.isFinite(viewId) || viewId <= 0) {
          throw new Error(response?.message || "Aucune vue planning n'est disponible.");
        }

        // Mise à jour synchrone du header AVANT tout autre appel API
        axiosAgent.defaults.headers.common['X-PlanningVue-Id'] = viewId;
        setCurrentVueId(viewId);
        return true;
      } catch (error) {
        if (isMounted) {
          console.error("Impossible de charger la dernière vue du planning.", error);
          setErrorPlanning({
            code: "500",
            message: "Impossible de charger la configuration de la vue du planning."
          });
          setLoadCalendar(false);
        }
        return false;
      }
    };

    const initializePlanning = async () => {
      if (!isMounted || hasInitializedPlanningRef.current) return;
      hasInitializedPlanningRef.current = true;
      hasInitializedTeamsRef.current = true;

      const isHeaderReady = await ensurePlanningViewHeader();
      if (!isHeaderReady || !isMounted) {
        hasInitializedPlanningRef.current = false;
        hasInitializedTeamsRef.current = false;
        return;
      }

      if (!hasInitializedEmployeesRef.current) {
        const employeesResponse = await employeeService.getEmployeesPlanning()

        if (employeesResponse?.success && Array.isArray(employeesResponse.data)) {
          setGlobalEmployees(employeesResponse.data);
        } else {
          setErrorPlanning({
            code: "500",
            message: "Erreur lors du chargement des employés. Veuillez réessayer."
          });
          setGlobalEmployees([]);
          setLoadCalendar(false);
          return;
        }
        hasInitializedEmployeesRef.current = true;
        setEmployeesVersion((prev) => prev + 1);
      }

      let rep = await dataLayer.loadTeams();
      if (!rep?.success || !Array.isArray(rep.data) || rep.data.length === 0) {
        setErrorPlanning({
          code: "500",
          message: "Erreur lors du chargement des équipes. Veuillez réessayer."
        });
        setLoadCalendar(false);
        return;
      }

      if (effectiveIsMobile) {
        const monthStart = new Date(selectedDate);
        monthStart.setDate(1);
        monthStart.setHours(0, 0, 0, 0);
        const monthEnd = new Date(monthStart);
        monthEnd.setMonth(monthEnd.getMonth() + 1);
        monthEnd.setMilliseconds(-1);

        await dataLayer.loadAppointmentsInRange(
          monthStart.getTime(),
          monthEnd.getTime(),
          [user.IdPersonnel]
        );
        setLoadCalendar(false);
        return;
      }

      rep = await dataLayer.loadPoleActivites();
      if (!rep?.success || !Array.isArray(rep.data) || rep.data.length === 0) {
        setErrorPlanning({
          code: "500",
          message: "Erreur lors du chargement des pôles d'activité. Veuillez réessayer."
        });
        setLoadCalendar(false);
        return;
      }

      await getParametres();

      setLoadCalendar(false);
    };

    const initializeEmployeeTable = async () => {
      if (!isMounted || hasInitializedTeamsRef.current) return;
      hasInitializedTeamsRef.current = true;
      await dataLayer.loadTeams();
    };

    const initializePaieTableAndManualEventTable = async () => {
      if (!isMounted || hasInitializedEmployeesRef.current) return;
      hasInitializedEmployeesRef.current = true;
      const employeesResponse = await employeeService.getEmployeesPlanning()

      if (employeesResponse?.success && Array.isArray(employeesResponse.data)) {
        setGlobalEmployees(employeesResponse.data);
      } else {
        setErrorPlanning({
          code: "500",
          message: "Erreur lors du chargement des employés. Veuillez réessayer."
        });
        setGlobalEmployees([]);
        setLoadCalendar(false);
        return;
      }
    };

    if (viewType === "calendar") {
      initializePlanning();
    } else if (viewType === "employee-table") {
      initializeEmployeeTable();
    } else if (
      viewType === "paie-table" ||
      viewType === "manual-event-table"
    ) {
      if ((viewType === "paie-table" && (hasPermission(231, 2)) || (viewType === "manual-event-table" && hasPermission(233, 2)))) {
        initializePaieTableAndManualEventTable();
      } else {
        setErrorPlanning({
          code: "403",
          message: "Vous n'avez pas les droits nécessaires pour accéder à cette vue."
        });
        setLoadCalendar(false);
      }
    }

    return () => {
      isMounted = false;
    };
  }, [
    viewType,
    currentPlanningId,
    dataLayer.loadTeams,
    dataLayer.loadAppointmentsInRange,
    effectiveIsMobile
  ]);

  useEffect(() => {
    if (
      effectiveIsMobile ||
      !currentPlanningId ||
      currentPlanningId <= 0 ||
      viewType !== "calendar"
    ) {
      return;
    }

    let isMounted = true;

    const updateNonWorkingDates = async () => {
      const visibleYears = timeline.getVisibleYears();

      if (!visibleYears?.length) return;

      const planningId = currentPlanningId;

      if (!loadedYearsRef.current.has(planningId)) {
        loadedYearsRef.current.set(planningId, new Set());
      }

      if (!loadingYearsRef.current.has(planningId)) {
        loadingYearsRef.current.set(planningId, new Set());
      }

      const loadedYears = loadedYearsRef.current.get(planningId)!;
      const loadingYears = loadingYearsRef.current.get(planningId)!;

      const yearsToFetch = visibleYears.filter(
        (year) =>
          !loadedYears.has(year) &&
          !loadingYears.has(year)
      );

      if (yearsToFetch.length === 0) return;

      yearsToFetch.forEach((year) => loadingYears.add(year));

      try {
        const result = await loadNonWorkingDates(yearsToFetch);

        if (result?.success) {
          yearsToFetch.forEach((year) => loadedYears.add(year));
        } else if (isMounted) {
          setErrorPlanning({
            code: "500",
            message:
              result?.message ||
              "Erreur lors du chargement des jours non travaillés. Veuillez réessayer."
          });
        }
      } catch (error: unknown) {
        if (isMounted) {
          setErrorPlanning({
            code: "500",
            message:
              error instanceof Error
                ? error.message
                : "Erreur lors du chargement des jours non travaillés."
          });
        }
      } finally {
        yearsToFetch.forEach((year) => loadingYears.delete(year));
      }
    };

    void updateNonWorkingDates();

    return () => {
      isMounted = false;
    };
  }, [
    currentPlanningId,
    effectiveIsMobile,
    timeline.days,
    viewType,
    loadNonWorkingDates,
  ]);

  useEffect(() => {
    if (viewType !== 'calendar') return;
    if (!currentCalendarConfig) return;
    if (!hasInitializedPlanningRef.current) return;

    if (isFirstRenderRef.current) {
        isFirstRenderRef.current = false;
        return; 
    }

    const reloadPlanningDataForCurrentView = async () => {
      setErrorPlanning(null);
      setLoadCalendar(true);
      setGlobalEmployees([]);
      dataLayer.resetPlanningData();

      const employeesResponse = await employeeService.getEmployeesPlanning()
        

      if (employeesResponse?.success && Array.isArray(employeesResponse.data)) {
        setGlobalEmployees(employeesResponse.data);
        setEmployeesVersion(prev => prev + 1);
      } else {
        setErrorPlanning({
          code: "500",
          message: "Erreur lors du chargement des employés. Veuillez réessayer."
        });
        setGlobalEmployees([]);
        setLoadCalendar(false);
        return;
      }

      const teamsResponse = await dataLayer.loadTeams();
      if (teamsResponse?.success === false || !Array.isArray(teamsResponse.data) || teamsResponse.data.length === 0) {
        setErrorPlanning({
          code: "500",
          message: "Erreur lors du chargement des équipes. Veuillez réessayer."
        });
        setLoadCalendar(false);
        return;
      }

      const poleActivitesResponse = await dataLayer.loadPoleActivites();
      if (poleActivitesResponse?.success === false || !Array.isArray(poleActivitesResponse.data) || poleActivitesResponse.data.length === 0) {
        setErrorPlanning({
          code: "500",
          message: "Erreur lors du chargement des pôles d'activité. Veuillez réessayer."
        });
        setLoadCalendar(false);
        return;
      }

      setLoadCalendar(false);
    };

    void reloadPlanningDataForCurrentView();
  }, [
    viewType,
    currentCalendarConfig?.IdPlanningVue,
    hasPermission,
    user.IdPersonnel,
    setGlobalEmployees,
    setEmployeesVersion,
    dataLayer.resetPlanningData,
    dataLayer.loadTeams,
    dataLayer.loadPoleActivites,
    dataLayer.loadAppointmentsInRange,
  ]);

  // Init: Raccourcis Clavier Globaux
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || (e.target as HTMLElement)?.isContentEditable) return;
      interaction.handleGlobalKeyboard(e);
      if (viewType === 'calendar') {        
        timeline.handleKeyboardScroll(e);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [interaction, timeline, viewType]);

  useEffect(() => {
    const handleExpiration = () => {
      logout('expired');
    };

    window.addEventListener('auth:expired', handleExpiration);
    return () => window.removeEventListener('auth:expired', handleExpiration);
  }, []);

  // 1. La fonction qui va réagir aux messages Mercure
  const handleMercureEvent = useCallback((action: string, data: any) => {
    switch (action) {
      case 'APPOINTMENT_CREATED':
        if (globalEmployees.some(emp => emp.IdPersonnel === data.appointments.IdPersonnel)) {
          dataLayer.addMissingResourcesToCache(data.ressources);
          dataLayer.appointmentsRef.current.push(...data.appointments);
        }
        break;

      case 'APPOINTMENT_UPDATED':
        for (const res of Array.isArray(data) ? data : []) {
          if (res?.IdPlanningEvenement) {
              dataLayer.appointmentsRef.current = dataLayer.appointmentsRef.current.map(app => Number(app.IdPlanningEvenement) === Number(res.IdPlanningEvenement) ? {...app, ...res, isLocked: false} : app);
            }
        }
        break;

      case 'APPOINTMENT_AND_RESSOURCE_UPDATED':
        dataLayer.itemsRef.current[Number(data.ressources.IdPlanningRessource)] = {
          ...dataLayer.itemsRef.current[Number(data.ressources.IdPlanningRessource)],
          CouleurFondPlanningRessource: data.ressources.CouleurFondPlanningRessource,
          CouleurBordurePlanningRessource: data.ressources.CouleurBordurePlanningRessource,
          CouleurTextePlanningRessource: data.ressources.CouleurTextePlanningRessource,
          Image: data.ressources.IdPlanningImage,
        };
        dataLayer.appointmentsRef.current = dataLayer.appointmentsRef.current.map((appt) => (Number(appt.IdPlanningEvenement) === Number(data.appointment.IdPlanningEvenement) ? { ...appt, ...data.appointment, isLocked: false } : appt));
        break;

      case 'APPOINTMENT_DELETED':
        dataLayer.appointmentsRef.current = dataLayer.appointmentsRef.current.filter((appt) => Number(appt.IdPlanningEvenement) !== Number(data.IdPlanningEvenement));
        break;
        
      case 'APPOINTMENTS_DELETED':
        for (const deletedId of data.deletedIds) {
          dataLayer.appointmentsRef.current = dataLayer.appointmentsRef.current.filter((appt) => Number(appt.IdPlanningEvenement) !== Number(deletedId));
        }
        break;
        
      case 'APPOINTMENT_DIVISION_UPDATED':
        dataLayer.appointmentsRef.current = dataLayer.appointmentsRef.current.map(
          (appt) => (Number(appt.IdPlanningEvenement) === Number(data.originalEventId) ? { ...appt, FinPlanningEvenement: data.divisionDate, isLocked: false } : appt)
        );
        dataLayer.appointmentsRef.current.push(data.newEvent);
        break;
      
      case 'APPOINTMENT_REPEATED':
        dataLayer.appointmentsRef.current.push(...data.data.appointments);
        dataLayer.appointmentsRef.current = dataLayer.appointmentsRef.current.map((appt) => 
          (Number(appt.IdPlanningEvenement) === Number(data.data.originalEventId) ? { ...appt, isLocked: false } : appt)
      );
        break;
      
      case 'ADD_NON_WORKING_DAY':
        setNonWorkingDates((prev) => ({
          ...prev,
          [format(data.date, "yyyy-MM-dd")]: {Id: Number(data.id), TypeJourCode: data.typeJourCode}
        }));
        break;
      
      case 'DELETE_NON_WORKING_DAY':
        setNonWorkingDates((prev) => {
          const updated = { ...prev };
          delete updated[data.date];
          return updated;
        });
        break;
      case 'APPOINTMENT_UNLOCKED':
        dataLayer.appointmentsRef.current = dataLayer.appointmentsRef.current.map((appt) => (Number(appt.IdPlanningEvenement) === Number(data.IdPlanningEvenement) ? { ...appt, isLocked: false } : appt));
        break;
      
      case 'APPOINTMENT_LOCKED':
        dataLayer.appointmentsRef.current = dataLayer.appointmentsRef.current.map((appt) => (Number(appt.IdPlanningEvenement) === Number(data.IdPlanningEvenement) ? { ...appt, isLocked: true } : appt));
        break;
      
      case 'CONFIG_LOCKED':
        setAvailableConfigs((prev) => prev.map((config) => (Number(config.IdPlanningVue) === Number(data.IdPlanningVue) ? { ...config, isLocked: true } : config)));
        break;

      case 'ADD_VUE':
        setAvailableConfigs((prev) => [...prev, data.vue]);
        break;

      case 'DELETE_VUE':
        setAvailableConfigs((prev) => prev.filter((config) => Number(config.IdPlanningVue) !== Number(data.IdPlanningVue)));
        break;

      case 'CREATE_CHANTIER_VUE': {
        const payload = data?.vue ?? data?.data ?? data;
        const createdView = normalizeChantierView(payload);
        if (!createdView.id || createdView.id === 'undefined') break;
        setChantierViews((prev) => prev.some((view) => view.id === createdView.id)
          ? prev
          : [...prev, createdView]);
        break;
      }

      case 'SET_CHANTIER_VUE': {
        const payload = data?.vue ?? data?.data ?? data;
        const updatedView = normalizeChantierView(payload);
        if (!updatedView.id || updatedView.id === 'undefined') break;
        setChantierViews((prev) => prev.map((view) => {
          if (view.id !== updatedView.id) return view;
          return {
            ...view,
            ...updatedView,
            columns: updatedView.columns.length ? updatedView.columns : view.columns,
            filters: Object.keys(updatedView.filters).length ? updatedView.filters : view.filters,
          };
        }));
        setChantierColumns((prev) => {
          return String(chantierViewId) === updatedView.id
            ? (updatedView.columns.length ? updatedView.columns : prev)
            : prev;
        });
        break;
      }

      case 'DELETE_CHANTIER_VUE': {
        const payload = data?.vue ?? data?.data ?? data;
        const deletedViewId = String(payload?.id ?? payload?.IdPlanningVue ?? payload?.IdPlanningChantierVue);
        setChantierViews((prev) => prev.filter((view) => String(view.id) !== deletedViewId));
        if (String(chantierViewId) === deletedViewId) {
          const remainingViews = chantierViews.filter((view) => String(view.id) !== deletedViewId);
          if (remainingViews.length > 0) {
            const newView = remainingViews[0];
            setChantierViewId(String(newView.id));
            setChantierColumns(newView.columns);
          } else {
            setChantierViewId(null);
            setChantierColumns(null);
          }
        }
        break;
      }

      case 'EMPLOYEE_LOCKED': {
        const lock = data?.isLocked;
        dataLayer.setEmployeeLockStatus(
          data.employeeId,
          true,
          lock?.expiresAt ?? data.expiresAt,
          lock?.updatedById ?? data.updatedById,
          lock?.updatedByNom ?? data.updatedByNom
        );
        break;
      }

      case 'EMPLOYEE_UNLOCKED':
        dataLayer.setEmployeeLockStatus(data.employeeId, false);
        break;

      case 'TEAM_LOCKED':
        dataLayer.setTeamLockStatus(data.teamId, true);
        break;

      case 'TEAM_UNLOCKED':
        dataLayer.setTeamLockStatus(data.teamId, false);
        break;

      case "TEAM_CREATED": {
        if (data?.team?.Id) {
          dataLayer.upsertTeamInCache(data.equipe);
        } else {
          dataLayer.loadTeams();
        }
        break;
      }

      case "TEAM_UPDATED": {
        if (data?.idEquipe !== undefined && data?.nom !== undefined) {
          dataLayer.upsertTeamInCache({ Id: Number(data.idEquipe), Nom: data.nom });
        } else {
          dataLayer.loadTeams();
        }
        break;
      }

      case "TEAM_DELETED": {
        if (data?.teamId !== undefined) {
          dataLayer.removeTeamFromCache(Number(data.idEquipe ?? data.teamId));
        } else {
          dataLayer.loadTeams();
        }
        break;
      }

      case 'EMPLOYEE_TEAM_UPDATED':
        console.log('Mercure: EMPLOYEE_TEAM_UPDATED', data);
        if (data?.employeeId !== undefined && data?.idEquipe !== undefined) {
          setGlobalEmployees((prev) =>
            prev.map((emp) =>
              Number(emp.IdPersonnel) === Number(data.employeeId) ? { ...emp, Equipe: Number(data.idEquipe) } : emp
            )
          );
        }
        break;

      default:
        console.warn("Action Mercure inconnue :", action);      
    }
    setLastMercureEvent({ action, data });
    dataLayer.refreshData(); 
  }, []);

  // 2. On branche la radio !
  useMercureSync(currentPlanningId, handleMercureEvent, setLockNotification);

  // --- RENDU VISUEL ---

  return (
    <NoSSR>
      <DndProvider backend={HTML5Backend}>          
        {lockNotification && (
            <TopNotification 
              message={lockNotification} 
              onClose={() => setLockNotification(null)} 
            />
          )}          
        <TransferPlanningModal
          isOpen={transferEmployee !== null}
          sourceEmployee={transferEmployee}
          onClose={() => setTransferEmployee(null)}
          onSuccess={(data) => {
            setTableRefreshVersion((version) => version + 1);
            setLockNotification(`${data.NombreEvenementsTransferes} événements transférés avec succès de ${data.NomPersonnelSource} vers ${data.NomPersonnelCible}.`);
          }}
        />
        <div className="h-screen flex flex-col overflow-hidden bg-page poppins">
    
          {/* HEADER : Navigation et Contrôles */}
          {!effectiveIsMobile && (
            <CalendarHeader 
              theme={theme}
              user={user}
              notifications={notifications}
              handleAddModal={appointmentLogic.handleOpenEditModal}
              onNavigateDate={timeline.goToDate}
              chantierViewsControlProps={viewType === 'chantier-table' && !chantierViewsLoading ? {
                structure: chantierStructure,
                keyOfFilter,
                activeFilters: activeFilters,
                userId: user?.IdPersonnel,
                planningId: currentPlanningId,
                initialViews: chantierViews,
                initialViewId: chantierViewId,
                onViewChange: handleChantierViewChange,
                onViewsListChange: setChantierViews,
              } satisfies ChantierViewsControlProps : undefined}
            />
          )}

          {/* CORPS PRINCIPAL : Grille ou Tableaux */}
          <div className="flex-1 flex min-h-0 box-border ">

            <div className={`flex flex-grow rounded-2xl w-full border-gray-200 ${!effectiveIsMobile ? 'mt-8' : ''}`} tabIndex={0} style={{ outline: "none" }}>
              <div className={`flex-grow rounded-lg w-full h-full pb-4 `}>
                
                {viewType === 'calendar' && loadCalendar && (
                  <div className="fixed inset-0 bg-white/80 z-[9999] flex items-center justify-center">
                    <Loader message="Chargement du calendrier..." className="h-full" />
                  </div>
                )}
                
                <>
                  {viewType === 'calendar' && !loadCalendar ? (
                    /* VUE PLANNING */
                    errorPlanning ? (
                      <PlanningErrorState
                        code={errorPlanning.code}
                        title={
                          String(errorPlanning.code) === "403"
                            ? "Accès non autorisé"
                            : "Impossible d'afficher le planning"
                        }
                        message={errorPlanning.message}
                        onRetry={() => {
                          setErrorPlanning(null);
                          hasInitializedPlanningRef.current = false;
                          hasInitializedTeamsRef.current = false;
                          hasInitializedEmployeesRef.current = false;
                          setLoadCalendar(true);
                        }}
                      />
                    ) : ((effectiveIsMobile ||currentCalendarConfig ) && (
                        <div className="relative flex flex-col h-full w-full">

                          {/* Bloque les interactions pendant le chargement */}
                          {dataLayer.isLoading && (
                            <div className="absolute inset-0 z-[9999] pointer-events-auto" />
                          )}

                          <div
                            className={`h-full w-full ${
                              dataLayer.isLoading
                                ? "pointer-events-none opacity-60"
                                : ""
                            }`}
                          >
                            <CalendarGrid
                              /* Données */
                              employees={globalEmployees}
                              appointments={filteredCalendarAppointments}
                              user={user}

                              /* Équipes & Événements */
                              initialTeams={dataLayer.initialTeams}
                              poleActivites={dataLayer.poleActivites}
                              events={dataLayer.itemsRef.current}

                              /* État Temporel */
                              dayInTimeline={timeline.days}
                              selectedDate={selectedDate}
                              initialEmployeeId={lastPositionEmployeeId}
                              onCalendarPositionChange={handleCalendarPositionChange}
                              mainScrollRef={timeline.mainScrollRef}

                              /* Configuration */
                              isDisplayWeekend={isDisplayWeekend}
                              isFullDay={isFullDay}
                              isMobile={effectiveIsMobile}
                              nonWorkingDates={nonWorkingDates}
                              tagPlacement={tagPlacement}
                              overlapDisplayMode={overlapDisplayMode}
                              mobileAppointmentDisplay={mobileAppointmentDisplay}
                              HALF_DAY_INTERVALS={constants.intervals}

                              /* Config Calendrier */
                              calendarConfig={currentCalendarConfig}
                              onCalendarConfigChange={onCalendarConfigChange}
                              availableConfigs={availableConfigs}

                              /* Actions & Events */
                              onAppointmentMoved={appointmentLogic.moveAppointment}
                              onCellDoubleClick={handleCellDoubleClick}
                              onAppointmentDoubleClick={appointmentLogic.handleOpenEditModal}
                              onExternalDragDrop={appointmentLogic.createAppointmentFromDrag}
                              handleContextMenu={interaction.handleContextMenu}
                              handleEmployeeContextMenu={interaction.handleEmployeeContextMenu}
                              onLoadAppointmentsInRange={dataLayer.loadAppointmentsInRange}
                              mouseUpAfterScroll={timeline.getFirstDayAppearing}
                              onAddAppointment={appointmentLogic.handleSaveAppointment}
                              onLockedError={setLockNotification}
                              mobileState={mobileState}

                              /* Sélection Optimisée */
                              selectedCell={appointmentLogic.selectedCell}
                              selectedAppointmentId={
                                appointmentLogic.selectedAppointment?.IdPlanningEvenement
                              }
                              onSelectCell={appointmentLogic.setSelectedCell}
                              onSelectAppointment={appointmentLogic.setSelectedAppointment}
                            />
                          </div>

                        </div>
                      )
                    )
                  ) : viewType !== 'calendar' ? (
                    /* VUES TABLEAUX (Chantier, Paie, Employés) */
                    <Suspense fallback={<Loader message="Chargement du tableau..." />}>
                      {viewType === 'chantier-table' && chantierViewsLoading ? (
                        <Loader message="Chargement de la vue chantier..." />
                      ) : <DataTableFrame
                            key={viewType}
                            categoriesStructure={(() => {
                              const structure = viewType === 'chantier-table'
                                ? chantierStructure
                                : getTableStructure(viewType, {
                                handleOpenEditModal: appointmentLogic.handleOpenEditModal,
                                onImageClick: interaction.handleOpenImageModal,
                                initialTeams: dataLayer.initialTeams,
                                onTeamChange: dataLayer.updateEmployeeTeam,
                                onTransfer: handleTransferEmployee,
                                ressources: dataLayer.itemsRef.current,
                                setNotification: setLockNotification,
                                hasPermission: hasPermission,
                                lockEmployee: employeeService.lockEmployee,
                                unlockEmployee: employeeService.unlockEmployee,
                                user: user,
                              }) || [];
                              if (viewType !== 'chantier-table' || !chantierColumns) return structure;
                              if (chantierColumns.length === 0) return structure;
                              const order = new Map(chantierColumns.map((column, index) => [column, index]));
                              const filteredStructure = structure
                              .map(category => ({
                                ...category,
                                attributes: category.attributes.filter(attribute =>
                                    chantierColumns.includes(`${category.key}.${attribute.key}`)
                                  ).sort((left, right) =>
                                    (order.get(`${category.key}.${left.key}`) ?? Number.MAX_SAFE_INTEGER) -
                                    (order.get(`${category.key}.${right.key}`) ?? Number.MAX_SAFE_INTEGER)
                                  ),
                                }))
                                .filter(category => category.attributes.length > 0)
                                .sort((left, right) => {
                                  const leftOrder = order.get(`${left.key}.${left.attributes[0]?.key}`) ?? Number.MAX_SAFE_INTEGER;
                                  const rightOrder = order.get(`${right.key}.${right.attributes[0]?.key}`) ?? Number.MAX_SAFE_INTEGER;
                                  return leftOrder - rightOrder;
                                });
                              return filteredStructure.length > 0 ? filteredStructure : structure;
                            })()}
                            realtimeUpdate={lastMercureEvent}
                            enablePagination={true}
                            paginatedSearchFunction={handlePaginatedSearch}
                            refreshKey={dataLayer.appointmentsVersion + tableRefreshVersion}
                            loadingElement={<Loader message="Chargement des données..." />}
                            showGroupHeaders={viewType === 'chantier-table'}
                            onRowClick={
                              (viewType === 'employee-table' 
                                || viewType === 'chantier-table' && !hasPermission(232, 3) 
                                || viewType === 'paie-table' && !hasPermission(231, 3)
                                || viewType === 'manual-event-table' && !hasPermission(233, 3)) 
                                  ? undefined 
                                  : handleTableRowClick
                            }
                            onRightClick={viewType === 'employee-table' ? undefined : interaction.handleDataTableContextMenu}
                            heightCell={60}
                          />
                      }
                    </Suspense>
                  ) : (
                    <>
                    </>
                  )}
                </>
                
              </div>
            </div>
          </div>
        
         

          {/* --- COMPOSANTS FLOTTANTS & MODALES --- */}

          <RightClickComponent
            open={!!interaction.contextMenu}
            coordinates={interaction.contextMenu}
            rightClickItem={interaction.contextMenu?.item || []}
            onClose={interaction.closeContextMenu} 
            clipBoardAppointment={appointmentLogic.clipboardAppointment}
          />

          {/* Gestion centralisée de toutes les modales */}
          <CalendarModals
            user={user}
            modalsState={{
              isModalOpen: appointmentLogic.isModalOpen,
              isImageSelectorOpen: interaction.isImageSelectorOpen,
              repeatData: appointmentLogic.repeatData,
              extendData: appointmentLogic.extendData,
              selectedAppointmentForm: appointmentLogic.selectedAppointment,
              deleteConfirmData: deleteConfirmData,
            }}
            handlers={{
              closeModal: () => appointmentLogic.setIsModalOpen(false),
              saveAppointment: appointmentLogic.handleSaveAppointment,
              handleAddManualRessource: appointmentLogic.handleAddManualRessource,
              handleEditRessource: appointmentLogic.handleEditRessource,
              handleDeleteManualRessource: appointmentLogic.handleDeleteManualRessource,
              handleDeactivateDimension: appointmentLogic.handleDeactivateDimension,
              setDeleteConfirmData: setDeleteConfirmData,

              // Repeat / Extend
              setRepeatData: appointmentLogic.setRepeatData,
              handleRepeat: appointmentLogic.handleRepeat,
              setExtendData: appointmentLogic.setExtendData,
              handleExtend: appointmentLogic.handleExtend,

              applyDisplaySettingsToAllEvents: appointmentLogic.applyDisplaySettingsToAllEvents,

              // Images
              closeImageModal: interaction.handleCloseImageModal,
              handleImageSelect: useCallback((newImage: ImageType) => {
                if (viewType === 'employee-table') {
                  const id = appointmentLogic.selectedEmployee?.IdPersonnel ?? null;
                  if (id !== null) {
                    dataLayer.updateEmployeeImage(id, newImage);
                  }
                  interaction.handleCloseImageModal();
                  return;
                }

                appointmentLogic.setSelectedItem((prev) => {
                  const baseItem = prev ?? ({
                    IdPlanningRessource: -1,
                    CodePlanningRessource: '',
                    LibellePlanningRessource: '',
                    CouleurFondPlanningRessource: '#1E40AF',
                    CouleurBordurePlanningRessource: '#1E40AF',
                    CouleurTextePlanningRessource: '#FFFFFF',
                    Actif: true,
                    Etiquettes: [],
                    Type: 'Rubrique Perso',
                    Verrou: false,
                    Category: '',
                    Image: null
                  } as Item);

                  return {
                    ...baseItem,
                    Image: { id: newImage.id, image: newImage.image },
                  };
                });

                interaction.handleCloseImageModal();
              }, [viewType, appointmentLogic, dataLayer, interaction]),
              handleImageUpload: interaction.handleImageUpload,
              openImageModalForEvent: () => interaction.handleOpenImageModal(),
              fetchPaginatedImages: dataLayer.fetchPaginatedImages,
              addImage: dataLayer.addImage,

              // Filters
              submitFilters: saveChantierFilters,
              applyFilters: applyChantierFilters,

              setSelectedItem: appointmentLogic.setSelectedItem,
              onLockedError: setLockNotification,
            }}
            data={{
              appointments: dataLayer.appointmentsRef.current,
              items: dataLayer.itemsRef.current,
              employees: globalEmployees,
              selectedItem: appointmentLogic.selectedItem,
              selectedEmployee: appointmentLogic.selectedEmployee,
              keyOfFilter: keyOfFilter,
              isUploading: interaction.isUploading,
              uploadError: interaction.uploadError,
              lastMercureEvent,
            }}
          />

          <NotificationsPanel 
            isOpen={isNotificationsPanelOpen}
            onClose={() => setIsNotificationsPanelOpen(false)}
            notifications={notifications.notifications}
            onMarkAsRead={notifications.markAsRead}
          />

          <AlertModal
            alertState={appointmentLogic.alertState}
            confirmLabel="Confirmer"
            cancelLabel="Annuler"
            onClose={() => appointmentLogic.alertState.onCancel()}
            fetchToLockAppointment={appointmentLogic.alertState.fetchToLockAppointment}
          />

          <SearchOverlay
            isOpen={isSearchOverlayOpen}
            onClose={() => setIsSearchOverlayOpen(false)}
            onSearch={searchOverlayItems}
            onItemAction={handleSearchOverlayItemAction}
            placeholder="Rechercher un événement..."
            emptyStateConfig={{
              noInput: effectiveIsMobile 
              ? {
                  icon: (
                    <svg className="w-16 h-16 mx-auto mb-4 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m21 21-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  ),
                  title: "Rechercher un événement",
                  description: "Tapez pour rechercher un chantier, paie ou congé"
                }
              : { title: "Rechercher un événement", description: "Tapez pour rechercher parmi les chantiers, absences et autres événements" },
              noResults: effectiveIsMobile 
                ? {
                  icon: (
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" className="w-16 h-16 mx-auto mb-4 text-gray-400" viewBox="0 0 16 16">
                      <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14m0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16"/>
                      <path d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708"/>
                    </svg>
                  ),
                  title: "Aucun résultat",
                  description: "Aucun événement ne correspond à votre recherche"
                }
                : { title: "Aucun résultat", description: "Aucun événement ne correspond à votre recherche" }
            }}
            renderItem={(event: any, index: number) => {
              if (effectiveIsMobile) {
                const itemData = event as any as Item;
                const isChantier = itemData.Type === 'Projet';
                const chantierData = isChantier ? itemData as any : null;
                
                return (
                  <div className="flex-1 py-3 px-2">
                    <div className="flex items-center gap-3">
                      <div 
                        className="w-4 h-4 rounded-full flex-shrink-0" 
                        style={{ backgroundColor: itemData.CouleurFondPlanningRessource }}
                      />
                      <div className="flex-1">
                        <p 
                          className="font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {itemData.LibellePlanningRessource}
                        </p>
                        {isChantier && (chantierData?.CodePlanningRessource || chantierData?.identifiant) && (
                          <p 
                            className="text-xs"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {[chantierData.CodePlanningRessource, chantierData.identifiant].filter(Boolean).join(' - ')}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              }
              return (                        
                <DraggableSource
                  key={`${event.label}-${event.id}-${index}`}
                  id={event.id as number}
                  IdentifiantProjet={(event as any).Identifiant}
                  item={event as Item}
                  imageUrl={event.Image}
                  title={event.label}
                  codeItem={(event as any).CodePlanningRessource || (event as any).identifiant || ""}
                  type={(event as any).Type as "Projet" | "Paie" | "Rubrique Perso"}
                  className="w-full"
                />
              );
            }}
            actionLabel="+"
            enableDragDetection={true}
          />
        </div>
      </DndProvider>
    </NoSSR>
  );
}