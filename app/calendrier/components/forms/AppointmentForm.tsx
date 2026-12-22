"use client";
import React, { useState, memo, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  HalfDayInterval,
  Item,
  CommonPaieAttributs,
  User,
  Tag,
  AutreItem,
  Appointment,
  AppointmentState,
  DroitsRessource,
  ImageType,
} from '../../types';
import { format } from 'date-fns';
import { isHoliday, isWeekend, eachDayOfInterval } from '../../utils/dates';
import { AppointmentItem } from '../index';
import FormHeader, { ColorConfig, ResourceField } from './FormHeader';
import DateTimeSelector, { TimeInterval } from './DateTimeSelector';
import PermissionsPanel, { UserWithPermission } from './PermissionsPanel';
import TagsManager from './TagsManager';
import {
  FormPreview,
  EmployeeSelector,
  AnnotationsField,
  ExpandButton,
  ActionButtons,
  Employee,
} from './FormComponents';
import { useModalContext } from '@/app/calendrier/components/modals/Modal';
import ressourceService from '@/app/service/ressource.service';
import employeeService from '@/app/service/employee.service';
import { useAuth } from '@/app/calendrier/hooks/utils/AuthContext';
import { ColorHexInput } from '../ui';
import DeleteModal from '../modals/DeleteModal';
import AppointmentStatesManager from './AppointmentStatesManager';

interface AppointmentFormProps {
  appointments: Appointment[];
  appointment: Appointment;
  item: Item;
  initialEmployeeId?: number | null;
  employees: User[];
  HALF_DAY_INTERVALS: HalfDayInterval[];
  isFullDay: boolean;
  nonWorkingDates: Record<string, { Id: number; TypeJourCode: string }>;
  isReducedVersion?: boolean;
  isMobile?: boolean;
  resourceEditMode?: 'createRessource' | 'editRessource' | 'editAppointment' | null;
  tagPlacement?: 'hover' | 'fixed';
  onSave: (
    appointment: Appointment,
    eventType: Item,
    includeAllNonWorkingDays: boolean,
    type: 'create' | 'update'
  ) => Promise<{ success: boolean; message?: string }>;
  onClose: () => void;
  handleOpenImageModal: (itemId: number) => void;
  onDirtyChange?: (isDirty: boolean) => void;
  handleAddManualRessource: (dimension: AutreItem) => Promise<{ success: boolean; message?: string }>;
  handleEditRessource: (dimension: Item, options?: { closeModal?: boolean }) => Promise<{ success: boolean; message?: string }>;
  onRemoveTagFromAppointments?: (tagId: number) => Promise<any>;
  onAddTagToResource?: (tag: any) => Promise<any>;
  onFetchTagsForResource?: (idRessource: number) => Promise<any>;
  onFetchEventAndRessource?: (idEvent: number) => Promise<any>;
  onFetchEventStates?: (type: Item['Type']) => Promise<any>;
  onSaveEventState?: (id: number, state: Record<string, unknown>) => Promise<any>;
  onCreateEventState?: (
    type: Item['Type'],
    state: Omit<AppointmentState, 'IdPlanningEtat' | 'Image' | 'IdTypeDocument'> & {
      IdImagePlanningEtat?: string | null;
    }
  ) => Promise<any>;
  onDeleteEventState?: (id: number) => Promise<any>;
  onCheckEventStateDeleteImpact?: (id: number) => Promise<any>;
  onDeactivateEventState?: (id: number) => Promise<any>;
  onEventStateUpdated?: (state: AppointmentState) => void;
  onOpenStateImageSelector?: (
    actualImage: ImageType | null,
    onSelect: (image: ImageType) => void
  ) => void;
  onFetchRessourceById?: (idRessource: number) => Promise<any>;
  onLockedError?: (message: string) => void;
  onFetchPermissions?: (
    idRessource: number,
    typeRessource: 'Paie' | 'Rubrique Perso'
  ) => Promise<any>;
  onSetPermissions?: (
    idRessource: number,
    typeRessource: 'Paie' | 'Rubrique Perso',
    data: { IdPersonnel: number; droits: DroitsRessource }[]
  ) => Promise<any>;
  loadingFallback?: React.ReactNode;
  isExpand?: boolean;
}

const APPOINTMENT_DIRTY_KEYS = [
  'IdPlanningEvenement',
  'AnnotationPlanningEvenement',
  'IdEmploye',
  'IdPlanningRessource',
  'Etiquette',
  'PlanningEvenementPriorite',
  'DebutPlanningEvenement',
  'FinPlanningEvenement',
  'Etat',
] as const satisfies readonly (keyof Appointment)[];

const RESOURCE_PERMISSION_KEYS = [
  'canAdd',
  'canEdit',
  'canDelete',
  'canView',
] as const satisfies readonly (keyof DroitsRessource)[];

const EMPTY_EVENT_STATE: AppointmentState = {
  IdPlanningEtat: 0,
  IdTypeDocument: 0,
  EstVerrouillePlanningEtat: 0,
  EstHachurePlanningEtat: 0,
  LibellePlanningEtat: '',
  CouleurFondPlanningEtat: null,
  CouleurBordurePlanningEtat: null,
  CouleurTextePlanningEtat: null,
  Image: null,
};

