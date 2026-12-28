import { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { addDays, addMonths, addWeeks, eachDayOfInterval } from "date-fns";
import { Appointment, User, HistoryAction, Item, Tag, AutreItem, ImageType, AppointmentState } from '../../types';
import { getNextWorkedDay, getWorkedDayIntervals, isWeekend } from "../../utils/dates";
import { DAY_INTERVALS, HALF_DAY_INTERVALS } from "../../utils/constants";
import ressourceService from '@/app/service/ressource.service';
import displaySettingsService, { DisplaySettings } from '@/app/service/displaySettings.service';

export type RepeatData = {
  numberCount: number;
  repeatCount: number | null;
  repeatInterval: "day" | "week" | "month";
  endDate: number | null;
};

export interface RepeatAppointmentParams {
  appointment: Appointment;
  repeatInterval: 'day' | 'week' | 'month';
  repeatCount?: number;
  endDate?: number;
  numberCount?: number;
  isFullDay: boolean;
  nonWorkingDates: Record<string, { Id: number; TypeJourCode: string }>;
  includeWeekend: boolean;
  includeNonWorkingDays: boolean;
}

type ActionResult = { success: boolean; message?: string };

interface LogicProps {
  employees: User[];
  appointmentsRef: React.MutableRefObject<Appointment[]>;
  eventsRef: React.MutableRefObject<Record<number, Item>>;
  timelineState: {
    isFullDay: boolean;
    isDisplayWeekend: boolean;
    includeWeekend: boolean;
    respectNonWorkingDays: boolean;
    nonWorkingDates: Record<string, { Id: number; TypeJourCode: string }>;
  };
  onUpdate: () => void;
  setIsSearchOverlayOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setDimensionsSearchInput: React.Dispatch<React.SetStateAction<string>>;
  onLockedError: (message: string) => void;
  api: {
    createEvenement: (data: Record<string, unknown>) => Promise<unknown>;
    updateEvenement: (id: string, data: Record<string, unknown>) => Promise<unknown>;
    deleteEvenement: (id: string) => Promise<unknown>;
    updateEvenementAndRessource: (id: string, data: Record<string, unknown>) => Promise<unknown>;
    divideEvenement: (id: string, data: Record<string, unknown>) => Promise<unknown>;
    repeatEvenement: (data: Record<string, unknown>) => Promise<unknown>;
    deleteEvenements: (ids: string[]) => Promise<unknown>;
    unlockEvenement: (id: number | null | undefined) => Promise<unknown>;
    lockEvenement: (id: number | null | undefined) => Promise<unknown>;
    addImage: (base64: string) => Promise<{ success: boolean; id?: number; message?: string }>;
  };
}

type ApiResponse = {
  success?: unknown;
  error?: unknown;
  message?: unknown;
  data?: unknown;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isItem = (value: unknown): value is Item => {
  if (!isRecord(value)) return false;
  const rights = value.droits;
  const image = value.Image;
  const hasSharedFields =
    typeof value.IdPlanningRessource === "number" &&
    typeof value.LibellePlanningRessource === "string" &&
    typeof value.CouleurFondPlanningRessource === "string" &&
    typeof value.CouleurBordurePlanningRessource === "string" &&
    typeof value.CouleurTextePlanningRessource === "string" &&
    typeof value.CodePlanningRessource === "string" &&
    (image === null ||
      (isRecord(image) && typeof image.id === "number" && typeof image.image === "string")) &&
    isRecord(rights) &&
    typeof rights.canAdd === "boolean" &&
    typeof rights.canEdit === "boolean" &&
    typeof rights.canDelete === "boolean" &&
    typeof rights.canView === "boolean";

  if (!hasSharedFields) return false;
  if (value.Type === "Chantier") {
    return (
      typeof value.Identifiant === "number" &&
      typeof value.PoleActivite === "string" &&
      typeof value.Etat === "string" &&
      typeof value.AdresseChantier === "string" &&
      typeof value.ChargeAffaire === "string" &&
      typeof value.ChefChantier === "string" &&
      typeof value.NumeroChargeAffaire === "string" &&
      typeof value.NumeroChefChantier === "string" &&
      typeof value.DateOS === "string" &&
      typeof value.DateFin === "string" &&
      typeof value.TM === "number" &&
      typeof value.HR === "number" &&
      typeof value.SH === "number" &&
      typeof value.DPF === "number" &&
      typeof value.RPF === "number" &&
      typeof value.AP === "number" &&
      typeof value.SP === "number"
    );
  }
  return (
    (value.Type === "Paie" || value.Type === "Rubrique Perso") &&
    typeof value.Verrou === "boolean" &&
    typeof value.Actif === "boolean" &&
    typeof value.Category === "string"
  );
};

const getApiDataRecord = (response: ApiResponse): Record<string, unknown> | null =>
  isRecord(response.data) ? response.data : null;

const isApiSuccess = (resp: unknown): resp is ApiResponse => {
  if (!isRecord(resp) || resp.success === false) return false;
  if (typeof resp.error !== "undefined") return !resp.error;
  const data = isRecord(resp.data) ? resp.data : null;
  if (data && typeof data.error !== "undefined") return !data.error;
  return resp.success === true || typeof resp.error === "undefined";
};

const getApiErrorMessage = (resp: unknown): string => {
  const response = isRecord(resp) ? resp : null;
  const data = response && isRecord(response.data) ? response.data : null;
  const message =
    response?.message ??
    data?.message ??
    data?.data ??
    (response && typeof response.data === "string" ? response.data : undefined);

  return typeof message === 'string' && message.trim()
    ? message
    : 'Le serveur a refusé la sauvegarde.';
};

const cloneAppointments = (list: Appointment[]): Appointment[] =>
  list.map((app) => ({ ...app }));

const snapshotPriorities = (list: Appointment[]): Map<number, number> => {
  const map = new Map<number, number>();
  for (let i = 0; i < list.length; i++) {
    const app = list[i]!;
    map.set(app.IdPlanningEvenement, app.PlanningEvenementPriorite ?? 0);
  }
  return map;
};

const advanceDateByInterval = (
  baseTimestamp: number,
  interval: 'day' | 'week' | 'month',
  step: number
): number => {
  if (interval === 'day') return addDays(baseTimestamp, step).getTime();
  if (interval === 'week') return addWeeks(baseTimestamp, step).getTime();
  return addMonths(baseTimestamp, step).getTime();
};

export const useAppointmentLogic = ({
  employees,
  appointmentsRef,
  eventsRef,
  timelineState,
  onUpdate,
  setIsSearchOverlayOpen,
  setDimensionsSearchInput,
  api,
  onLockedError,
}: LogicProps) => {
  // Indexation O(1) des employés par IdPersonnel
  const employeesMap = useMemo(() => {
    const map = new Map<number, User>();
    for (let i = 0; i < employees.length; i++) {
      const emp = employees[i]!;
      map.set(Number(emp.IdPersonnel), emp);
    }
    return map;
  }, [employees]);

  // --- Refs pour la persistance hors rendu ---
  const history = useRef<HistoryAction[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);
  const clipboardAppointment = useRef<Appointment | null>(null);
  const timestampCounter = useRef(1000);

  // --- États UI ---
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [selectedCell, setSelectedCell] = useState<{ employeeId: number; date: number } | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const wasModalOpenRef = useRef(isModalOpen);
  const resourceRefreshPendingRef = useRef(false);
  const [newAppointmentInfo, setNewAppointmentInfo] = useState<{ date: number; employeeId: number } | null>(null);
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<User | null>(null);
  const [repeatData, setRepeatData] = useState<RepeatData | null>(null);
  const [extendData, setExtendData] = useState<number | null>(null);

  const [alertState, setAlertState] = useState<{
    isVisible: boolean;
    title: string;
    onConfirm: () => void;
    onCancel: () => void;
    fetchToLockAppointment?: () => Promise<void>;
  }>({
    isVisible: false,
    title: "",
    onConfirm: () => {},
    onCancel: () => {},
  });

  // Ref centralisant toutes les dépendances volatiles pour stabiliser les useCallback
  const latestRef = useRef({
    timelineState,
    selectedAppointment,
    selectedCell,
    repeatData,
    extendData,
    employeesMap,
    api,
    onUpdate,
    onLockedError,
    setIsSearchOverlayOpen,
    setDimensionsSearchInput,
  });
  latestRef.current = {
    timelineState,
    selectedAppointment,
    selectedCell,
    repeatData,
    extendData,
    employeesMap,
    api,
    onUpdate,
    onLockedError,
    setIsSearchOverlayOpen,
    setDimensionsSearchInput,
  };

  useEffect(() => {
    const wasOpen = wasModalOpenRef.current;
    wasModalOpenRef.current = isModalOpen;

    if (wasOpen && !isModalOpen && resourceRefreshPendingRef.current) {
      resourceRefreshPendingRef.current = false;
      latestRef.current.onUpdate();
    }
  }, [isModalOpen]);

  // --- Helpers internes ---
  const addMissingResourcesToCache = useCallback(
    (resources: Item[]) => {
      if (!Array.isArray(resources) || resources.length === 0) return;

      let updatedCache: Record<number, Item> | null = null;
      for (let i = 0; i < resources.length; i++) {
        const resource = resources[i];
        const resourceId = Number(resource?.IdPlanningRessource);
        if (Number.isFinite(resourceId) && !eventsRef.current[resourceId]) {
          if (!updatedCache) updatedCache = { ...eventsRef.current };
          updatedCache[resourceId] = resource!;
        }
      }

      if (updatedCache) {
        eventsRef.current = updatedCache;
      }
    },
    [eventsRef]
  );

  const uploadImageIfNeeded = useCallback(
    async (image: ImageType | null): Promise<{ success: boolean; imageId?: number; message?: string }> => {
      if (!image || image.id !== 0) {
        return { success: true, imageId: image?.id };
      }
      const result = await latestRef.current.api.addImage(image.image);
      if (!result.success || !result.id) {
        return { success: false, message: result.message || "Erreur lors de l'ajout de l'image." };
      }
      return { success: true, imageId: result.id };
    },
    []
  );

  const buildEventApiPayload = useCallback(
    (app: {
      DebutPlanningEvenement: number;
      FinPlanningEvenement: number;
      IdEmploye: number;
      IdPlanningRessource: number;
      AnnotationPlanningEvenement?: string;
      PlanningEvenementPriorite?: number;
      Etiquette?: Tag;
    }) => {
      const employee = latestRef.current.employeesMap.get(Number(app.IdEmploye));
      return {
        DebutPlanningEvenement: app.DebutPlanningEvenement,
        FinPlanningEvenement: app.FinPlanningEvenement,
        Type: employee?.Type,
        IdEmploye: app.IdEmploye,
        IdPlanningRessource: app.IdPlanningRessource,
        AnnotationPlanningEvenement: app.AnnotationPlanningEvenement,
        PlanningEvenementPriorite: app.PlanningEvenementPriorite ?? 0,
        IdPlanningEtiquette: app.Etiquette?.IdPlanningEtiquette,
      };
    },
    []
  );

  // --- GESTION DES PRIORITÉS ---
  const reorganizePriorities = useCallback(
    (movedAppointmentId: number, newPriority: number, employeeId: number, startDate: number, endDate: number) => {
      const targetEmpId = Number(employeeId);
      const list = appointmentsRef.current;
      for (let i = 0; i < list.length; i++) {
        const app = list[i]!;
        if (
          app.IdPlanningEvenement !== movedAppointmentId &&
          Number(app.IdEmploye) === targetEmpId &&
          app.DebutPlanningEvenement < endDate &&
          app.FinPlanningEvenement > startDate &&
          (app.PlanningEvenementPriorite ?? 0) >= newPriority
        ) {
          app.PlanningEvenementPriorite = (app.PlanningEvenementPriorite ?? 0) + 1;
        }
      }
    },
    [appointmentsRef]
  );

  const normalizePriorities = useCallback(
    (employeeIds?: number[]) => {
      const employeeFilter = employeeIds ? new Set(employeeIds.map(Number)) : undefined;
      const appointmentsByEmployee = new Map<number, Appointment[]>();
      const list = appointmentsRef.current;

      for (let i = 0; i < list.length; i++) {
        const app = list[i]!;
        const employeeId = Number(app.IdEmploye);
        if (employeeFilter && !employeeFilter.has(employeeId)) continue;

        let empList = appointmentsByEmployee.get(employeeId);
        if (!empList) {
          empList = [];
          appointmentsByEmployee.set(employeeId, empList);
        }
        empList.push(app);
      }

      appointmentsByEmployee.forEach((employeeAppointments) => {
        if (employeeAppointments.length === 0) return;
        if (employeeAppointments.length === 1) {
          employeeAppointments[0]!.PlanningEvenementPriorite = 0;
          return;
        }

        employeeAppointments.sort((a, b) => a.DebutPlanningEvenement - b.DebutPlanningEvenement);

        let currentGroup: Appointment[] = [];
        let groupEnd = 0;

        const flushGroup = (group: Appointment[]) => {
          // Évite le tri si un seul événement dans le créneau
          if (group.length === 1) {
            group[0]!.PlanningEvenementPriorite = 0;
            return;
          }
          group.sort(
            (a, b) =>
              (a.PlanningEvenementPriorite ?? 0) - (b.PlanningEvenementPriorite ?? 0) ||
              a.DebutPlanningEvenement - b.DebutPlanningEvenement
          );
          for (let i = 0; i < group.length; i++) {
            group[i]!.PlanningEvenementPriorite = i;
          }
        };

        for (let i = 0; i < employeeAppointments.length; i++) {
          const app = employeeAppointments[i]!;
          if (currentGroup.length > 0 && app.DebutPlanningEvenement >= groupEnd) {
            flushGroup(currentGroup);
            currentGroup = [];
          }
          currentGroup.push(app);
          if (app.FinPlanningEvenement > groupEnd) {
            groupEnd = app.FinPlanningEvenement;
          }
        }

        if (currentGroup.length > 0) flushGroup(currentGroup);
      });
    },
    [appointmentsRef]
  );

  const persistPriorityChanges = useCallback(
    async (previousPriorityById: Map<number, number>, excludedId?: number) => {
      const { api: currentApi, onLockedError: handleErr } = latestRef.current;
      if (!currentApi?.updateEvenement) return;

      const list = appointmentsRef.current;
      const changedAppointments: Appointment[] = [];

      for (let i = 0; i < list.length; i++) {
        const app = list[i]!;
        if (app.IdPlanningEvenement === excludedId) continue;
        const prevPrio = previousPriorityById.get(app.IdPlanningEvenement);
        if (prevPrio !== undefined && (app.PlanningEvenementPriorite ?? 0) !== prevPrio) {
          changedAppointments.push(app);
        }
      }

      if (changedAppointments.length === 0) return;

      try {
        await Promise.all(
          changedAppointments.map((app) =>
            currentApi.updateEvenement(String(app.IdPlanningEvenement), buildEventApiPayload(app))
          )
        );
      } catch (error) {
        console.error('Erreur lors de la persistance des priorités réorganisées', error);
        handleErr('Les priorités des rendez-vous chevauchants n’ont pas pu être sauvegardées.');
      }
    },
    [appointmentsRef, buildEventApiPayload]
  );

  const getPriorityForNewAppointment = useCallback(
    (employeeId: number, startDate: number, endDate: number, id: number) => {
      const targetEmpId = Number(employeeId);
      let maxPriority = -1;
      const list = appointmentsRef.current;

      for (let i = 0; i < list.length; i++) {
        const app = list[i]!;
        if (
          Number(app.IdEmploye) === targetEmpId &&
          app.DebutPlanningEvenement < endDate &&
          app.FinPlanningEvenement > startDate &&
          app.IdPlanningEvenement !== id
        ) {
          const prio = app.PlanningEvenementPriorite ?? 0;
          if (prio > maxPriority) maxPriority = prio;
        }
      }

      return maxPriority + 1;
    },
    [appointmentsRef]
  );

  // --- GESTION DE L'HISTORIQUE (UNDO) ---
  const saveAppointmentState = useCallback(
    (
      appointment: Appointment | null,
      type: 'create' | 'update' | 'delete' | 'move' | 'resize_split',
      previousAppointment?: Appointment,
      createdAppointments?: Appointment[]
    ) => {
      if (!appointment) return;

      // Ne plus cloner tout appointmentsRef.current à chaque action : inutilisé par undoLastAction
      history.current.push({
        type,
        timestamp: ++timestampCounter.current,
        appointment: { ...appointment },
        previousAppointment: previousAppointment ? { ...previousAppointment } : undefined,
        createdAppointments: createdAppointments ? cloneAppointments(createdAppointments) : undefined,
        appointments: [],
      });

      if (history.current.length > 50) {
        history.current.shift();
      }
      setHistoryVersion((version) => version + 1);
    },
    []
  );

  const applyEventStateToAppointments = useCallback(
    (state: AppointmentState) => {
      const targetEtatId = Number(state.IdPlanningEtat);
      const isLocked =
        state.EstVerrouillePlanningEtat === true || Number(state.EstVerrouillePlanningEtat) === 1;
      const isHatched = Number(state.EstHachurePlanningEtat) === 1;

      let hasChanges = false;
      appointmentsRef.current = appointmentsRef.current.map((appointment) => {
        if (Number(appointment.Etat?.IdPlanningEtat) !== targetEtatId) return appointment;
        hasChanges = true;
        return {
          ...appointment,
          EstVerrouillePlanningEtat: isLocked,
          EstHachurePlanningEtat: isHatched,
          CouleurFondPlanningEtat: state.CouleurFondPlanningEtat,
          CouleurBordurePlanningEtat: state.CouleurBordurePlanningEtat,
          CouleurTextePlanningEtat: state.CouleurTextePlanningEtat,
          Image: state.Image ?? null,
        };
      });

      if (hasChanges) {
        latestRef.current.onUpdate();
      }
    },
    [appointmentsRef]
  );

  const undoLastAction = useCallback(async () => {
    if (history.current.length === 0) return;

    const lastAction = history.current.pop();
    if (!lastAction) return;
    setHistoryVersion((version) => version + 1);

    const { api: currentApi, onUpdate: triggerUpdate } = latestRef.current;
    const before = cloneAppointments(appointmentsRef.current);

    switch (lastAction.type) {
      case 'create': {
        if (lastAction.appointment) {
          const targetId = lastAction.appointment.IdPlanningEvenement;
          appointmentsRef.current = appointmentsRef.current.filter(
            (app) => app.IdPlanningEvenement !== targetId
          );

          const result = await currentApi?.deleteEvenement(String(targetId));
          if (!isApiSuccess(result)) {
            appointmentsRef.current = before;
          }
        }
        break;
      }

      case 'delete': {
        if (lastAction.appointment) {
          appointmentsRef.current = [...appointmentsRef.current, { ...lastAction.appointment }];
          const result = await currentApi?.createEvenement(buildEventApiPayload(lastAction.appointment));
          if (!isApiSuccess(result)) {
            appointmentsRef.current = before;
          }
        }
        break;
      }

      case 'update':
      case 'move': {
        if (lastAction.previousAppointment) {
          const prevApp = lastAction.previousAppointment;
          appointmentsRef.current = appointmentsRef.current.map((app) =>
            app.IdPlanningEvenement === prevApp.IdPlanningEvenement ? { ...prevApp } : app
          );

          const result = await currentApi?.updateEvenement(
            String(prevApp.IdPlanningEvenement),
            buildEventApiPayload(prevApp)
          );
          if (!isApiSuccess(result)) {
            appointmentsRef.current = before;
          }
        }
        break;
      }

      case 'resize_split': {
        if (lastAction.previousAppointment && lastAction.createdAppointments) {
          const prevApp = lastAction.previousAppointment;
          const createdIds = new Set(lastAction.createdAppointments.map((app) => app.IdPlanningEvenement));

          appointmentsRef.current = appointmentsRef.current
            .filter((app) => !createdIds.has(app.IdPlanningEvenement))
            .map((app) => (app.IdPlanningEvenement === prevApp.IdPlanningEvenement ? { ...prevApp } : app));

          try {
            const results = await Promise.all([
              currentApi?.updateEvenement(String(prevApp.IdPlanningEvenement), buildEventApiPayload(prevApp)),
              currentApi?.deleteEvenements(lastAction.createdAppointments.map((app) => String(app.IdPlanningEvenement))),
            ]);
            if (results.some((res) => !isApiSuccess(res))) {
              appointmentsRef.current = before;
            }
          } catch (error) {
            console.error('Error occurred while undoing resize_split:', error);
            appointmentsRef.current = before;
          }
        }
        break;
      }
    }

    triggerUpdate();
  }, [appointmentsRef, buildEventApiPayload]);

  // --- FONCTIONS CRUD INTERNES ---
  const updateAppointmentBounds = useCallback(
    (
      data: { id: number; newStartDate: number; newEndDate: number; newEmployee?: User; annotation?: string; Etiquette?: Tag },
      saveToHistory: boolean = true,
      newPriority?: number,
      syncWithApi: boolean = true,
      reorganizeOverlappingPriorities: boolean = true
    ) => {
      const { id, newStartDate, newEndDate, newEmployee, annotation, Etiquette } = data;
      const numericId = Number(id);
      const appointmentToResize = appointmentsRef.current.find(
        (app) => Number(app.IdPlanningEvenement) === numericId
      );
      if (!appointmentToResize) return;

      const { api: currentApi, onUpdate: triggerUpdate } = latestRef.current;
      const shouldSync = syncWithApi && Boolean(currentApi?.updateEvenement);
      // Ne cloner le tableau entier que si un rollback réseau est possible
      const previousAppointments = shouldSync ? cloneAppointments(appointmentsRef.current) : null;

      if (saveToHistory) {
        saveAppointmentState(appointmentToResize, 'update', { ...appointmentToResize });
      }

      let updatedAppointment: Appointment | undefined;
      appointmentsRef.current = appointmentsRef.current.map((app) => {
        if (Number(app.IdPlanningEvenement) !== numericId) return app;
        updatedAppointment = {
          ...app,
          DebutPlanningEvenement: newStartDate,
          FinPlanningEvenement: newEndDate,
          IdEmploye: newEmployee ? newEmployee.IdPersonnel : app.IdEmploye,
          PlanningEvenementPriorite: newPriority !== undefined ? newPriority : app.PlanningEvenementPriorite,
          AnnotationPlanningEvenement: annotation !== undefined ? annotation : app.AnnotationPlanningEvenement,
          Etiquette,
        };
        return updatedAppointment;
      });

      if (newPriority !== undefined && newEmployee && reorganizeOverlappingPriorities) {
        reorganizePriorities(id, newPriority, newEmployee.IdPersonnel, newStartDate, newEndDate);
        normalizePriorities([Number(newEmployee.IdPersonnel)]);
      }

      if (!shouldSync || !updatedAppointment) return;

      void currentApi
        .updateEvenement(String(id), {
          DebutPlanningEvenement: updatedAppointment.DebutPlanningEvenement,
          FinPlanningEvenement: updatedAppointment.FinPlanningEvenement,
          Type: newEmployee?.Type,
          IdEmploye: newEmployee?.IdPersonnel,
          IdPlanningRessource: updatedAppointment.IdPlanningRessource,
          AnnotationPlanningEvenement: updatedAppointment.AnnotationPlanningEvenement,
          PlanningEvenementPriorite: updatedAppointment.PlanningEvenementPriorite,
          IdPlanningEtiquette: updatedAppointment.Etiquette?.IdPlanningEtiquette,
        })
        .then((resp) => {
          if (!isApiSuccess(resp) && previousAppointments) {
            appointmentsRef.current = previousAppointments;
            triggerUpdate();
          }
        })
        .catch((err) => {
          console.error('Erreur réseau updateEvenement', err);
          if (previousAppointments) {
            appointmentsRef.current = previousAppointments;
            triggerUpdate();
          }
        });
    },
    [appointmentsRef, saveAppointmentState, reorganizePriorities, normalizePriorities]
  );

  const createAppointment = useCallback(
    (
      data: { startDate: number; endDate: number; employeeId: number; ressource: Item; priority: number },
      saveToHistory: boolean = true,
      description?: string,
      syncWithApi: boolean = true
    ): Appointment | null => {
      const { startDate, endDate, employeeId, ressource, priority } = data;
      const { employeesMap: empMap, api: currentApi, onUpdate: triggerUpdate, onLockedError: handleErr } = latestRef.current;

      if (ressource.droits?.canAdd !== true || ressource.droits?.canView !== true) return null;

      const employee = empMap.get(Number(employeeId));
      if (!employee) return null;

      const idTemp = Date.now() + Math.floor(Math.random() * 1000);
      const shouldSync = syncWithApi && Boolean(currentApi?.createEvenement);
      const previousAppointments = shouldSync ? cloneAppointments(appointmentsRef.current) : null;

      const localAppointment: Appointment = {
        IdPlanningEvenement: idTemp,
        AnnotationPlanningEvenement: description || 'Nouveau rendez-vous',
        DebutPlanningEvenement: startDate,
        FinPlanningEvenement: endDate,
        IdEmploye: employeeId,
        IdPlanningRessource: ressource.IdPlanningRessource,
        PlanningEvenementPriorite: priority,
        isLocked: false,
        Etat:{
          IdPlanningEtat: 0,
          EstVerrouillePlanningEtat: false,
          EstHachurePlanningEtat: false,
          CouleurFondPlanningEtat: '',
          CouleurBordurePlanningEtat: '',
          CouleurTextePlanningEtat: '',
          Image: null,
          LibellePlanningEtat: '',
          IdTypeDocument: 0,
        }
      };

      appointmentsRef.current = [...appointmentsRef.current, localAppointment];
      triggerUpdate();

      if (!shouldSync) {
        if (saveToHistory) {
          saveAppointmentState(localAppointment, 'create');
        }
        return localAppointment;
      }

      const payload = {
        AnnotationPlanningEvenement: localAppointment.AnnotationPlanningEvenement,
        DebutPlanningEvenement: startDate,
        FinPlanningEvenement: endDate,
        IdEmploye: employeeId,
        Type: employee.Type,
        IdPlanningRessource: ressource.IdPlanningRessource,
        PlanningEvenementPriorite: priority,
      };

      currentApi
        .createEvenement(payload)
        .then((resp) => {
          try {
            if (isApiSuccess(resp)) {
              const apiData = getApiDataRecord(resp);
              const resources = apiData?.ressources;
              if (Array.isArray(resources)) {
                addMissingResourcesToCache(resources.filter(isItem));
              }

              const responseAppointments = apiData?.appointments;
              const apiCreated = Array.isArray(responseAppointments)
                ? responseAppointments[0]
                : Array.isArray(resp.data)
                  ? resp.data[0]
                  : resp.data;

              if (!isRecord(apiCreated)) return;

              appointmentsRef.current = appointmentsRef.current.map((app) => {
                if (Number(app.IdPlanningEvenement) === Number(idTemp)) {
                  const finalized: Appointment = {
                    ...app,
                    IdPlanningEvenement: Number(apiCreated.IdPlanningEvenement),
                    PlanningEvenementPriorite:
                      typeof apiCreated.PlanningEvenementPriorite === "number"
                        ? apiCreated.PlanningEvenementPriorite
                        : app.PlanningEvenementPriorite,
                  };
                  if (saveToHistory) {
                    saveAppointmentState(finalized, 'create');
                  }
                  return finalized;
                }
                return app;
              });
              triggerUpdate();
              return;
            }

            handleErr(getApiErrorMessage(resp));
            if (previousAppointments) {
              appointmentsRef.current = previousAppointments;
              triggerUpdate();
            }
          } catch (e) {
            console.error('Erreur traitement réponse createEvenement', e);
            if (previousAppointments) {
              appointmentsRef.current = previousAppointments;
              triggerUpdate();
            }
          }
        })
        .catch((err) => {
          console.error('Erreur réseau createEvenement', err);
          if (previousAppointments) {
            appointmentsRef.current = previousAppointments;
            triggerUpdate();
          }
        });

      return localAppointment;
    },
    [appointmentsRef, saveAppointmentState, addMissingResourcesToCache]
  );

  // --- LOGIQUE MÉTIER COMPLEXE (Move, Split, Save) ---
  const moveAppointment = useCallback(
    async (
      data: {
        id: number;
        newStartDate: number;
        newEndDate: number;
        newEmployeeId: number;
        idRessource: number;
        resizeDirection?: 'left' | 'right';
      },
      saveToHistory: boolean = true,
      requestedPriority?: number
    ): Promise<ActionResult> => {
      const {
        id,
        newStartDate,
        newEndDate,
        newEmployeeId,
        idRessource,
        resizeDirection = 'right',
      } = data;

      const {
        employeesMap: empMap,
        timelineState: state,
        api: currentApi,
        onUpdate: triggerUpdate,
        onLockedError: handleErr,
      } = latestRef.current;

      const appointment = appointmentsRef.current.find((app) => app.IdPlanningEvenement === id);
      if (!appointment) return { success: false, message: 'Rendez-vous introuvable.' };

      const employee = empMap.get(Number(newEmployeeId));
      if (!employee) return { success: false, message: 'Employé introuvable.' };

      const ressource = eventsRef.current[Number(idRessource)];
      if (!ressource) return { success: false, message: 'Ressource introuvable.' };
      if (ressource.droits?.canEdit !== true) {
        return { success: false, message: "Vous n'avez pas les droits pour modifier cet événement." };
      }

      const hasSameBounds =
        appointment.DebutPlanningEvenement === newStartDate &&
        appointment.FinPlanningEvenement === newEndDate &&
        Number(appointment.IdEmploye) === Number(newEmployeeId);
      const hasSamePriority =
        requestedPriority === undefined ||
        (appointment.PlanningEvenementPriorite ?? 0) === requestedPriority;

      if (hasSameBounds && hasSamePriority) {
        currentApi?.unlockEvenement(appointment.IdPlanningEvenement).catch((err) => {
          console.error('Erreur lors du déverrouillage du rendez-vous:', err);
        });
        return { success: true, message: 'Aucun changement détecté.' };
      }

      const intervalType = state.isFullDay ? DAY_INTERVALS : HALF_DAY_INTERVALS;
      const days = getWorkedDayIntervals(
        newStartDate,
        newEndDate,
        intervalType,
        state.respectNonWorkingDays,
        (state.isDisplayWeekend && state.includeWeekend) || !state.isDisplayWeekend,
        state.nonWorkingDates
      );

      if (days.length === 0) {
        return { success: false, message: 'Aucun créneau valide pour effectuer cette action.' };
      }

      const previousAppointment = saveToHistory ? { ...appointment } : undefined;
      const previousAppointments = cloneAppointments(appointmentsRef.current)
      const previousPriorities = !currentApi?.updateEvenement
        ? snapshotPriorities(appointmentsRef.current)
        : null;

      const newPriority =
        requestedPriority ?? getPriorityForNewAppointment(newEmployeeId, newStartDate, newEndDate, id);

      const createdAppointments: Appointment[] = [];
      const processIntervals = (startIndex: number, endIndex: number, step: number, mainIndex: number) => {
        const mainDay = days[mainIndex]!;
        const mainStart = resizeDirection === 'left' ? mainDay.start : newStartDate;
        const mainEnd = resizeDirection === 'right' ? mainDay.end : newEndDate;

        updateAppointmentBounds(
          {
            id: appointment.IdPlanningEvenement,
            newStartDate: mainStart,
            newEndDate: mainEnd,
            newEmployee: employee,
            Etiquette: appointment.Etiquette,
            annotation: appointment.AnnotationPlanningEvenement,
          },
          false,
          newPriority,
          false,
          false
        );

        for (let i = startIndex; i !== endIndex; i += step) {
          const day = days[i]!;
          const newApp = createAppointment(
            {
              startDate: day.start,
              endDate: day.end,
              employeeId: newEmployeeId,
              ressource,
              priority: newPriority,
            },
            false,
            appointment.AnnotationPlanningEvenement,
            false
          );
          if (newApp) createdAppointments.push(newApp);
        }
      };

      if (resizeDirection === 'right') {
        processIntervals(1, days.length, 1, 0);
      } else {
        processIntervals(days.length - 2, -1, -1, days.length - 1);
      }

      if (saveToHistory && previousAppointment) {
        const updatedAppointment = appointmentsRef.current.find((app) => app.IdPlanningEvenement === id);
        if (updatedAppointment) {
          const actionType = createdAppointments.length > 0 ? 'resize_split' : 'move';
          saveAppointmentState(updatedAppointment, actionType, previousAppointment, createdAppointments);
        }
      }

      triggerUpdate();

      if (!currentApi?.updateEvenement) {
        if (previousPriorities) {
          await persistPriorityChanges(previousPriorities, id);
        }
        return { success: true };
      }

      const payload = {
        DebutPlanningEvenement: newStartDate,
        FinPlanningEvenement: newEndDate,
        Type: employee.Type,
        IdEmploye: newEmployeeId,
        IdPlanningRessource: ressource.IdPlanningRessource,
        AnnotationPlanningEvenement: appointment.AnnotationPlanningEvenement,
        PlanningEvenementPriorite: newPriority,
        IdPlanningEtiquette: appointment.Etiquette?.IdPlanningEtiquette,
      };

      try {
        const resp = await currentApi.updateEvenement(String(id), payload);
        if (!isApiSuccess(resp)) {
          if (previousAppointments) appointmentsRef.current = previousAppointments;
          triggerUpdate();
          handleErr(getApiErrorMessage(resp));
          return {
            success: false,
            message: getApiErrorMessage(resp),
          };
        }

        const responseData = resp?.data;
        if (Array.isArray(responseData) && responseData.length > 0) {
          const updatesById = new Map<number, Appointment>();
          for (let i = 0; i < responseData.length; i++) {
            const res = responseData[i];
            if (res?.IdPlanningEvenement) {
              updatesById.set(Number(res.IdPlanningEvenement), {
                ...res,
                IdEmploye: Number(res.IdEmploye),
              });
            }
          }
          if (updatesById.size > 0) {
            appointmentsRef.current = appointmentsRef.current.map(
              (app) => updatesById.get(Number(app.IdPlanningEvenement)) ?? app
            );
            triggerUpdate();
          }
        }
        return { success: true };
      } catch (error) {
        console.error('Erreur réseau updateEvenement', error);
        if (previousAppointments) appointmentsRef.current = previousAppointments;
        triggerUpdate();
        handleErr("Impossible de mettre à jour l'événement sur le serveur. Veuillez réessayer.");
        return { success: false, message: 'Erreur réseau' };
      }
    },
    [
      appointmentsRef,
      eventsRef,
      getPriorityForNewAppointment,
      updateAppointmentBounds,
      createAppointment,
      saveAppointmentState,
      persistPriorityChanges,
    ]
  );

  const handleSaveAppointment = useCallback(
    async (
      appointment: Appointment,
      eventUpdate: Item,
      includeNonWorkingDays: boolean,
      type: 'create' | 'update'
    ): Promise<{ success: boolean; message?: string }> => {
      if ('Actif' in eventUpdate && !eventUpdate.Actif) {
        return { success: false, message: 'Cette rubrique est désactivée.' };
      }
      const previousResource = eventsRef.current[Number(appointment.IdPlanningRessource)];
      if (type === 'create' && eventUpdate.droits?.canAdd !== true) {
        return { success: false, message: "Vous n'avez pas les droits pour ajouter cet événement." };
      }
      if (
        type === 'update' &&
        (previousResource?.droits?.canEdit !== true || eventUpdate.droits?.canEdit !== true)
      ) {
        return { success: false, message: "Vous n'avez pas les droits pour modifier cet événement." };
      }
      if (
        type === 'update' &&
        Number(eventUpdate.IdPlanningRessource) !== Number(appointment.IdPlanningRessource) &&
        (eventUpdate.droits?.canAdd !== true || eventUpdate.droits?.canView !== true)
      ) {
        return { success: false, message: "Vous n'avez pas les droits pour ajouter cet événement à cette ressource." };
      }

      const { api: currentApi, employeesMap: empMap, timelineState: state, onUpdate: triggerUpdate } = latestRef.current;

      if (type === 'update' && !currentApi?.updateEvenementAndRessource) {
        return { success: false, message: 'API de mise à jour indisponible.' };
      }
      if (type === 'create' && !currentApi?.createEvenement) {
        return { success: false, message: 'API de création indisponible.' };
      }

      const employee = empMap.get(Number(appointment.IdEmploye));

      try {
        const imgResult = await uploadImageIfNeeded(eventUpdate.Image);
        if (!imgResult.success) {
          return { success: false, message: imgResult.message };
        }
        if (eventUpdate.Image && imgResult.imageId !== undefined) {
          eventUpdate.Image.id = imgResult.imageId;
        }

        const payload = {
          DebutPlanningEvenement: appointment.DebutPlanningEvenement,
          FinPlanningEvenement: appointment.FinPlanningEvenement,
          Type: employee?.Type,
          IdEmploye: employee?.IdPersonnel,
          IdPlanningRessource: eventUpdate.IdPlanningRessource,
          IdPlanningEtat: appointment.Etat?.IdPlanningEtat ?? null,
          AnnotationPlanningEvenement: appointment.AnnotationPlanningEvenement,
          PlanningEvenementPriorite: appointment.PlanningEvenementPriorite,
          IdPlanningEtiquette: appointment.Etiquette?.IdPlanningEtiquette,
          Ressource: {
            CouleurFondPlanningRessource: eventUpdate.CouleurFondPlanningRessource,
            CouleurBordurePlanningRessource: eventUpdate.CouleurBordurePlanningRessource,
            CouleurTextePlanningRessource: eventUpdate.CouleurTextePlanningRessource,
            IdPlanningImage: imgResult.imageId,
          },
        };

        const apiResp =
          type === 'update'
            ? await currentApi.updateEvenementAndRessource(String(appointment.IdPlanningEvenement), payload)
            : await currentApi.createEvenement({
                ...payload,
                IdPlanningEvenement: appointment.IdPlanningEvenement,
              });

        if (!isApiSuccess(apiResp)) {
          return { success: false, message: getApiErrorMessage(apiResp) };
        }

        const apiData = getApiDataRecord(apiResp);
        const resources = apiData?.ressources;
        if (Array.isArray(resources)) {
          addMissingResourcesToCache(resources.filter(isItem));
        }

        const days = getWorkedDayIntervals(
          appointment.DebutPlanningEvenement,
          appointment.FinPlanningEvenement,
          state.isFullDay ? DAY_INTERVALS : HALF_DAY_INTERVALS,
          includeNonWorkingDays || !state.isDisplayWeekend,
          state.includeWeekend || !state.isDisplayWeekend,
          state.nonWorkingDates
        );

        const previousAppointment =
          type === 'update'
            ? appointmentsRef.current.find((app) => app.IdPlanningEvenement === appointment.IdPlanningEvenement)
            : undefined;

        const createdAppointments: Appointment[] = [];
        const createExtraAppointments = (fromIndex = 1) => {
          for (let i = fromIndex; i < days.length; i++) {
            const day = days[i]!;
            const newApp = createAppointment(
              {
                startDate: day.start,
                endDate: day.end,
                employeeId: appointment.IdEmploye as number,
                ressource: eventUpdate,
                priority: appointment.PlanningEvenementPriorite ?? 0,
              },
              false,
              appointment.AnnotationPlanningEvenement,
              false
            );
            if (newApp) createdAppointments.push(newApp);
          }
        };

        if (type === 'update') {
          updateAppointmentBounds(
            {
              id: appointment.IdPlanningEvenement,
              newStartDate: days[0]!.start,
              newEndDate: days[0]!.end,
              newEmployee: employee,
              annotation: appointment.AnnotationPlanningEvenement,
              Etiquette: appointment.Etiquette,
            },
            false,
            appointment.PlanningEvenementPriorite,
            false
          );

          const targetAppId = Number(appointment.IdPlanningEvenement);
          const targetResId = Number(eventUpdate.IdPlanningRessource);
          appointmentsRef.current = appointmentsRef.current.map((currentAppointment) =>
            Number(currentAppointment.IdPlanningEvenement) === targetAppId
              ? {
                  ...currentAppointment,
                  IdPlanningRessource: targetResId,
                  ...(appointment.Etat
                    ? {
                        Etat: {
                          ...currentAppointment.Etat,
                          ...appointment.Etat,
                        },
                      }
                    : {}),
                }
              : currentAppointment
          );

          if (eventsRef.current[targetResId]) {
            eventsRef.current[targetResId] = {
              ...eventsRef.current[targetResId]!,
              CouleurFondPlanningRessource: eventUpdate.CouleurFondPlanningRessource,
              CouleurBordurePlanningRessource: eventUpdate.CouleurBordurePlanningRessource,
              CouleurTextePlanningRessource: eventUpdate.CouleurTextePlanningRessource,
              Image: eventUpdate.Image,
            };
          }

          reorganizePriorities(
            appointment.IdPlanningEvenement,
            appointment.PlanningEvenementPriorite ?? 0,
            appointment.IdEmploye as number,
            days[0]!.start,
            days[0]!.end
          );

          if (days.length > 1) createExtraAppointments(1);
          triggerUpdate();

          if (previousAppointment) {
            const updatedAppointment = appointmentsRef.current.find(
              (app) => app.IdPlanningEvenement === appointment.IdPlanningEvenement
            );
            if (updatedAppointment) {
              saveAppointmentState(
                updatedAppointment,
                createdAppointments.length > 0 ? 'resize_split' : 'update',
                previousAppointment,
                createdAppointments.length > 0 ? createdAppointments : undefined
              );
            }
          }
        } else {
          const createdMain = createAppointment(
            {
              startDate: days[0]!.start,
              endDate: days[0]!.end,
              employeeId: appointment.IdEmploye as number,
              ressource: eventUpdate,
              priority: appointment.PlanningEvenementPriorite ?? 0,
            },
            false,
            appointment.AnnotationPlanningEvenement,
            false
          );

          if (createdMain) {
                const apiData = getApiDataRecord(apiResp);
                const responseAppointments = apiData?.appointments;
                const apiCreated = Array.isArray(responseAppointments)
                  ? responseAppointments[0]
              : Array.isArray(apiResp?.data)
                ? apiResp.data[0]
                    : apiData;

                if (isRecord(apiCreated) && apiCreated.IdPlanningEvenement) {
              const tempId = createdMain.IdPlanningEvenement;
                  createdMain.IdPlanningEvenement = Number(apiCreated.IdPlanningEvenement);
              appointmentsRef.current = appointmentsRef.current.map((app) =>
                app.IdPlanningEvenement === tempId
                      ? { ...app, IdPlanningEvenement: Number(apiCreated.IdPlanningEvenement) }
                  : app
              );
            }
            saveAppointmentState(createdMain, 'create');
          }

          if (days.length > 1) createExtraAppointments(1);
          triggerUpdate();
        }

        return { success: true };
      } catch (error) {
        console.error('Erreur réseau handleSaveAppointment', error);
        const status = (error as { response?: { status?: number } })?.response?.status;
        const serverMessage =
          (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message ??
          (error as { message?: unknown })?.message;

        if (typeof serverMessage === 'string' && serverMessage.trim()) {
          return { success: false, message: serverMessage };
        }

        return {
          success: false,
          message:
            status && status >= 500
              ? 'Une erreur interne est survenue sur le serveur.'
              : "Impossible de sauvegarder l'événement sur le serveur.",
        };
      }
    },
    [
      appointmentsRef,
      eventsRef,
      uploadImageIfNeeded,
      addMissingResourcesToCache,
      createAppointment,
      updateAppointmentBounds,
      reorganizePriorities,
      saveAppointmentState,
    ]
  );

  // --- ACTIONS UTILISATEUR ---
  const handleDeleteAppointmentConfirm = useCallback(
    (appointmentToDelete?: Appointment) => {
      const appointment = appointmentToDelete || latestRef.current.selectedAppointment;
      const id = appointment?.IdPlanningEvenement;
      if (!id) return;
      const resource = eventsRef.current[Number(appointment.IdPlanningRessource)];
      if (resource?.droits?.canDelete !== true) return;

      setAlertState({
        isVisible: true,
        title: "Êtes-vous sûr de vouloir supprimer ce rendez-vous ?",
        onConfirm: () => {
          const currentResource = eventsRef.current[Number(appointment.IdPlanningRessource)];
          if (currentResource?.droits?.canDelete !== true) {
            setAlertState((prev) => ({ ...prev, isVisible: false }));
            return;
          }
          const { api: currentApi, onUpdate: triggerUpdate } = latestRef.current;
          const appointmentInRef = appointmentsRef.current.find((app) => app.IdPlanningEvenement === id);
          if (appointmentInRef) {
            saveAppointmentState(appointmentInRef, 'delete');
          }

          const hasDeleteApi = Boolean(currentApi?.deleteEvenement);
          const previousAppointments = hasDeleteApi ? cloneAppointments(appointmentsRef.current) : null;
          const previousPriorities = hasDeleteApi ? snapshotPriorities(appointmentsRef.current) : null;

          appointmentsRef.current = appointmentsRef.current.filter((app) => app.IdPlanningEvenement !== id);
          normalizePriorities(appointmentInRef ? [Number(appointmentInRef.IdEmploye)] : undefined);
          triggerUpdate();

          if (hasDeleteApi) {
            void currentApi
              .deleteEvenement(String(id))
              .then((resp) => {
                if (isApiSuccess(resp)) {
                  if (previousPriorities) void persistPriorityChanges(previousPriorities, id);
                  return;
                }
                if (previousAppointments) appointmentsRef.current = previousAppointments;
                triggerUpdate();
              })
              .catch((err) => {
                console.error('Erreur réseau deleteEvenement', err);
                if (previousAppointments) appointmentsRef.current = previousAppointments;
                triggerUpdate();
              });
          }

          setIsModalOpen(false);
          setSelectedAppointment(null);
          setAlertState((prev) => ({ ...prev, isVisible: false }));
        },
        onCancel: () => {
          latestRef.current.api?.unlockEvenement(id).catch((err) => {
            console.error('Erreur lors du déverrouillage du rendez-vous:', err);
          });
          setAlertState((prev) => ({ ...prev, isVisible: false }));
        },
        fetchToLockAppointment: async () => {
          await latestRef.current.api?.lockEvenement(id);
        },
      });
    },
    [appointmentsRef, eventsRef, saveAppointmentState, normalizePriorities, persistPriorityChanges]
  );

  const handleDivideAppointment = useCallback(
    async (appointment: Appointment) => {
      const resource = eventsRef.current[Number(appointment.IdPlanningRessource)];
      if (resource?.droits?.canEdit !== true) return;
      const { timelineState: state, employeesMap: empMap, api: currentApi, onUpdate: triggerUpdate } = latestRef.current;
      const id = appointment.IdPlanningEvenement;
      const { DebutPlanningEvenement: startDate, FinPlanningEvenement: endDate, IdEmploye: employeeId } = appointment;

      const allDates = eachDayOfInterval({ start: startDate, end: endDate });
      const skipWeekend = !state.isDisplayWeekend && !state.includeWeekend;
      const validDates = skipWeekend
        ? allDates.filter((date) => !isWeekend(date.getTime()))
        : allDates;

      if (validDates.length === 0) return;

      const intervalsPerDay = state.isFullDay ? 1 : 2;
      const totalIntervals = validDates.length * intervalsPerDay;
      const halfIntervals = Math.floor(totalIntervals / 2);
      const splitDayIndex = Math.floor(halfIntervals / intervalsPerDay);
      const splitDateObj = validDates[splitDayIndex];
      if (!splitDateObj) return;

      let splitDate = splitDateObj.getTime();
      if (!state.isFullDay && halfIntervals % 2 !== 0) {
        splitDate += 12 * 60 * 60 * 1000;
      }

      const employee = empMap.get(Number(employeeId));
      const ressource = eventsRef.current[Number(appointment.IdPlanningRessource)];
      if (!employee || !ressource) return;

      const previousAppointments = cloneAppointments(appointmentsRef.current);
      const originalAppointment = { ...appointment };

      updateAppointmentBounds(
        {
          id,
          newStartDate: startDate,
          newEndDate: splitDate,
          newEmployee: employee,
        },
        false,
        appointment.PlanningEvenementPriorite,
        false
      );

      const newAppointment = createAppointment(
        {
          startDate: splitDate,
          endDate,
          employeeId: employee.IdPersonnel as number,
          ressource,
          priority: appointment.PlanningEvenementPriorite ?? 0,
        },
        false,
        appointment.AnnotationPlanningEvenement,
        false
      );

      if (!newAppointment) {
        appointmentsRef.current = previousAppointments;
        triggerUpdate();
        return;
      }

      triggerUpdate();

      try {
        const resp = await currentApi?.divideEvenement?.(String(id), { DateCoupure: splitDate });
        if (isApiSuccess(resp)) {
          const apiData = getApiDataRecord(resp);
          const newId = apiData?.NouvelIdEvenement;
          if (typeof newId === "number" || typeof newId === "string") {
            const tempId = Number(newAppointment.IdPlanningEvenement);
            appointmentsRef.current = appointmentsRef.current.map((app) =>
              Number(app.IdPlanningEvenement) === tempId
                ? { ...app, IdPlanningEvenement: Number(newId) }
                : app
            );
          }
          triggerUpdate();

          const modifiedOriginal = appointmentsRef.current.find((app) => app.IdPlanningEvenement === id);
          if (modifiedOriginal) {
            saveAppointmentState(originalAppointment, 'resize_split', originalAppointment, [newAppointment]);
          }
        } else {
          appointmentsRef.current = previousAppointments;
          triggerUpdate();
        }
      } catch (err) {
        console.error('Erreur réseau divideEvenement', err);
        appointmentsRef.current = previousAppointments;
        triggerUpdate();
      }

      setIsModalOpen(false);
      setSelectedAppointment(null);
    },
    [appointmentsRef, eventsRef, updateAppointmentBounds, createAppointment, saveAppointmentState]
  );

  const handleDivideConfirm = useCallback(
    async (appointment: Appointment) => {
      const resource = eventsRef.current[Number(appointment.IdPlanningRessource)];
      if (resource?.droits?.canEdit !== true) return;
      setAlertState({
        isVisible: true,
        title: "Êtes-vous sûr de vouloir diviser ce rendez-vous ?",
        onConfirm: () => {
          void handleDivideAppointment(appointment);
          setAlertState((prev) => ({ ...prev, isVisible: false }));
        },
        onCancel: () => {
          latestRef.current.api?.unlockEvenement(appointment.IdPlanningEvenement).catch((err) => {
            console.error('Erreur lors du déverrouillage du rendez-vous:', err);
          });
          setAlertState((prev) => ({ ...prev, isVisible: false }));
        },
        fetchToLockAppointment: async () => {
          await latestRef.current.api?.lockEvenement(appointment.IdPlanningEvenement);
        },
      });
    },
    [eventsRef, handleDivideAppointment]
  );

  const createRepeatedAppointments = useCallback(
    (params: RepeatAppointmentParams): Appointment[] => {
      const {
        appointment,
        repeatInterval,
        repeatCount,
        endDate,
        numberCount,
        isFullDay,
        nonWorkingDates,
        includeWeekend,
        includeNonWorkingDays,
      } = params;

      const startDateOriginal = appointment.DebutPlanningEvenement;
      const diff = appointment.FinPlanningEvenement - startDateOriginal;
      const intervals = isFullDay ? DAY_INTERVALS : HALF_DAY_INTERVALS;
      const empId = Number(appointment.IdEmploye);
      const description = appointment.AnnotationPlanningEvenement || 'Description du rendez-vous répété';
      const newAppointments: Appointment[] = [];

      const computePriorityForSlot = (start: number, end: number) => {
        const basePriority = getPriorityForNewAppointment(empId, start, end, -1);
        let maxGeneratedPriority = -1;
        for (let i = 0; i < newAppointments.length; i++) {
          const generated = newAppointments[i]!;
          if (generated.DebutPlanningEvenement < end && generated.FinPlanningEvenement > start) {
            const prio = generated.PlanningEvenementPriorite ?? 0;
            if (prio > maxGeneratedPriority) maxGeneratedPriority = prio;
          }
        }
        return Math.max(basePriority, maxGeneratedPriority + 1);
      };

      const processOccurrence = (rawStart: number): number => {
        const newStartDate = getNextWorkedDay(rawStart, intervals, nonWorkingDates);
        const newEndDate = newStartDate + diff;
        const days = getWorkedDayIntervals(
          newStartDate,
          newEndDate,
          intervals,
          includeNonWorkingDays,
          includeWeekend,
          nonWorkingDates,
          false
        );

        for (let j = 0; j < days.length; j++) {
          const day = days[j]!;
          newAppointments.push({
            IdPlanningEvenement: -1,
            AnnotationPlanningEvenement: description,
            DebutPlanningEvenement: day.start,
            FinPlanningEvenement: day.end,
            IdEmploye: appointment.IdEmploye,
            IdPlanningRessource: appointment.IdPlanningRessource,
            PlanningEvenementPriorite: computePriorityForSlot(day.start, day.end),
            isLocked: false
          });
        }

        return advanceDateByInterval(newStartDate, repeatInterval, numberCount || 1);
      };

      let currentStartDate = getNextWorkedDay(
        advanceDateByInterval(startDateOriginal, repeatInterval, numberCount || 0),
        intervals,
        nonWorkingDates
      );

      if (repeatCount) {
        for (let i = 0; i < repeatCount; i++) {
          currentStartDate = processOccurrence(currentStartDate);
        }
      } else if (endDate) {
        while (currentStartDate <= endDate) {
          currentStartDate = processOccurrence(currentStartDate);
        }
      }

      return newAppointments;
    },
    [getPriorityForNewAppointment]
  );

  const handleRepeat = useCallback(async (): Promise<ActionResult> => {
    const {
      repeatData: rData,
      selectedAppointment: selApp,
      timelineState: state,
      employeesMap: empMap,
      api: currentApi,
      onUpdate: triggerUpdate,
    } = latestRef.current;

    if (!rData || !selApp) {
      return { success: false, message: 'Aucun rendez-vous sélectionné pour la répétition.' };
    }
    const resource = eventsRef.current[Number(selApp.IdPlanningRessource)];
    if (resource?.droits?.canAdd !== true) {
      return { success: false, message: "Vous n'avez pas les droits pour ajouter cet événement." };
    }
    if (!currentApi?.repeatEvenement) {
      return { success: false, message: 'API de répétition indisponible.' };
    }

    const newAppointments = createRepeatedAppointments({
      appointment: selApp,
      repeatInterval: rData.repeatInterval,
      repeatCount: rData.repeatCount ?? 0,
      endDate: rData.endDate ?? undefined,
      numberCount: rData.numberCount,
      isFullDay: state.isFullDay,
      nonWorkingDates: state.nonWorkingDates,
      includeWeekend: state.includeWeekend,
      includeNonWorkingDays: state.respectNonWorkingDays,
    });

    const payloads = {
      IdPlanningEvenement: Number(selApp.IdPlanningEvenement),
      Type: empMap.get(Number(selApp.IdEmploye))?.Type,
      IdEmploye: Number(selApp.IdEmploye),
      IdPlanningRessource: Number(selApp.IdPlanningRessource),
      AnnotationPlanningEvenement: selApp.AnnotationPlanningEvenement,
      Date: newAppointments.map((app) => ({
        DebutPlanningEvenement: app.DebutPlanningEvenement,
        FinPlanningEvenement: app.FinPlanningEvenement,
      })),
    };

    try {
      const resp = await currentApi.repeatEvenement(payloads);
      if (isApiSuccess(resp)) {
        const apiData = getApiDataRecord(resp);
        const resources = apiData?.ressources;
        if (Array.isArray(resources)) {
          addMissingResourcesToCache(resources.filter(isItem));
        }

        const createdAppointments = apiData?.appointments;
        if (Array.isArray(createdAppointments)) {
          const repeatedAppointments: Appointment[] = createdAppointments
            .filter(isRecord)
            .map((apiApp, index) => {
            const localApp = newAppointments[index];
            return {
              ...(localApp ?? {}),
              ...apiApp,
              IdPlanningEvenement: Number(apiApp.IdPlanningEvenement),
              IdEmploye: Number(apiApp.IdEmploye ?? localApp?.IdEmploye ?? selApp.IdEmploye),
              IdPlanningRessource: Number(
                apiApp.IdPlanningRessource ?? localApp?.IdPlanningRessource ?? selApp.IdPlanningRessource
              ),
              isLocked: localApp?.isLocked ?? false,
              PlanningEvenementPriorite:
                typeof apiApp.PlanningEvenementPriorite === "number"
                  ? apiApp.PlanningEvenementPriorite
                  : 0,
            };
          });

          appointmentsRef.current = [...appointmentsRef.current, ...repeatedAppointments];
          triggerUpdate();
          setRepeatData(null);
          return { success: true };
        }
        return { success: false, message: 'Réponse serveur invalide lors de la répétition.' };
      }

      return { success: false, message: getApiErrorMessage(resp) };
    } catch (err) {
      console.error('Erreur réseau repeatEvenement', err);
      return { success: false, message: 'Impossible de créer les rendez-vous répétés sur le serveur' };
    }
  }, [appointmentsRef, eventsRef, addMissingResourcesToCache, createRepeatedAppointments]);

  const handleExtend = useCallback(async (): Promise<ActionResult> => {
    const { extendData: extDate, selectedAppointment: selApp } = latestRef.current;
    if (!extDate || !selApp) {
      return { success: false, message: 'Aucun rendez-vous sélectionné pour la prolongation.' };
    }

    const ressource = eventsRef.current[Number(selApp.IdPlanningRessource)];
    if (!ressource) {
      return { success: false, message: 'Ressource introuvable. Le rendez-vous ne peut pas être étendu.' };
    }

    const result = await moveAppointment({
      id: selApp.IdPlanningEvenement,
      newStartDate: selApp.DebutPlanningEvenement,
      newEndDate: extDate,
      newEmployeeId: selApp.IdEmploye as number,
      idRessource: ressource.IdPlanningRessource,
      resizeDirection: selApp.FinPlanningEvenement < extDate ? 'right' : 'left',
    });

    if (!result.success) return result;

    setExtendData(null);
    return { success: true };
  }, [eventsRef, moveAppointment]);

  // --- INTERACTION EXTERNE (Drag & Drop, Search) ---
  const createAppointmentFromDrag = useCallback(
    async (
      item: Item,
      date: number,
      intervalName: "morning" | "afternoon" | "day",
      employeeId: number,
      priority: number
    ) => {
      const interval =
        intervalName === "day"
          ? DAY_INTERVALS[0]!
          : intervalName === "morning"
            ? HALF_DAY_INTERVALS[0]!
            : HALF_DAY_INTERVALS[1]!;

      const startDate = new Date(date).setHours(interval.startHour, 0, 0, 0);
      const endDate = new Date(date).setHours(interval.endHour);

      createAppointment({ startDate, endDate, employeeId, ressource: item, priority }, true);

      latestRef.current.setIsSearchOverlayOpen(false);
      latestRef.current.setDimensionsSearchInput('');
    },
    [createAppointment]
  );

  const handleSearchItemAction = useCallback(
    (event: Item) => {
      const { selectedCell: cell, timelineState: state } = latestRef.current;
      if (!cell) return;
      if ('Actif' in event && !event.Actif) return;

      const durationMs = state.isFullDay
        ? 23 * 60 * 60 * 1000 + 59 * 60 * 1000 + 59 * 1000
        : 11 * 60 * 60 * 1000 + 59 * 60 * 1000 + 59 * 1000;

      createAppointment(
        {
          startDate: cell.date,
          endDate: cell.date + durationMs,
          employeeId: cell.employeeId,
          ressource: event,
          priority: 0,
        },
        true
      );
    },
    [createAppointment]
  );

  // --- PRESSE-PAPIER ---
  const copyAppointmentToClipboard = useCallback((app: Appointment) => {
    if (app) {
      clipboardAppointment.current = app;
      return clipboardAppointment.current;
    }
    return null;
  }, []);

  const pasteAppointment = useCallback(
    async (targetCell?: { employeeId: number; date: number } | null) => {
      const {
        selectedCell: currentCell,
        timelineState: state,
        employeesMap: empMap,
        api: currentApi,
        onUpdate: triggerUpdate,
      } = latestRef.current;
      const cell = targetCell || currentCell;
      const copied = clipboardAppointment.current;
      if (!copied || !cell || !currentApi?.createEvenement) return;
      const resource = eventsRef.current[Number(copied.IdPlanningRessource)];
      if (resource?.droits?.canAdd !== true) return;

      const diff = copied.FinPlanningEvenement - copied.DebutPlanningEvenement;
      const newStartDate = cell.date;
      const newEndDate = newStartDate + diff;

      const days = getWorkedDayIntervals(
        newStartDate,
        newEndDate,
        state.isFullDay ? DAY_INTERVALS : HALF_DAY_INTERVALS,
        state.respectNonWorkingDays,
        state.includeWeekend,
        state.nonWorkingDates,
        false
      );

      if (days.length === 0) return;

      const employeeType = empMap.get(Number(cell.employeeId))?.Type;

      try {
        const results = await Promise.all(
          days.map(async (day) => {
            const payload = {
              DebutPlanningEvenement: day.start,
              FinPlanningEvenement: day.end,
              Type: employeeType,
              IdEmploye: cell.employeeId,
              AnnotationPlanningEvenement: copied.AnnotationPlanningEvenement,
              IdPlanningRessource: copied.IdPlanningRessource,
            };

            const resp = await currentApi.createEvenement(payload);
            if (!isApiSuccess(resp)) return [];

            const apiData = getApiDataRecord(resp);
            const resources = apiData?.ressources;
            if (Array.isArray(resources)) {
              addMissingResourcesToCache(resources.filter(isItem));
            }

            const responseAppointments = Array.isArray(apiData?.appointments)
              ? apiData.appointments
              : Array.isArray(resp?.data)
                ? resp.data
                : apiData
                  ? [apiData]
                  : [];

            return responseAppointments
              .filter(isRecord)
              .map((app) => ({
                ...app,
                IdPlanningEvenement: Number(app.IdPlanningEvenement),
                DebutPlanningEvenement: Number(app.DebutPlanningEvenement ?? payload.DebutPlanningEvenement),
                FinPlanningEvenement: Number(app.FinPlanningEvenement ?? payload.FinPlanningEvenement),
                IdEmploye: Number(app.IdEmploye ?? payload.IdEmploye),
                IdPlanningRessource: Number(app.IdPlanningRessource ?? payload.IdPlanningRessource),
                AnnotationPlanningEvenement:
                  typeof app.AnnotationPlanningEvenement === "string"
                    ? app.AnnotationPlanningEvenement
                    : copied.AnnotationPlanningEvenement,
                isLocked: false,
              }));
          })
        );

        const createdAppointments: Appointment[] = results.flat();
        if (createdAppointments.length === 0) return;

        for (let i = 0; i < createdAppointments.length; i++) {
          saveAppointmentState(createdAppointments[i]!, 'create');
        }

        appointmentsRef.current = [...appointmentsRef.current, ...createdAppointments];
        triggerUpdate();
      } catch (err) {
        console.error('Erreur réseau pasteAppointment/createEvenement', err);
      }
    },
    [appointmentsRef, eventsRef, addMissingResourcesToCache, saveAppointmentState]
  );

  // --- GESTION DES RESSOURCES ---
  const handleOpenEditModal = useCallback(
    async (appointment: Appointment) => {
      const isCreatingResource = appointment.IdPlanningEvenement === -1;
      const defaultItem: Item = {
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
        Image: null,
        droits: {
          canAdd: true,
          canEdit: true,
          canDelete: true,
          canView: true,
        },
      };
      let item = eventsRef.current[Number(appointment.IdPlanningRessource)] || defaultItem;

      if (isCreatingResource) {
        try {
          const result = await displaySettingsService.getDisplaySettings();
          if (result?.success === false) {
            throw new Error(result.message || 'Impossible de récupérer les paramètres d’affichage.');
          }

          const settings = result?.data;
          const defaultImage = settings?.ImageParDefaut;
          const imageId = defaultImage ? Number(defaultImage.id) : NaN;

          item = {
            ...item,
            CouleurFondPlanningRessource: settings?.CouleurFondParDefaut || item.CouleurFondPlanningRessource,
            CouleurBordurePlanningRessource: settings?.CouleurBordureParDefaut || item.CouleurBordurePlanningRessource,
            CouleurTextePlanningRessource: settings?.CouleurTexteParDefaut || item.CouleurTextePlanningRessource,
            ...(defaultImage && Number.isFinite(imageId)
              ? { Image: { id: imageId, image: defaultImage.url } }
              : {}),
          };
        } catch (error) {
          console.error('Erreur lors de la récupération des paramètres d’affichage par défaut', error);
        }
      }

      setSelectedAppointment(appointment);
      setSelectedItem(item);
      setIsModalOpen(true);
    },
    [eventsRef]
  );

  const handleAddManualRessource = useCallback(
    async (dimension: AutreItem): Promise<{ success: boolean; message?: string }> => {
      const tempId = Date.now();
      const newItem =
        dimension.Type === 'Rubrique Perso'
          ? { ...dimension, IdPlanningRessource: tempId, isManual: true }
          : { ...dimension, IdPlanningRessource: tempId };

      eventsRef.current[tempId] = newItem;

      try {
        const imgResult = await uploadImageIfNeeded(dimension.Image);
        if (!imgResult.success) {
          delete eventsRef.current[tempId];
          return { success: false, message: imgResult.message };
        }

        const apiPayload = {
          CodePlanningRessource: dimension.CodePlanningRessource,
          LibellePlanningRessource: dimension.LibellePlanningRessource,
          CouleurFondPlanningRessource: dimension.CouleurFondPlanningRessource,
          CouleurBordurePlanningRessource: dimension.CouleurBordurePlanningRessource,
          CouleurTextePlanningRessource: dimension.CouleurTextePlanningRessource,
          Actif: dimension.Actif,
          IdPlanningImage: imgResult.imageId,
        };

        const result = await ressourceService.addRessourceManual(apiPayload);
        if (isApiSuccess(result) && result.data) {
          const newId = Number(result.data);
          eventsRef.current[newId] = {
            ...eventsRef.current[tempId]!,
            IdPlanningRessource: newId,
            ...(newItem.Image && imgResult.imageId !== undefined
              ? { Image: { ...newItem.Image, id: imgResult.imageId } }
              : {}),
          };
          if (tempId !== newId) {
            delete eventsRef.current[tempId];
          }
        } else {
          delete eventsRef.current[tempId];
          return {
            success: false,
            message: result?.message || "Le serveur a refusé l'ajout de la ressource.",
          };
        }
      } catch (error) {
        delete eventsRef.current[tempId];
        console.error("Erreur réseau lors de l'ajout de la ressource", error);
        return { success: false, message: error instanceof Error ? error.message : 'Erreur inconnue' };
      }

      setIsModalOpen(false);
      latestRef.current.onUpdate();
      return { success: true };
    },
    [eventsRef, uploadImageIfNeeded]
  );

  const handleEditRessource = useCallback(
    async (dimension: Item, options?: { closeModal?: boolean }): Promise<{ success: boolean; message?: string }> => {
      try {
        const imgResult = await uploadImageIfNeeded(dimension.Image);
        if (!imgResult.success) {
          return { success: false, message: imgResult.message };
        }
        if (dimension.Image && imgResult.imageId !== undefined) {
          dimension.Image.id = imgResult.imageId;
        }

        const apiPayload = {
          CouleurFondPlanningRessource: dimension.CouleurFondPlanningRessource,
          CouleurBordurePlanningRessource: dimension.CouleurBordurePlanningRessource,
          CouleurTextePlanningRessource: dimension.CouleurTextePlanningRessource,
          EstPlanifiablePlanningRessource: dimension.EstPlanifiablePlanningRessource,
          ...(dimension.Type === 'Rubrique Perso'
            ? {
                CodePlanningRessource: dimension.CodePlanningRessource,
                LibellePlanningRessource: dimension.LibellePlanningRessource,
                Actif: dimension.Actif,
              }
            : {}),
          IdPlanningImage: imgResult.imageId,
        };

        const result = await ressourceService.editRessource(dimension.IdPlanningRessource, apiPayload);
        if (!isApiSuccess(result)) {
          return {
            success: false,
            message: result?.message || 'Le serveur a refusé la modification de la ressource.',
          };
        }
      } catch (error) {
        console.error('Erreur réseau lors de la modification de la ressource', error);
        return { success: false, message: 'Erreur réseau' };
      }

      resourceRefreshPendingRef.current = true;
      if (options?.closeModal !== false) {
        setIsModalOpen(false);
      }
      return { success: true };
    },
    [uploadImageIfNeeded]
  );

  const handleDeleteManualRessource = useCallback(
    (dimensionId: number, forceDelete: boolean = false) => {
      const targetId = Number(dimensionId);
      const isUsedInPlanning = appointmentsRef.current.some(
        (appointment) => Number(appointment.IdPlanningRessource) === targetId
      );

      if (isUsedInPlanning && !forceDelete) {
        return {
          success: false,
          requiresConfirmation: true,
          isUsedInPlanning: true,
          message: 'Cette rubrique est utilisée dans le planning.',
        };
      }

      if (!forceDelete) {
        return {
          success: false,
          requiresConfirmation: true,
          isUsedInPlanning: false,
          message: "Cette rubrique n'est pas utilisée dans le planning. Voulez-vous la supprimer ?",
        };
      }

      delete eventsRef.current[targetId];
      appointmentsRef.current = appointmentsRef.current.filter(
        (appointment) => Number(appointment.IdPlanningRessource) !== targetId
      );

      latestRef.current.onUpdate();
      return {
        success: true,
        requiresConfirmation: false,
        isUsedInPlanning: false,
        message: 'Rubrique supprimée avec succès.',
      };
    },
    [appointmentsRef, eventsRef]
  );

  const handleDeactivateDimension = useCallback(
    (dimensionId: number) => {
      const targetId = Number(dimensionId);
      if (eventsRef.current[targetId]) {
        eventsRef.current[targetId] = {
          ...eventsRef.current[targetId]!,
          Actif: false,
        } as Item;
      }
      latestRef.current.onUpdate();
      return {
        success: true,
        message: 'Rubrique désactivée avec succès. Elle reste visible mais ne peut plus être utilisée.',
      };
    },
    [eventsRef]
  );

  const applyDisplaySettingsToAllEvents = useCallback(
    async (_value: DisplaySettings): Promise<{ success: boolean; message?: string }> => {
      try {
        const result = await ressourceService.appliedEvenementDefaultSettings(Object.keys(eventsRef.current));
        if (!isApiSuccess(result)) {
          return {
            success: false,
            message: result?.message || "Erreur lors de l'application des paramètres par défaut aux événements",
          };
        }

        const data = result?.data;
        if (Array.isArray(data)) {
          for (let i = 0; i < data.length; i++) {
            const eventUpdate = data[i];
            const eventId = Number(eventUpdate.IdPlanningRessource);
            if (eventsRef.current[eventId]) {
              eventsRef.current[eventId] = {
                ...eventsRef.current[eventId]!,
                CouleurFondPlanningRessource: eventUpdate.CouleurFondPlanningRessource,
                CouleurBordurePlanningRessource: eventUpdate.CouleurBordurePlanningRessource,
                CouleurTextePlanningRessource: eventUpdate.CouleurTextePlanningRessource,
                Image: eventUpdate.Image,
              };
            }
          }
        }

        latestRef.current.onUpdate();
        return { success: true };
      } catch (err) {
        console.error("Erreur réseau lors de l'application des paramètres par défaut aux événements", err);
        return {
          success: false,
          message: "Erreur réseau lors de l'application des paramètres par défaut aux événements",
        };
      }
    },
    [eventsRef]
  );

  const canUndo = historyVersion > 0;

  return useMemo(
    () => ({
      // États exposés
      selectedAppointment,
      setSelectedAppointment,
      selectedCell,
      setSelectedCell,
      isModalOpen,
      setIsModalOpen,
      repeatData,
      setRepeatData,
      extendData,
      setExtendData,
      alertState,
      setAlertState,
      newAppointmentInfo,
      setNewAppointmentInfo,
      selectedItem,
      setSelectedItem,
      selectedEmployee,
      setSelectedEmployee,
      clipboardAppointment: clipboardAppointment.current,

      // Méthodes principales
      handleSaveAppointment,
      applyEventStateToAppointments,
      moveAppointment,
      createAppointmentFromDrag,
      handleOpenEditModal,
      handleAddManualRessource,
      handleEditRessource,
      handleDeleteManualRessource,
      handleDeactivateDimension,
      applyDisplaySettingsToAllEvents,

      // Actions Spécifiques
      handleDeleteAppointmentConfirm,
      handleDivideConfirm,
      handleRepeat,
      handleExtend,
      handleSearchItemAction,

      // Utils
      undoLastAction,
      canUndo,
      copyAppointmentToClipboard,
      pasteAppointment,
    }),
    [
      selectedAppointment,
      selectedCell,
      isModalOpen,
      repeatData,
      extendData,
      alertState,
      newAppointmentInfo,
      selectedItem,
      selectedEmployee,
      canUndo,
      handleSaveAppointment,
      applyEventStateToAppointments,
      moveAppointment,
      createAppointmentFromDrag,
      handleOpenEditModal,
      handleAddManualRessource,
      handleEditRessource,
      handleDeleteManualRessource,
      handleDeactivateDimension,
      applyDisplaySettingsToAllEvents,
      handleDeleteAppointmentConfirm,
      handleDivideConfirm,
      handleRepeat,
      handleExtend,
      handleSearchItemAction,
      undoLastAction,
      copyAppointmentToClipboard,
      pasteAppointment,
    ]
  );
};