const normalizeResourcePermissions = (
  droits?: Partial<DroitsRessource>
): DroitsRessource => ({
  canAdd: droits?.canAdd === true,
  canEdit: droits?.canEdit === true,
  canDelete: droits?.canDelete === true,
  canView: droits?.canView === true,
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const hasCompleteResourcePermissions = (value: unknown): value is DroitsRessource =>
  isRecord(value) &&
  RESOURCE_PERMISSION_KEYS.every((key) => typeof value[key] === 'boolean');

const normalizeEventStateImage = (
  image: unknown,
  imageId?: unknown
): ImageType | null => {
  if (
    isRecord(image) &&
    typeof image.image === 'string' &&
    Number.isFinite(Number(image.id))
  ) {
    return { id: Number(image.id), image: image.image };
  }
  if (
    (typeof imageId === 'number' || typeof imageId === 'string') &&
    imageId !== '' &&
    Number.isFinite(Number(imageId))
  ) {
    return { id: Number(imageId), image: `/api/images/${imageId}` };
  }
  return null;
};

const isEventStateActive = (state: AppointmentState): boolean => {
  const active = state.ActifPlanningEtat;
  if (active === undefined) return true;
  if (active === null) return false;
  if (typeof active === 'boolean') return active;
  return Number(active) === 1 || (typeof active === 'string' && active.toLowerCase() === 'true');
};

const pickAppointmentKeys = (obj: Appointment) => {
  const result: Partial<Appointment> = {};
  for (let i = 0; i < APPOINTMENT_DIRTY_KEYS.length; i++) {
    const key = APPOINTMENT_DIRTY_KEYS[i]!;
    (result as Record<string, unknown>)[key] = obj[key];
  }
  return result;
};

const stripPermissionFields = (obj: Item) => {
  const { EstPlanifiablePlanningRessource, ...rest } = obj;
  return rest;
};

const AppointmentForm: React.FC<AppointmentFormProps> = memo(({
  appointments,
  appointment,
  item,
  tagPlacement = 'hover',
  employees,
  HALF_DAY_INTERVALS,
  isFullDay,
  nonWorkingDates,
  isReducedVersion,
  onSave,
  onClose,
  handleOpenImageModal,
  onDirtyChange,
  handleAddManualRessource,
  handleEditRessource,
  isMobile,
  resourceEditMode = null,
  onRemoveTagFromAppointments,
  onAddTagToResource,
  onFetchTagsForResource,
  onFetchEventAndRessource,
  onFetchEventStates,
  onSaveEventState,
  onCreateEventState,
  onDeleteEventState,
  onCheckEventStateDeleteImpact,
  onDeactivateEventState,
  onEventStateUpdated,
  onOpenStateImageSelector,
  onFetchRessourceById,
  onFetchPermissions,
  onLockedError,
  loadingFallback,
  isExpand = false,
  onSetPermissions,
}) => {
  const { handleCloseWithSave, registerSaveHandler } = useModalContext();
  const { hasPermission } = useAuth();

  const isCreatingResource = resourceEditMode === 'createRessource';
  const isEditingResource = resourceEditMode === 'editRessource';
  const isEditingAppointment = resourceEditMode === 'editAppointment';
  const isResourceMode = isCreatingResource || isEditingResource;
  const hasPermissionsPanel =
    isEditingResource &&
    ((item?.Type === 'Paie' && hasPermission(236, 3)) ||
      (item?.Type === 'Rubrique Perso' && hasPermission(237, 3)));

  const [formDataAppointment, setFormDataAppointment] = useState<Appointment>(appointment);
  const [formStartDate, setFormStartDate] = useState(() => new Date(appointment.DebutPlanningEvenement));
  const [formEndDate, setFormEndDate] = useState(() => new Date(appointment.FinPlanningEvenement));
  const [formDataItemType, setFormDataItemType] = useState<Item>(item);
  const [eventStates, setEventStates] = useState<AppointmentState[]>([]);
  const [previewEventState, setPreviewEventState] = useState<AppointmentState | null>(null);
  const [newEventStateName, setNewEventStateName] = useState('');
  const [newEventStateDraft, setNewEventStateDraft] = useState<AppointmentState>(EMPTY_EVENT_STATE);
  const [eventStateError, setEventStateError] = useState<string | null>(null);

  const canEditAppointment = useMemo(() => {
    if (isEditingAppointment) return item.droits?.canEdit === true;
    return false;
  }, [isEditingAppointment, item.droits?.canEdit]);

  const canEditRessource = useMemo(() => {
    if (item.Type === 'Chantier') return hasPermission(232, 3);
    if (item.Type === 'Paie') return hasPermission(231, 3);
    if (item.Type === 'Rubrique Perso') return hasPermission(233, 3);
    return false;
  }, [hasPermission, item.Type]);

  const canEditAppearance = useMemo(() => {
    if (item.Type === 'Chantier') return hasPermission(232, 3);
    if (item.Type === 'Paie') return hasPermission(231, 3);
    if (item.Type === 'Rubrique Perso') return hasPermission(233, 3);
    return false;
  }, [hasPermission, item.Type]);

  const [dateValidationError, setDateValidationError] = useState(false);
  const [codeValidationError, setCodeValidationError] = useState(false);

  const [resourceTags, setResourceTags] = useState<Tag[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreatingTag, setIsCreatingTag] = useState(false);
  const [DeletingTag, setDeletingTag] = useState<number | null>(null);
  const [tagError, setTagError] = useState<string | null>(null);
  const [usersWithPermission, setUsersWithPermission] = useState<UserWithPermission[]>([]);
  const [availablePermissionUsers, setAvailablePermissionUsers] = useState<UserWithPermission[]>([]);
  const [permissionUsersError, setPermissionUsersError] = useState<string | null>(null);
  const changedEmployeePermissions = useRef<Record<number, DroitsRessource>>({});
  const initialEmployeePermissions = useRef<Record<number, DroitsRessource>>({});
  const currentEmployeePermissions = useRef<Record<number, DroitsRessource>>({});
  const [hasUnsavedPermissions, setHasUnsavedPermissions] = useState(false);
  const [isSavingPermissions, setIsSavingPermissions] = useState(false);
  const [permissionSaveError, setPermissionSaveError] = useState<string | null>(null);

  const initialAppointmentRef = useRef<Appointment>(appointment);
  const initialItemRef = useRef<Item>(item);
  const initialEventStatesRef = useRef<AppointmentState[]>([]);
  const [dirtyReady, setDirtyReady] = useState(false);
  const isAppointmentDirty =
    JSON.stringify(pickAppointmentKeys(formDataAppointment)) !==
    JSON.stringify(pickAppointmentKeys(initialAppointmentRef.current));
  const isItemDirty =
    JSON.stringify(stripPermissionFields(formDataItemType)) !==
    JSON.stringify(stripPermissionFields(initialItemRef.current));
  const showSaveButton = dirtyReady && (isAppointmentDirty || isItemDirty);

  const isResourceAddableDirty =
    Boolean(formDataItemType.EstPlanifiablePlanningRessource) !==
    Boolean(initialItemRef.current.EstPlanifiablePlanningRessource);
  const hasPermissionChanges = hasUnsavedPermissions || isResourceAddableDirty;

  const normalizeRawEventState = useCallback((rawState: Record<string, unknown>): AppointmentState => {
    const rawImage = rawState.Image ?? rawState.image;
    return {
      IdPlanningEtat: rawState.IdPlanningEtat as string | number,
      IdTypeDocument: rawState.IdTypeDocument as string | number,
      EstVerrouillePlanningEtat:
        typeof rawState.EstVerrouillePlanningEtat === 'boolean' ||
        typeof rawState.EstVerrouillePlanningEtat === 'number' ||
        typeof rawState.EstVerrouillePlanningEtat === 'string'
          ? Boolean(rawState.EstVerrouillePlanningEtat)
          : false,
      EstHachurePlanningEtat:
        typeof rawState.EstHachurePlanningEtat === 'boolean' ||
        typeof rawState.EstHachurePlanningEtat === 'number' ||
        typeof rawState.EstHachurePlanningEtat === 'string'
          ? Boolean(rawState.EstHachurePlanningEtat)
          : false,
      LibellePlanningEtat: String(rawState.LibellePlanningEtat ?? ''),
      ActifPlanningEtat:
        typeof rawState.ActifPlanningEtat === 'boolean' ||
        typeof rawState.ActifPlanningEtat === 'number' ||
        typeof rawState.ActifPlanningEtat === 'string' ||
        rawState.ActifPlanningEtat === null
          ? rawState.ActifPlanningEtat
          : 1,
      CouleurFondPlanningEtat:
        typeof rawState.CouleurFondPlanningEtat === 'string'
          ? rawState.CouleurFondPlanningEtat
          : null,
      CouleurBordurePlanningEtat:
        typeof rawState.CouleurBordurePlanningEtat === 'string'
          ? rawState.CouleurBordurePlanningEtat
          : null,
      CouleurTextePlanningEtat:
        typeof rawState.CouleurTextePlanningEtat === 'string'
          ? rawState.CouleurTextePlanningEtat
          : null,
      Image: normalizeEventStateImage(rawImage, rawState.IdImagePlanningEtat),
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    const loadAllFormData = async () => {
      setDirtyReady(false);
      onDirtyChange?.(false);
      setAvailablePermissionUsers([]);
      setPermissionUsersError(null);
      setHasUnsavedPermissions(false);

      initialAppointmentRef.current = appointment;
      initialItemRef.current = item;

      if (
        !onFetchTagsForResource &&
        !onFetchEventAndRessource &&
        !onFetchEventStates &&
        !onFetchRessourceById
      ) {
        setIsLoading(false);
        setDirtyReady(true);
        return;
      }

      setIsLoading(true);
      setTagError(null);
      setEventStateError(null);
      setEventStates([]);
      initialEventStatesRef.current = [];

      try {
        const promises: Promise<any>[] = [];

        if (onFetchEventAndRessource && isEditingAppointment) {
          promises.push(
            onFetchEventAndRessource(appointment.IdPlanningEvenement)
              .then((response) => {
                if (!isMounted) return;
                if (response?.success === false && response?.isLocked) {
                  onClose();
                  onLockedError?.(
                    response?.message ||
                      "Accès refusé. Ce rendez-vous est déjà en cours d'édition par un collègue."
                  );
                  return;
                }

                if (response?.success && response?.data) {
                  const { appointments: fetchedApps, ressources } = response.data;
                  const loadedAppointment = Array.isArray(fetchedApps) ? fetchedApps[0] : fetchedApps;
                  const loadedItem = Array.isArray(ressources) ? ressources[0] : ressources;

                  const rawEtat = loadedAppointment?.Etat ?? loadedAppointment?.etat;
                  const normalizedEtat: AppointmentState = isRecord(rawEtat)
                    ? normalizeRawEventState(rawEtat)
                    : { ...EMPTY_EVENT_STATE };

                  const normalizedAppointment: Appointment = {
                    ...loadedAppointment,
                    isLocked: false,
                    Etat: normalizedEtat,
                  };

                  initialAppointmentRef.current = normalizedAppointment;
                  initialItemRef.current = loadedItem;

                  setFormDataAppointment(normalizedAppointment);
                  setFormStartDate(new Date(normalizedAppointment.DebutPlanningEvenement));
                  setFormEndDate(new Date(normalizedAppointment.FinPlanningEvenement));
                  setFormDataItemType(loadedItem);
                }
              })
              .catch((err) => {
                console.error('Failed to load event and resource', err);
                if (isMounted) setTagError("Erreur lors de la récupération de l'événement");
              })
          );
        }

        if (onFetchEventStates && isEditingAppointment) {
          promises.push(
            onFetchEventStates(item.Type)
              .then(async (response) => {
                if (!isMounted) return;
                const rawStates: unknown[] | null = Array.isArray(response)
                  ? response
                  : Array.isArray(response?.data)
                    ? response.data
                    : null;

                if (
                  !rawStates ||
                  response?.success === false ||
                  response?.error ||
                  response?.data?.error
                ) {
                  setEventStateError(
                    response?.message || 'Erreur lors de la récupération des états.'
                  );
                  return;
                }

                const loadedStates = rawStates.map((value): AppointmentState => {
                  if (
                    !isRecord(value) ||
                    !Number.isFinite(Number(value.IdPlanningEtat)) ||
                    !Number.isFinite(Number(value.IdTypeDocument))
                  ) {
                    throw new Error('Format de réponse des états invalide.');
                  }
                  return normalizeRawEventState(value);
                });

                initialEventStatesRef.current = loadedStates;
                setEventStates(loadedStates);
              })
              .catch((err) => {
                console.error('Failed to load event states', err);
                if (isMounted) setEventStateError('Erreur lors de la récupération des états.');
              })
          );
        }

        if (onFetchRessourceById && isEditingResource) {
          promises.push(
            onFetchRessourceById(item.IdPlanningRessource)
              .then((response) => {
                if (!isMounted) return;
                if (!response?.success || !response?.data) {
                  setTagError(
                    response?.message || 'Erreur lors de la récupération de la ressource'
                  );
                  return;
                }

                const loadedItem = Array.isArray(response.data) ? response.data[0] : response.data;
                if (!loadedItem) {
                  setTagError('La ressource demandée est introuvable.');
                  return;
                }
                const loadedItemType =
                  loadedItem.Type === 'Projet' && item.Type === 'Chantier'
                    ? 'Chantier'
                    : loadedItem.Type;
                const loadedItemWithPermissions: Item = {
                  ...loadedItem,
                  Type: loadedItemType,
                  droits: hasCompleteResourcePermissions(loadedItem.droits)
                    ? loadedItem.droits
                    : item.droits,
                };
                initialItemRef.current = loadedItemWithPermissions;
                setFormDataItemType(loadedItemWithPermissions);
              })
              .catch((err) => {
                console.error('Failed to load resource by ID', err);
                if (isMounted) setTagError('Erreur lors de la récupération de la ressource');
              })
          );
        }

        if (
          onFetchTagsForResource &&
          ((isEditingResource && item?.Type === 'Chantier') || isEditingAppointment)
        ) {
          promises.push(
            onFetchTagsForResource(item?.IdPlanningRessource)
              .then((response) => {
                if (isMounted) setResourceTags(response.data || response || []);
              })
              .catch((err) => {
                console.error('Failed to load tags', err);
                if (isMounted) setTagError('Erreur lors de la récupération des étiquettes');
              })
          );
        }

        if (
          onFetchPermissions &&
          isEditingResource &&
          (item.Type === 'Paie' || item.Type === 'Rubrique Perso')
        ) {
          promises.push(
            onFetchPermissions(item.IdPlanningRessource, item.Type)
              .then((response) => {
                if (!isMounted) return;
                const loadedUsers = response.data?.employees || response.data || response || [];
                const initialPermissions = loadedUsers.reduce(
                  (permissions: Record<number, DroitsRessource>, user: UserWithPermission) => {
                    permissions[user.IdPersonnel] = normalizeResourcePermissions(user.droits);
                    return permissions;
                  },
                  {}
                );
                initialEmployeePermissions.current = initialPermissions;
                currentEmployeePermissions.current = { ...initialPermissions };
                changedEmployeePermissions.current = {};
                setHasUnsavedPermissions(false);
                setUsersWithPermission(loadedUsers);
              })
              .catch((err) => {
                console.error('Failed to load permissions', err);
                if (isMounted) setTagError('Erreur lors de la récupération des permissions');
              })
          );
        }

        if (
          isEditingResource &&
          (item.Type === 'Paie' || item.Type === 'Rubrique Perso')
        ) {
          promises.push(
            employeeService
              .getAllUsersActif()
              .then((response: unknown) => {
                if (!isMounted) return;
                if (
                  isRecord(response) &&
                  (response.success === false || response.error)
                ) {
                  throw new Error('Erreur lors de la récupération des utilisateurs.');
                }

                let rawUsers = response;
                for (let depth = 0; depth < 3 && isRecord(rawUsers); depth += 1) {
                  const nestedUsers =
                    rawUsers.employees ??
                    rawUsers.users ??
                    rawUsers.personnel ??
                    rawUsers.rows ??
                    rawUsers.data;
                  if (nestedUsers === undefined || nestedUsers === rawUsers) break;
                  rawUsers = nestedUsers;
                }
                if (!Array.isArray(rawUsers)) {
                  throw new Error('Format de réponse des utilisateurs invalide.');
                }

                const loadedUsers = rawUsers.flatMap((rawUser): UserWithPermission[] => {
                  if (!isRecord(rawUser)) return [];
                  const IdPersonnel = Number(rawUser.IdPersonnel ?? rawUser.Id ?? rawUser.id);
                  if (!Number.isFinite(IdPersonnel)) return [];
                  const nom = rawUser.NomPersonnel ?? rawUser.Nom ?? rawUser.name;
                  const prenom = rawUser.PrenomPersonnel ?? rawUser.Prenom ?? rawUser.firstName;
                  const NomPersonnel =
                    typeof nom === 'string' && nom.trim()
                      ? nom
                      : `Utilisateur ${IdPersonnel}`;
                  const PrenomPersonnel = typeof prenom === 'string' ? prenom : '';
                  return [
                    {
                      IdPersonnel,
                      NomPersonnel,
                      PrenomPersonnel,
                      Initials: `${PrenomPersonnel[0] ?? ''}${NomPersonnel[0] ?? ''}`.toUpperCase(),
                    },
                  ];
                });
                setAvailablePermissionUsers(loadedUsers);
                setPermissionUsersError(null);
              })
              .catch((error: unknown) => {
                console.error('Failed to load active users for permissions', error);
                if (isMounted) {
                  setPermissionUsersError(
                    'Erreur lors de la récupération des utilisateurs disponibles.'
                  );
                }
              })
          );
        }

        await Promise.all(promises);
      } catch (globalError) {
        console.error('Erreur générale lors du chargement du formulaire', globalError);
      } finally {
        if (isMounted) {
          setIsLoading(false);
          setDirtyReady(true);
        }
      }
    };

    void loadAllFormData();
    return () => {
      isMounted = false;
    };
  }, [
    onFetchTagsForResource,
    onFetchEventAndRessource,
    onFetchEventStates,
    onFetchRessourceById,
    item.Type,
    normalizeRawEventState,
  ]);

  // Synchronisation propre lorsqu'une image est sélectionnée dans ImageSelectorContentModal
  const prevPropImageRef = useRef(item?.Image);
  useEffect(() => {
    const incomingImage = item?.Image;
    if (!incomingImage) return;

    const hasChangedFromProp =
      prevPropImageRef.current?.id !== incomingImage.id ||
      prevPropImageRef.current?.image !== incomingImage.image;

    if (hasChangedFromProp) {
      prevPropImageRef.current = incomingImage;
      setFormDataItemType((prev) => ({
        ...prev,
        Image: { id: incomingImage.id, image: incomingImage.image },
      }));
    }
  }, [item?.Image]);

  const handleCreateTag = useCallback(
    async (tagData: Partial<Tag>) => {
      if (!canEditRessource || !onAddTagToResource) return;

      setIsCreatingTag(true);
      setTagError(null);

      try {
        const response = await onAddTagToResource({
          ...tagData,
          IdPlanningRessource: item?.IdPlanningRessource || -1,
        });
        const newTagId = response.data || response;
        const createdTag = { ...tagData, IdPlanningEtiquette: newTagId } as Tag;
        setResourceTags((prev) => [...prev, createdTag]);
        return createdTag;
      } catch (err) {
        console.error('Failed to create tag', err);
        setTagError("Erreur lors de la création de l'étiquette");
        throw err;
      } finally {
        setIsCreatingTag(false);
      }
    },
    [canEditRessource, onAddTagToResource, item?.IdPlanningRessource]
  );

  const handleDeleteTag = useCallback(
    async (tagId: number) => {
      if (!canEditRessource || !onRemoveTagFromAppointments) return;
      setDeletingTag(tagId);
      setTagError(null);
      try {
        const result = await onRemoveTagFromAppointments(tagId);
        if (result?.success === false) {
          setTagError(result.message || "Erreur lors de la suppression de l'étiquette");
          return;
        }
        setResourceTags((prev) => prev.filter((tag) => tag.IdPlanningEtiquette !== tagId));
      } catch (err) {
        console.error('Failed to delete tag', err);
        setTagError("Erreur lors de la suppression de l'étiquette");
      } finally {
        setDeletingTag(null);
      }
    },
    [canEditRessource, onRemoveTagFromAppointments]
  );

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const saveHandlerRef = useRef<(() => void | Promise<void>) | null>(null);

  const [isExpanded, setIsExpanded] = useState(isExpand || !isReducedVersion || hasPermissionsPanel);

  const isAppointmentSplitByNotWorkingDay = useMemo(() => {
    const app = appointments.find(
      (a) => a.IdPlanningEvenement === formDataAppointment.IdPlanningEvenement
    );
    if (!app) return false;
    const days = eachDayOfInterval({
      start: app.DebutPlanningEvenement,
      end: app.FinPlanningEvenement,
    });
    return days.some(
      (date) =>
        nonWorkingDates[format(date, 'yyyy-MM-dd')] !== undefined ||
        isHoliday(date) ||
        isWeekend(date)
    );
  }, [appointments, formDataAppointment.IdPlanningEvenement, nonWorkingDates]);

  const includeAllNonWorkingDays = isAppointmentSplitByNotWorkingDay;

  useEffect(() => {
    if (!onDirtyChange || !dirtyReady) return;

    const isAppDirty =
      JSON.stringify(pickAppointmentKeys(formDataAppointment)) !==
      JSON.stringify(pickAppointmentKeys(initialAppointmentRef.current));

    const isItemDirtyValue =
      JSON.stringify(stripPermissionFields(formDataItemType)) !==
      JSON.stringify(stripPermissionFields(initialItemRef.current));
    const areEventStatesDirty =
      JSON.stringify(eventStates) !== JSON.stringify(initialEventStatesRef.current);

    onDirtyChange(isAppDirty || isItemDirtyValue || areEventStatesDirty);
  }, [
    dirtyReady,
    eventStates,
    formDataAppointment,
    formDataItemType,
    newEventStateDraft,
    newEventStateName,
    onDirtyChange,
  ]);

  const currentEventStateId = Number(formDataAppointment.Etat?.IdPlanningEtat ?? 0);

  const selectedEventState = useMemo(
    () =>
      currentEventStateId > 0
        ? eventStates.find((state) => Number(state.IdPlanningEtat) === currentEventStateId) ?? null
        : null,
    [eventStates, currentEventStateId]
  );

  const applyEventStateToAppointment = useCallback((state: AppointmentState | null) => {
    setFormDataAppointment((prev) => ({
      ...prev,
      Etat: state ? { ...state } : { ...EMPTY_EVENT_STATE },
    }));
  }, []);

  const handleEventStateSelect = useCallback(
    (value: string) => {
      if (!canEditAppointment) return;
      const state = value
        ? eventStates.find((candidate) => Number(candidate.IdPlanningEtat) === Number(value)) ?? null
        : null;
      if (state && !isEventStateActive(state)) return;
      applyEventStateToAppointment(state);
    },
    [applyEventStateToAppointment, canEditAppointment, eventStates]
  );

  const updateSelectedEventImage = useCallback(
    (image: ImageType | null) => {
      if (!canEditAppearance) return;
      if (!selectedEventState) return;

      const updatedState: AppointmentState = {
        ...selectedEventState,
        Image: image,
      };
      setEventStates((previous) =>
        previous.map((state) =>
          Number(state.IdPlanningEtat) === Number(updatedState.IdPlanningEtat)
            ? updatedState
            : state
        )
      );
      setFormDataAppointment((previous) => ({
        ...previous,
        Etat: updatedState,
      }));
    },
    [canEditAppearance, selectedEventState]
  );

  useEffect(() => {
    registerSaveHandler(() => saveHandlerRef.current?.());
    return () => {
      registerSaveHandler(null);
    };
  }, [registerSaveHandler]);

  const handleDateChange = useCallback(
    (dateType: 'start' | 'end', newDate: number) => {
      if (!canEditAppointment) return;
      setDateValidationError(false);
      const date = new Date(newDate);

      if (dateType === 'start') {
        setFormStartDate(date);
      } else {
        setFormEndDate(date);
      }
      setFormDataAppointment((prev) => ({
        ...prev,
        [dateType === 'start' ? 'DebutPlanningEvenement' : 'FinPlanningEvenement']: date.getTime(),
      }));
    },
    [canEditAppointment]
  );

  const performAppointmentSave = useCallback(async (): Promise<void> => {
    if (isSaving) return;

    if (formStartDate >= formEndDate) {
      setDateValidationError(true);
      return;
    }

    setDateValidationError(false);
    setSaveError(null);
    setIsSaving(true);

    try {
      const changedStates = eventStates.filter((state) => {
        const initialState = initialEventStatesRef.current.find(
          (initial) => Number(initial.IdPlanningEtat) === Number(state.IdPlanningEtat)
        );
        return initialState && JSON.stringify(state) !== JSON.stringify(initialState);
      });

      if (changedStates.length > 0) {
        if (!onSaveEventState) {
          setSaveError("Impossible d'enregistrer les paramètres de l'état.");
          return;
        }

        for (const state of changedStates) {
          const apiState = {
            IdPlanningEtat: state.IdPlanningEtat,
            IdTypeDocument: state.IdTypeDocument,
            EstVerrouillePlanningEtat: state.EstVerrouillePlanningEtat,
            CouleurFondPlanningEtat: state.CouleurFondPlanningEtat,
            CouleurBordurePlanningEtat: state.CouleurBordurePlanningEtat,
            CouleurTextePlanningEtat: state.CouleurTextePlanningEtat,
            IdImagePlanningEtat: state.Image ? String(state.Image.id) : null,
            EstHachurePlanningEtat: Number(state.EstHachurePlanningEtat) === 1 ? 1 : 0,
            LibellePlanningEtat: state.LibellePlanningEtat,
          };
          const response = await onSaveEventState(Number(state.IdPlanningEtat), apiState);
          const responseData = isRecord(response?.data) ? response.data : null;
          const nestedResponseData =
            responseData && isRecord(responseData.data) ? responseData.data : null;
          const stateSaveFailed =
            !response ||
            response.success === false ||
            Boolean(response.error) ||
            responseData?.success === false ||
            Boolean(responseData?.error) ||
            nestedResponseData?.success === false ||
            Boolean(nestedResponseData?.error);

          if (stateSaveFailed) {
            setSaveError(
              response?.message ??
                responseData?.message ??
                nestedResponseData?.message ??
                "Erreur lors de l'enregistrement de l'état."
            );
            return;
          }
          onEventStateUpdated?.(state);
        }
        initialEventStatesRef.current = eventStates;
      }

      const result = await onSave(
        {
          ...formDataAppointment,
          DebutPlanningEvenement: formStartDate.getTime(),
          FinPlanningEvenement: formEndDate.getTime(),
        },
        formDataItemType,
        includeAllNonWorkingDays,
        formDataAppointment.IdPlanningEvenement <= 0 ? 'create' : 'update'
      );

      if (result.success) {
        onClose();
        return;
      }

      setSaveError(result.message || 'La sauvegarde a échoué.');
    } catch (error) {
      setSaveError((error as Error).message || 'Une erreur est survenue pendant la sauvegarde.');
    } finally {
      setIsSaving(false);
    }
  }, [
    isSaving,
    formStartDate,
    formEndDate,
    onSave,
    formDataAppointment,
    eventStates,
    formDataItemType,
    includeAllNonWorkingDays,
    onSaveEventState,
    onEventStateUpdated,
    onClose,
  ]);

  const handleSubmit = useCallback(
    async (e?: React.FormEvent) => {
      setSaveError(null);
      e?.preventDefault?.();

      if (isCreatingResource) {
        setIsSaving(true);
        const result = await handleAddManualRessource({ ...formDataItemType } as AutreItem);
        if (!result.success) {
          setSaveError(result.message || "Erreur lors de l'ajout de la ressource.");
        } else {
          onClose?.();
        }
        setIsSaving(false);
        return;
      }

      if (isEditingResource) {
        setIsSaving(true);

        const result = await handleEditRessource(formDataItemType);
        if (!result.success) {
          setSaveError(result.message || 'Erreur lors de la mise à jour de la ressource.');
        } else {
          onClose?.();
        }

        setIsSaving(false);
        return;
      }

      if (isEditingAppointment && !canEditAppointment) {
        if (!canEditAppearance) return;
        setIsSaving(true);
        const result = await handleEditRessource(formDataItemType);
        if (!result.success) {
          setSaveError(result.message || 'Erreur lors de la mise à jour de la ressource.');
        } else {
          onClose?.();
        }
        setIsSaving(false);
        return;
      }

      await performAppointmentSave();
    },
    [
      isCreatingResource,
      isEditingResource,
      isEditingAppointment,
      canEditAppointment,
      canEditAppearance,
      handleAddManualRessource,
      formDataItemType,
      onClose,
      handleEditRessource,
      performAppointmentSave,
    ]
  );

  useEffect(() => {
    saveHandlerRef.current = handleSubmit;
  }, [handleSubmit]);

  const handleColorChange = useCallback(
    (colorType: 'background' | 'border' | 'text', value: string) => {
      if (!canEditAppearance) return;
      const colorMap = {
        background: 'CouleurFondPlanningRessource',
        border: 'CouleurBordurePlanningRessource',
        text: 'CouleurTextePlanningRessource',
      } as const;
      setFormDataItemType((prev) => ({ ...prev, [colorMap[colorType]]: value }));
    },
    [canEditAppearance]
  );

  const codeCheckSeqRef = useRef(0);
  const handleResourceFieldChange = useCallback(
    async (fieldName: string, value: string | boolean) => {
      if (fieldName === 'CodePlanningRessource') {
        setCodeValidationError(false);
        const upperCode = (value as string).toUpperCase();
        setFormDataItemType((prev) => ({ ...prev, CodePlanningRessource: upperCode }));

        const seq = ++codeCheckSeqRef.current;
        if (upperCode.length > 0) {
          try {
            const result = await ressourceService.verifyUniqueCode(upperCode);
            if (seq !== codeCheckSeqRef.current) return;
            if (result.success !== false && result.exists) {
              setCodeValidationError(true);
            }
          } catch (error) {
            console.error("Erreur lors de la vérification de l'unicité du code :", error);
          }
        }
        return;
      }

      setFormDataItemType((prev) => ({ ...prev, [fieldName]: value }));
    },
    []
  );

  const handleEmployeeChange = useCallback(
    (employeeId: number) => {
      if (!canEditAppointment) return;
      setFormDataAppointment((prev) => ({ ...prev, IdEmploye: employeeId }));
    },
    [canEditAppointment]
  );

  const handlePermissionChange = useCallback(
    (IdPersonnel: number, droit: keyof DroitsRessource, enabled: boolean) => {
      const initialPermissions = initialEmployeePermissions.current[IdPersonnel];
      const currentPermissions =
        currentEmployeePermissions.current[IdPersonnel] ??
        normalizeResourcePermissions(initialPermissions);
      const updatedPermissions = { ...currentPermissions, [droit]: enabled };
      if (droit === 'canView' && !enabled) {
        updatedPermissions.canAdd = false;
        updatedPermissions.canEdit = false;
        updatedPermissions.canDelete = false;
      } else if (droit !== 'canView' && enabled) {
        updatedPermissions.canView = true;
      }

      currentEmployeePermissions.current[IdPersonnel] = updatedPermissions;
      let hasChanged = false;
      for (const permissionKey of RESOURCE_PERMISSION_KEYS) {
        if (updatedPermissions[permissionKey] !== initialPermissions?.[permissionKey]) {
          hasChanged = true;
          break;
        }
      }

      if (hasChanged) {
        changedEmployeePermissions.current[IdPersonnel] = updatedPermissions;
      } else {
        delete changedEmployeePermissions.current[IdPersonnel];
      }

      setHasUnsavedPermissions(Object.keys(changedEmployeePermissions.current).length > 0);

      setUsersWithPermission((prev) =>
        prev.map((user) =>
          user.IdPersonnel === IdPersonnel ? { ...user, droits: updatedPermissions } : user
        )
      );
    },
    []
  );

  const handleAddPermissionUser = useCallback(
    (IdPersonnel: number) => {
      const employee = availablePermissionUsers.find(
        (candidate) => candidate.IdPersonnel === IdPersonnel
      );
      if (
        !employee ||
        usersWithPermission.some((user) => user.IdPersonnel === IdPersonnel)
      ) {
        return;
      }

      let permissions = currentEmployeePermissions.current[IdPersonnel];
      if (!permissions) {
        permissions = normalizeResourcePermissions();
        initialEmployeePermissions.current[IdPersonnel] = permissions;
        currentEmployeePermissions.current[IdPersonnel] = permissions;
        changedEmployeePermissions.current[IdPersonnel] = permissions;
      }
      setPermissionSaveError(null);
      setHasUnsavedPermissions(Object.keys(changedEmployeePermissions.current).length > 0);
      setUsersWithPermission((previous) => [...previous, { ...employee, droits: permissions }]);
    },
    [availablePermissionUsers, usersWithPermission]
  );

  const handleRemovePermissionUser = useCallback((IdPersonnel: number) => {
    const emptyPermissions = normalizeResourcePermissions();
    currentEmployeePermissions.current[IdPersonnel] = emptyPermissions;
    changedEmployeePermissions.current[IdPersonnel] = emptyPermissions;
    setHasUnsavedPermissions(Object.keys(changedEmployeePermissions.current).length > 0);

    setUsersWithPermission((previous) =>
      previous.filter((user) => user.IdPersonnel !== IdPersonnel)
    );
  }, []);

  const handleSavePermissions = useCallback(async () => {
    if (
      formDataItemType.Type !== 'Paie' &&
      formDataItemType.Type !== 'Rubrique Perso'
    ) {
      return;
    }

    const updatedPermissions = Object.entries(changedEmployeePermissions.current).map(
      ([IdPersonnel, droits]) => ({
        IdPersonnel: Number(IdPersonnel),
        droits,
      })
    );

    const addableChanged =
      Boolean(formDataItemType.EstPlanifiablePlanningRessource) !==
      Boolean(initialItemRef.current.EstPlanifiablePlanningRessource);

    if ((updatedPermissions.length === 0 && !addableChanged) || isSavingPermissions) return;

    setIsSavingPermissions(true);
    setPermissionSaveError(null);
    try {
      if (updatedPermissions.length > 0) {
        if (!onSetPermissions) {
          setPermissionSaveError("Impossible d'enregistrer les permissions.");
          return;
        }

        const permissionResult = await onSetPermissions(
          formDataItemType.IdPlanningRessource,
          formDataItemType.Type,
          updatedPermissions
        );
        if (
          !permissionResult ||
          permissionResult.success === false ||
          permissionResult.error ||
          permissionResult.data?.error
        ) {
          setPermissionSaveError(
            permissionResult?.message || 'Erreur lors de la mise à jour des permissions.'
          );
          return;
        }

        for (const { IdPersonnel, droits } of updatedPermissions) {
          initialEmployeePermissions.current[IdPersonnel] = droits;
          delete changedEmployeePermissions.current[IdPersonnel];
        }
        setHasUnsavedPermissions(false);
        setUsersWithPermission((previous) => [...previous]);
      }

      if (addableChanged) {
        const result = await handleEditRessource(formDataItemType, { closeModal: false });
        if (!result.success) {
          setPermissionSaveError(
            result.message || "Erreur lors de la mise à jour de l'option ajoutable."
          );
          return;
        }
        initialItemRef.current = {
          ...initialItemRef.current,
          EstPlanifiablePlanningRessource: formDataItemType.EstPlanifiablePlanningRessource,
        };
      }
    } catch (error) {
      console.error('Erreur lors de la mise à jour des permissions :', error);
      setPermissionSaveError('Erreur lors de la mise à jour des permissions.');
    } finally {
      setIsSavingPermissions(false);
    }
  }, [
    formDataItemType,
    handleEditRessource,
    isSavingPermissions,
    onSetPermissions,
  ]);

  const handleResourceAddableChange = useCallback((enabled: boolean) => {
    setFormDataItemType((prev) => ({
      ...prev,
      EstPlanifiablePlanningRessource: enabled,
    }));
  }, []);

  const handleSelectTag = useCallback(
    (tag: Tag | undefined) => {
      if (!canEditAppointment) return;
      setFormDataAppointment((prev) => ({ ...prev, Etiquette: tag }));
    },
    [canEditAppointment]
  );

  const handleDescriptionChange = useCallback(
    (value: string) => {
      if (!canEditAppointment) return;
      setFormDataAppointment((prev) => ({ ...prev, AnnotationPlanningEvenement: value }));
    },
    [canEditAppointment]
  );

  const colors = useMemo<ColorConfig>(
    () => ({
      background: formDataItemType?.CouleurFondPlanningRessource,
      border: formDataItemType?.CouleurBordurePlanningRessource,
      text: formDataItemType?.CouleurTextePlanningRessource,
    }),
    [
      formDataItemType?.CouleurFondPlanningRessource,
      formDataItemType?.CouleurBordurePlanningRessource,
      formDataItemType?.CouleurTextePlanningRessource,
    ]
  );

  const resourceFields = useMemo<ResourceField[] | undefined>(() => {
    if (
      !(isCreatingResource || (isEditingResource && formDataItemType?.Type === 'Rubrique Perso'))
    ) {
      return undefined;
    }
    return [
      {
        name: 'CodePlanningRessource',
        label: 'Code',
        type: 'text',
        value: formDataItemType?.CodePlanningRessource || '',
        placeholder: 'EX: CH',
        required: true,
        width: '1/3',
        error: codeValidationError ? 'Ce code est déjà utilisé' : undefined,
      },
      {
        name: 'Actif',
        label: 'Actif',
        type: 'checkbox',
        value: !!(formDataItemType as CommonPaieAttributs)?.Actif,
        width: '1/6',
      },
      {
        name: 'LibellePlanningRessource',
        label: 'Description',
        type: 'text',
        value: formDataItemType?.LibellePlanningRessource || '',
        placeholder: 'Nom de la rubrique...',
        required: true,
        width: 'full',
      },
    ];
  }, [
    isCreatingResource,
    isEditingResource,
    formDataItemType?.Type,
    formDataItemType?.CodePlanningRessource,
    (formDataItemType as CommonPaieAttributs)?.Actif,
    formDataItemType?.LibellePlanningRessource,
    codeValidationError,
  ]);

  const timeIntervals = useMemo<TimeInterval[]>(
    () =>
      HALF_DAY_INTERVALS.map((interval, index) => ({
        id: index === 0 ? 'morning' : 'afternoon',
        label: index === 0 ? 'Matin' : 'Après-midi',
        startHour: interval.startHour,
        endHour: interval.endHour,
      })),
    [HALF_DAY_INTERVALS]
  );

  const employeeList = useMemo<Employee[]>(
    () =>
      employees.map((emp) => ({
        id: emp.IdPersonnel,
        displayName: `${emp.Nom} ${emp.Prenom}`,
      })),
    [employees]
  );

  // Indexation O(1) de l'utilisation des étiquettes
  const tagUsageCountMap = useMemo(() => {
    const map = new Map<number, number>();
    for (let i = 0; i < appointments.length; i++) {
      const tagId = appointments[i]?.Etiquette?.IdPlanningEtiquette;
      if (tagId !== undefined) {
        map.set(tagId, (map.get(tagId) ?? 0) + 1);
      }
    }
    return map;
  }, [appointments]);

  const isTagUsedCheck = useCallback(
    (tagId: number) => {
      const count = tagUsageCountMap.get(tagId) ?? 0;
      return { used: count > 0, count };
    },
    [tagUsageCountMap]
  );

  const handleOpenImageClick = useMemo(
    () =>
      canEditAppearance
        ? () => handleOpenImageModal(formDataItemType?.IdPlanningRessource)
        : undefined,
    [canEditAppearance, handleOpenImageModal, formDataItemType?.IdPlanningRessource]
  );

  if (isLoading && loadingFallback) {
    return <>{loadingFallback}</>;
  }

  return (
    <div
      className={`flex ${
        hasPermissionsPanel
          ? 'flex-col lg:flex-row items-stretch'
          : isResourceMode
            ? 'flex-col lg:flex-row items-stretch'
            : isExpanded
              ? 'lg:flex-row flex-col items-stretch'
              : isEditingAppointment
                ? 'lg:flex-row flex-col items-stretch'
                : 'flex-col items-stretch'
      } gap-4 rounded-xl poppins transition-all duration-300 h-full`}
    >
      <form
        onSubmit={handleSubmit}
        className={`flex flex-col gap-4 w-full ${
          isEditingResource
            ? 'lg:w-[380px] lg:max-w-[380px] lg:shrink-0 justify-between rounded-xl border border-light bg-white p-5 shadow-sm'
            : hasPermissionsPanel
            ? 'lg:w-[360px] lg:shrink-0 justify-between'
            : 'max-w-[380px] min-w-[320px] flex-grow'
        }`}
        noValidate
      >
        <div className="flex flex-col gap-4">
          {!isResourceMode && (
            <ExpandButton isExpanded={isExpanded} onToggle={() => setIsExpanded((prev) => !prev)} />
          )}

          <FormHeader
            icon={formDataItemType?.Image?.image || undefined}
            onIconClick={handleOpenImageClick}
            canEdit={canEditAppearance}
            colors={colors}
            onColorChange={handleColorChange}
            resourceFields={resourceFields}
            onResourceFieldChange={handleResourceFieldChange}
            isMobile={isMobile}
          />

          <FormPreview>
            <AppointmentItem
              appointment={{
                ...formDataAppointment,
                Etat: previewEventState ?? formDataAppointment.Etat,
              }}
              event={formDataItemType}
              isFullDay={isFullDay}
              source="demo"
              isMobile={false}
              isDisplayWeekend={false}
              chargeeAffaire={
                formDataItemType?.Type === 'Chantier' ? formDataItemType.ChargeAffaire : ''
              }
              tagPlacement={tagPlacement}
              mainScrollRef={null}
            />
          </FormPreview>

          {!isResourceMode && (
            <>
              <DateTimeSelector
                startDate={formStartDate.getTime()}
                endDate={formEndDate.getTime()}
                onDateChange={handleDateChange}
                intervals={timeIntervals}
                isFullDay={isFullDay}
                validationError={
                  dateValidationError
                    ? 'La date de fin doit être postérieure à la date de début'
                    : undefined
                }
                canEdit={canEditAppointment}
              />

              <EmployeeSelector
                employees={employeeList}
                selectedEmployeeId={formDataAppointment.IdEmploye}
                onEmployeeChange={handleEmployeeChange}
                label="Affecté"
                canEdit={canEditAppointment}
              />
            </>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <ActionButtons
            primaryLabel={
              isSaving ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  <span>Enregistrement...</span>
                </span>
              ) : isCreatingResource ? (
                'Créer'
              ) : (
                'Enregistrer'
              )
            }
            secondaryLabel="Fermer"
            onSecondary={isEditingResource ? onClose : handleCloseWithSave}
            primaryType="submit"
            showPrimary={showSaveButton}
            disabledPrimary={
              isSaving || (isEditingAppointment && !canEditAppointment && !canEditAppearance)
            }
            containerClassName={
              isEditingResource
                ? 'mt-auto grid grid-cols-2 gap-3 pt-5'
                : 'flex flex-col sm:flex-row justify-between gap-3 mt-auto pt-5'
            }
            primaryClassName={
              isEditingResource
                ? 'cursor-pointer min-h-12 rounded-lg bg-primary-500 px-4 py-3 text-sm font-medium text-white hover:bg-primary-600 disabled:opacity-50'
                : undefined
            }
            secondaryClassName={
              isEditingResource
                ? 'col-start-2 cursor-pointer min-h-12 rounded-lg border border-default bg-white px-4 py-3 text-sm font-medium text-primary hover:bg-gray-50'
                : 'ml-auto px-4 py-3 bg-primary-500 cursor-pointer text-white rounded-xl flex-1 sm:flex-none sm:w-[110px] flex items-center poppins text-sm justify-center font-medium touch-manipulation disabled:opacity-50 disabled:cursor-not-allowed'
            }
          />

          {saveError && <p className="text-sm text-red-600">{saveError}</p>}
        </div>
      </form>

      {isResourceMode && formDataItemType?.Type === 'Chantier' && (
        <div className="w-full lg:w-[320px] pl-4 flex flex-col border-l border-light ">
          <div className="rounded-xl border border-light bg-white p-5 h-full shadow-sm">
            <TagsManager
              tags={resourceTags}
              onAddTag={handleCreateTag}
              onRemoveTag={handleDeleteTag}
              isTagUsed={isTagUsedCheck}
              variant="compact"
              title="Étiquettes"
              isDeleting={DeletingTag}
              isCreating={isCreatingTag}
              error={tagError}
            />
          </div>
        </div>
      )}

      {isExpanded && (
        <div
          className={`flex flex-col text-primary animate-in slide-in-from-right duration-300 ${
            hasPermissionsPanel
              ? 'w-full lg:w-[580px] min-w-0 flex-1 border-t pt-4 lg:border-t-0 lg:border-l border-light lg:pl-4 lg:pt-0'
              : 'w-full lg:w-[450px] px-4 gap-6 lg:border-l border-light mt-4 lg:mt-0'
          }`}
        >
          {!isEditingResource && (
            <AnnotationsField
              value={formDataAppointment.AnnotationPlanningEvenement || ''}
              onChange={handleDescriptionChange}
              label="Annotations"
              placeholder="Ajoutez des annotations..."
              height={96}
              canEdit={canEditAppointment}
            />
          )}

          {hasPermissionsPanel && (
            <PermissionsPanel
              usersWithPermission={usersWithPermission}
              availableUsers={availablePermissionUsers}
              availableUsersError={permissionUsersError}
              onAddUser={handleAddPermissionUser}
              onPermissionChange={handlePermissionChange}
              onRemoveUser={handleRemovePermissionUser}
              hasUnsavedChanges={hasPermissionChanges}
              isSaving={isSavingPermissions}
              saveError={permissionSaveError}
              onSave={handleSavePermissions}
              resourceAddable={formDataItemType.EstPlanifiablePlanningRessource === true}
              onResourceAddableChange={handleResourceAddableChange}
              title="Gestion des permissions"
              searchPlaceholder="Rechercher un employé..."
            />
          )}

          {formDataItemType?.Type === 'Chantier' && (
            <TagsManager
              tags={resourceTags}
              selectedTag={formDataAppointment.Etiquette}
              onSelectTag={handleSelectTag}
              onAddTag={async (newTag) => {
                try {
                  const createdTag = await handleCreateTag(newTag);
                  handleSelectTag(createdTag);
                } catch {
                  // Erreur gérée via tagError
                }
              }}
              onRemoveTag={handleDeleteTag}
              isTagUsed={isTagUsedCheck}
              variant="extended"
              title="Étiquette associée"
              placeholder="Aucune étiquette"
              isDeleting={DeletingTag}
              isCreating={isCreatingTag}
              error={tagError}
              canEdit={canEditRessource}
            />
          )}

          {isEditingAppointment && (
            <div className="flex flex-col gap-2 rounded-lg ">
              <label htmlFor="appointment-state" className="text-sm font-medium">
                État de l’événement
              </label>
              <div className="flex items-center gap-2">
                <select
                  id="appointment-state"
                  value={currentEventStateId > 0 ? String(currentEventStateId) : ''}
                  onChange={(event) => handleEventStateSelect(event.target.value)}
                  disabled={!canEditAppointment}
                  className="min-w-0 flex-1 rounded-lg border border-default bg-white p-2 text-sm disabled:opacity-60"
                >
                  <option value="">Aucun état</option>
                  {eventStates.map((state) => (
                    <option
                      key={state.IdPlanningEtat}
                      value={state.IdPlanningEtat}
                      disabled={!isEventStateActive(state)}
                    >
                      {state.LibellePlanningEtat || `État ${state.IdPlanningEtat}`}
                      {!isEventStateActive(state) ? ' (inactif)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              {eventStateError && (
                <p className="text-sm text-red-600">{eventStateError}</p>
              )}
            </div>
          )}
        </div>
      )}

      {isEditingResource &&
        ['Chantier', 'Paie', 'Rubrique Perso'].includes(formDataItemType.Type) &&
        onFetchEventStates &&
        onSaveEventState &&
        onCreateEventState &&
        onDeleteEventState &&
        onCheckEventStateDeleteImpact &&
        onDeactivateEventState && (
          <div className="border-l border-light pl-4 ">
            <div className="flex w-full shrink-0 flex-col rounded-xl border border-light bg-white p-5 shadow-sm lg:w-[450px]">
              <AppointmentStatesManager
                type={formDataItemType.Type}
                canEdit={canEditRessource}
                className="h-full"
                deferSaveActions
                onFetchEventStates={onFetchEventStates}
                onSaveEventState={onSaveEventState}
                onCreateEventState={onCreateEventState}
                onDeleteEventState={onDeleteEventState}
                onCheckEventStateDeleteImpact={onCheckEventStateDeleteImpact}
                onDeactivateEventState={onDeactivateEventState}
                onEventStateUpdated={onEventStateUpdated}
                onDraftStateChange={setPreviewEventState}
                onOpenStateImageSelector={onOpenStateImageSelector}
              />
            </div>
          </div>
        )}
    </div>
  );
});

export default AppointmentForm;