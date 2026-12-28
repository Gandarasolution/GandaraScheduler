"use client";
import React, { memo, useEffect, useCallback, useMemo, useRef } from 'react';
import { useDrag } from 'react-dnd';
import { format, isWeekend } from 'date-fns';
import { X } from 'lucide-react';
import { Appointment, AppointmentDisplayConfig, AppointmentFieldOption, Item } from '../../types';
import { CELL_WIDTH, HALF_DAY_INTERVALS, CELL_HEIGHT, DAY_INTERVALS, DAY_MS } from '../../utils/constants';
import AppointmentMetadata from './AppointmentIcon';
import {
  useAppointmentResize,
  isEventHalfDay,
  useGhostSegments,
  calculateWidthPx,
  calculateLeftPx,
  getIntervalCount
} from '../../hooks';
import { useAuth } from '../../hooks/utils/AuthContext';
import { useCalendarView } from '../../hooks';
import { evenementService } from '@/app/service';
import { DragOverTarget } from './MobileCalendar/AppointmentList';
import { getAppointmentImageFieldCode } from '../../utils/appointmentDisplay';
import type { PcChantierDefaultColors } from '@/app/service/displaySettings.service';

const MAX_PC_REGULAR_FIELDS_PER_ROW = 2;
const MAX_PC_SPECIAL_FIELDS_PER_ROW = 1;
const MAX_PC_DISPLAY_POSITIONS = 4;

interface AppointmentItemProps {
  appointment: Appointment;
  isFullDay?: boolean;
  isMobile: boolean;
  isDisplayWeekend?: boolean;
  timelineStart?: number;
  timelineEnd?: number;
  isInactive?: boolean;
  className?: string;
  absoluteLeft?: number;
  absoluteWidth?: number;
  absoluteTop?: number;
  event: Item;
  defaultChantierColors?: PcChantierDefaultColors | null;
  appointmentDisplayConfig?: AppointmentDisplayConfig | null;
  appointmentFieldOptions?: AppointmentFieldOption[];
  chargeeAffaire: string;
  employeeName?: string;
  source?: 'calendar' | 'demo';
  preview?: boolean;
  isSelected?: boolean;
  isGhost?: boolean;
  ghostInterval?: { start: number; end: number } | { start: number; end: number }[];
  tagPlacement?: 'hover' | 'fixed';
  mainScrollRef: React.RefObject<HTMLDivElement> | null;
  draggedFieldCode?: string;
  dragOverInfo?: DragOverTarget;
  highlightedFieldCode?: string;
  onFieldHighlightChange?: (fieldCode: string | null) => void;
  onClick?: (app: Appointment) => void;
  onDoubleClick?: (app: Appointment) => void;
  onAppointmentResize?: (id: number, newStart: number, newEnd: number, resizeDirection: 'left' | 'right', priority: number) => void;
  handleContextMenu?: (e: React.MouseEvent, origin: 'cell' | 'appointment', appointment?: Appointment | null, cell?: { employeeId: number; date: number }) => void;
  onLockedError?: (message: string) => void;
  onFieldDragStart?: (
    e: React.DragEvent<HTMLDivElement>,
    column: "primaryFields" | "secondaryFields",
    fieldCode: string
  ) => void;
  onPreviewDragOver?: (
    e: React.DragEvent<HTMLDivElement>,
    column: "primaryFields" | "secondaryFields",
    rowIndex: number,
    fieldCode?: string,
    blocked?: boolean,
    insertRow?: boolean,
    surface?: "fieldNames" | "values",
    imageSide?: "before" | "after"
  ) => void;
  onPreviewDragLeave?: () => void;
  onPreviewDrop?: (
    e: React.DragEvent<HTMLDivElement>,
    column: "primaryFields" | "secondaryFields",
    rowIndex?: number,
    targetFieldCode?: string,
    insertRow?: boolean,
    imageSide?: "before" | "after"
  ) => void;
  onRemoveField?: (column: "primaryFields" | "secondaryFields", fieldCode: string) => void;
}

const LOCK_ICON_SVG = (
  <svg className="w-3.5 h-3.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
    <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
  </svg>
);

const ANNOTATION_ICON_SVG = (
  <svg height="16" viewBox="0 0 24 24" width="16" xmlns="http://www.w3.org/2000/svg">
    <path d="m22 12c0 5.5228-4.4772 10-10 10-5.52285 0-10-4.4772-10-10 0-5.52285 4.47715-10 10-10 5.5228 0 10 4.47715 10 10z" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="m11 10c-.5523 0-1 .4477-1 1s.4477 1 1 1v3c-.5523 0-1.00001.4477-1.00001 1s.44771 1 1.00001 1h2c.5523 0 1-.4477 1-1s-.4477-1-1-1v-4c0-.2652-.1054-.5196-.2929-.7071s-.4419-.2929-.7071-.2929zm0-2c-.55228.4477-1 1-1s1 .44772 1 1-.4477 1-1 1-1-.44772-1-1z" fill="currentColor" />
  </svg>
);

const TAG_ICON_SVG = (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
    <path d="M2 2a1 1 0 0 1 1-1h4.586a1 1 0 0 1 .707.293l7 7a1 1 0 0 1 0 1.414l-4.586 4.586a1 1 0 0 1-1.414 0l-7-7A1 1 0 0 1 2 6.586V2zm3.5 4a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z" />
  </svg>
);

const AppointmentItem: React.FC<AppointmentItemProps> = ({
  appointment,
  isFullDay,
  isMobile,
  event,
  defaultChantierColors,
  appointmentDisplayConfig,
  appointmentFieldOptions: propFieldOptions,
  employeeName,
  mainScrollRef,
  chargeeAffaire,
  isDisplayWeekend = false,
  timelineStart = 0,
  timelineEnd = 0,
  isInactive = false,
  source = 'calendar',
  preview = false,
  isSelected,
  className = '',
  absoluteLeft,
  absoluteWidth,
  absoluteTop = 0,
  isGhost = false,
  ghostInterval,
  tagPlacement = 'hover',
  draggedFieldCode,
  dragOverInfo = null,
  highlightedFieldCode,
  onFieldHighlightChange,
  onClick,
  onDoubleClick,
  onAppointmentResize,
  handleContextMenu,
  onLockedError,
  onFieldDragStart,
  onPreviewDragOver,
  onPreviewDragLeave,
  onPreviewDrop,
  onRemoveField,
}) => {
  const { hasPermission } = useAuth();
  const {
    eventAppointmentDisplay,
    eventAppointmentDisplays,
    appointmentFieldOptions: contextFieldOptions,
  } = useCalendarView();
  const appointmentFieldOptions = propFieldOptions ?? contextFieldOptions;
  const appointmentDisplayType =
    event.Type === 'Chantier'
      ? 'Chantier'
      : event.Type === 'Paie'
        ? 'SocialRubriquePaie'
        : 'PlanningRubriquePersonnalise';
  const displayConfig = appointmentDisplayConfig === undefined
    ? eventAppointmentDisplays[appointmentDisplayType] ?? eventAppointmentDisplay
    : appointmentDisplayConfig;
  const imageFieldCode = getAppointmentImageFieldCode(appointmentFieldOptions);

  const canEdit = event.droits?.canEdit === true;

  const canDragPerm = useMemo(() => canEdit, [canEdit]);

  const dragOffsetRef = useRef(0);
  const clickTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragLockSentRef = useRef(false);
  const dragLockPromiseRef = useRef<Promise<boolean> | null>(null);
  const hasMountedRef = useRef(false);
  const contentRef = useRef<HTMLDivElement>(null);

  const startDate = appointment.DebutPlanningEvenement;
  const endDate = appointment.FinPlanningEvenement;
  const isLocked = appointment.isLocked === true;
  const hatchingValue = appointment.Etat?.EstHachurePlanningEtat;
  const isHatched =
    hatchingValue === true ||
    hatchingValue === 1 ||
    hatchingValue === '1' ||
    hatchingValue === 'true';

  // Image effective : celle de l'état (appointment.Image) si présente, sinon repli sur celle de la ressource (event.Image)
  const effectiveImageUrl = appointment.Etat?.Image?.image || event?.Image?.image || null;

  const {
    isResizingLeft,
    isResizingRight,
    dragStart,
    dragEnd,
    handleMouseDown,
  } = useAppointmentResize({
    appointmentId: appointment.IdPlanningEvenement,
    startDate,
    endDate,
    priority: appointment.PlanningEvenementPriorite ?? 0,
    isDisplayWeekend,
    onAppointmentResize,
    onLockedError,
  });

  const isResizing = isResizingLeft || isResizingRight;

  // Granularité définie uniquement par les dates de l'événement (demi-journée si borne à 12h, sinon journée complète)
  const isEventFullDay = useMemo(() => {
    return isFullDay ?? !isEventHalfDay(startDate, endDate);
  }, [isFullDay, startDate, endDate]);

  const ghostSegments = useGhostSegments({
    isGhost,
    ghostInterval,
    dragStart,
    dragEnd,
    timelineStart,
    timelineEnd,
    isDisplayWeekend,
  });

  const INTERVAL_WIDTH = isEventFullDay ? CELL_WIDTH : CELL_WIDTH / 2;

  const appointmentWidthPx = useMemo(() => {
    if (isResizing) {
      return calculateWidthPx(dragStart, dragEnd, timelineStart, timelineEnd, isEventFullDay, isDisplayWeekend);
    }
    return absoluteWidth ?? calculateWidthPx(startDate, endDate, timelineStart, timelineEnd, isEventFullDay, isDisplayWeekend);
  }, [isResizing, dragStart, dragEnd, isEventFullDay, isDisplayWeekend, absoluteWidth, startDate, endDate, timelineStart, timelineEnd]);

  const computedLeft = useMemo(() => {
    if (isResizingLeft) {
      return calculateLeftPx(dragStart, timelineStart, isEventFullDay, isDisplayWeekend);
    }
    return absoluteLeft ?? 0;
  }, [isResizingLeft, dragStart, timelineStart, isEventFullDay, isDisplayWeekend, absoluteLeft]);

  const [{ isDragging }, drag] = useDrag({
    type: 'appointment',
    item: () => ({
      id: appointment.IdPlanningEvenement,
      type: 'appointment',
      startDate,
      endDate,
      dragOffset: dragOffsetRef.current,
    }),
    canDrag: () => !isResizing && !isLocked && !isInactive && canDragPerm && source !== 'demo',
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
    end: async () => {
      const lockPromise = dragLockPromiseRef.current;
      dragLockPromiseRef.current = null;
      const lockAcquired = lockPromise ? await lockPromise : dragLockSentRef.current;
      if (!lockAcquired) return;

      try {
        await evenementService.unlockEvenement(appointment.IdPlanningEvenement);
      } catch (error) {
        console.error('Erreur lors du déverrouillage après drag/drop :', error);
      } finally {
        dragLockSentRef.current = false;
      }
    },
  });

  const handleDragStart = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (isLocked || isInactive || source === 'demo') return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragOffsetRef.current = e.clientX - rect.left;
  }, [isInactive, isLocked, source]);

  useEffect(() => {
    hasMountedRef.current = true;
  }, []);

  useEffect(() => {
    if (!isDragging || dragLockSentRef.current || isLocked || isInactive || source === 'demo') {
      return;
    }

    dragLockSentRef.current = true;
    dragLockPromiseRef.current = evenementService
      .lockQuickEvenement(appointment.IdPlanningEvenement)
      .then(response => {
        if (response.success === false) {
          dragLockSentRef.current = false;
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
          onLockedError?.(response.message || 'Un autre utilisateur modifie cet événement.');
          return false;
        }
        return true;
      })
      .catch(error => {
        dragLockSentRef.current = false;
        console.error('Erreur lors du verrouillage rapide du rendez-vous :', error);
        return false;
      });
  }, [isDragging, appointment.IdPlanningEvenement, isInactive, isLocked, onLockedError, source]);

  const handleAppointmentClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (source === 'demo') return;
    if (clickTimeoutRef.current) clearTimeout(clickTimeoutRef.current);

    clickTimeoutRef.current = setTimeout(() => {
      clickTimeoutRef.current = null;
      onClick?.(appointment);
    }, 220);
  }, [appointment, onClick, source]);

  const handleAppointmentDoubleClick = useCallback(async (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (source === 'demo') return;
    if (clickTimeoutRef.current) {
      clearTimeout(clickTimeoutRef.current);
      clickTimeoutRef.current = null;
    }
    if (isLocked) return;

    if (!isInactive) {
      try {
        if (canEdit) {
          const response = await evenementService.lockQuickEvenement(appointment.IdPlanningEvenement);
          if (response.success === false) {
            onLockedError?.(response.message || 'Un autre utilisateur modifie cet événement.');
            return;
          }
        }
        onDoubleClick?.(appointment);
      } catch (error) {
        console.error('Erreur lors du verrouillage avant ouverture du formulaire :', error);
      }
    }
  }, [appointment, canEdit, isInactive, isLocked, onDoubleClick, onLockedError, source]);

  const onContextMenuHandler = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!handleContextMenu || source === 'demo') return;

    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const intervalIndex = Math.floor(mouseX / INTERVAL_WIDTH);
    const totalIntervals = getIntervalCount(startDate, endDate, isEventFullDay, isDisplayWeekend);
    const clampedIntervalIndex = Math.max(0, Math.min(intervalIndex, totalIntervals - 1));

    const intervals = isEventFullDay ? DAY_INTERVALS : HALF_DAY_INTERVALS;
    let targetDate = startDate;
    let currentIntervalCount = 0;

    while (currentIntervalCount < clampedIntervalIndex) {
      const targetHour = new Date(targetDate).getHours();
      let currentIntervalIdx = intervals.findIndex(interval => targetHour >= interval.startHour && targetHour < interval.endHour);
      if (currentIntervalIdx === -1) currentIntervalIdx = 0;

      currentIntervalIdx++;
      if (currentIntervalIdx >= intervals.length) {
        targetDate = new Date(targetDate + DAY_MS).setHours(intervals[0]?.startHour ?? 0, 0, 0, 0);
        while (!isDisplayWeekend && isWeekend(targetDate)) {
          targetDate += DAY_MS;
        }
      } else {
        targetDate = new Date(targetDate).setHours(intervals[currentIntervalIdx]?.startHour ?? 0, 0, 0, 0);
      }
      currentIntervalCount++;
    }

    handleContextMenu(e, 'appointment', appointment, {
      employeeId: Number(appointment.IdEmploye),
      date: targetDate
    });
  }, [INTERVAL_WIDTH, appointment, endDate, handleContextMenu, isDisplayWeekend, isEventFullDay, source, startDate]);

  useEffect(() => {
    return () => {
      if (clickTimeoutRef.current) clearTimeout(clickTimeoutRef.current);
    };
  }, []);

  const {
    titleText,
    primaryLabel,
    secondaryLabel,
    primaryDisplayFields,
    secondaryDisplayFields,
  } = useMemo(() => {
    if (!event) {
      return {
        titleText: '',
        primaryLabel: '',
        secondaryLabel: '',
        primaryDisplayFields: [] as Array<{ field: string; value: string }>,
        secondaryDisplayFields: [] as Array<{ field: string; value: string }>,
      };
    }

    if (displayConfig) {
      const getFieldValue = (field: string): string => {
        if (!field || field === imageFieldCode) return '';
        const option = appointmentFieldOptions.find((fieldOption) => fieldOption.Code === field);
        if (option?.CaractereSpecial || displayConfig.specialFields?.includes(field)) {
          return field;
        }

        const values: Record<string, unknown> = {
          LibellePlanningRessource: event.LibellePlanningRessource,
          CodePlanningRessource: event.CodePlanningRessource,
          Type: event.Type === 'Chantier' ? 'Chantier' : event.Type,
          DebutPlanningEvenement: format(new Date(appointment.DebutPlanningEvenement), 'dd/MM HH:mm'),
          FinPlanningEvenement: format(new Date(appointment.FinPlanningEvenement), 'dd/MM HH:mm'),
          AnnotationPlanningEvenement: appointment.AnnotationPlanningEvenement,
          IdEmploye: employeeName,
          EtapeValidation: appointment.EtapeValidation,
          Etiquette: appointment.Etiquette?.LibelleLongPlanningEtiquette,
        };
        if (event.Type === 'Chantier') {
          Object.assign(values, {
            Identifiant: event.Identifiant,
            PoleActivite: event.PoleActivite,
            Etat: event.Etat,
            AdresseChantier: event.AdresseChantier,
            ChargeAffaire: event.ChargeAffaire || chargeeAffaire,
            ChefChantier: event.ChefChantier,
            NumeroChargeAffaire: event.NumeroChargeAffaire,
            NumeroChefChantier: event.NumeroChefChantier,
            DateOS: event.DateOS,
            DateFin: event.DateFin,
            TM: event.TM,
            HR: event.HR,
            SH: event.SH,
            DPF: event.DPF,
            RPF: event.RPF,
            AP: event.AP,
            SP: event.SP,
          });
        }
        const dynamicValue = [event, appointment]
          .map((src) =>
            field.split('.').reduce<unknown>((acc, part) => {
              if (acc === null || typeof acc !== 'object') return undefined;
              return Reflect.get(acc, part);
            }, src)
          )
          .find((candidate) => candidate !== undefined && candidate !== null && candidate !== '');

        const value = values[field] ?? dynamicValue;
        return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
      };

      const primaryFields = displayConfig.primaryFieldRows?.flat() || displayConfig.primaryFields;
      const secondaryFields = displayConfig.secondaryFieldRows?.flat() || displayConfig.secondaryFields;
      const primaryDisplayFields = primaryFields.map((field) => ({
        field,
        value: getFieldValue(field),
      }));
      const secondaryDisplayFields = secondaryFields.map((field) => ({
        field,
        value: getFieldValue(field),
      }));
      const primaryLabel = primaryDisplayFields.map(({ value }) => value).filter(Boolean).join('');
      const secondaryLabel = secondaryDisplayFields.map(({ value }) => value).filter(Boolean).join('');
      return {
        titleText: [primaryLabel, secondaryLabel].filter(Boolean).join(' - '),
        primaryLabel,
        secondaryLabel,
        primaryDisplayFields,
        secondaryDisplayFields,
      };
    }

    if (event.Type === 'Chantier') {
      const codeAndId = [event.CodePlanningRessource, event.Identifiant]
        .filter((v) => v !== undefined && v !== null && v !== '')
        .join(' - ');

      return {
        titleText: [codeAndId, event.LibellePlanningRessource].filter(Boolean).join(' - '),
        primaryLabel: codeAndId,
        secondaryLabel: chargeeAffaire,
        primaryDisplayFields: [],
        secondaryDisplayFields: [],
      };
    }

    return {
      titleText: event.LibellePlanningRessource,
      primaryLabel: event.LibellePlanningRessource,
      secondaryLabel: appointment.EtapeValidation,
      primaryDisplayFields: [],
      secondaryDisplayFields: [],
    };
  }, [
    event,
    appointment,
    chargeeAffaire,
    employeeName,
    displayConfig,
    appointmentFieldOptions,
    imageFieldCode,
  ]);

  const imageFieldIndex = primaryDisplayFields.findIndex(({ field }) => field === imageFieldCode);
  const hasConfiguredImageField = Boolean(displayConfig && imageFieldIndex !== -1);
  const secondaryImageSplitIndex = hasConfiguredImageField
    ? Math.max(
        0,
        Math.min(
          displayConfig?.secondaryImageSplitIndex ??
            Math.min(imageFieldIndex, secondaryDisplayFields.length),
          imageFieldIndex,
          secondaryDisplayFields.length
        )
      )
    : 0;
  const hasSecondaryDisplayValues = secondaryDisplayFields.some(({ value }) => Boolean(value));

  const previewPrimaryFields =
    displayConfig?.primaryFieldRows?.[0]?.length
      ? displayConfig.primaryFieldRows[0]
      : displayConfig?.primaryFields ?? [];
  const previewSecondaryFields =
    displayConfig?.secondaryFieldRows?.[0]?.length
      ? displayConfig.secondaryFieldRows[0]
      : displayConfig?.secondaryFields ?? [];
  const previewImageIndex = imageFieldCode
    ? previewPrimaryFields.indexOf(imageFieldCode)
    : -1;
  const hasPreviewImageField = Boolean(preview && displayConfig && previewImageIndex !== -1);
  const previewImageSplitIndex = hasPreviewImageField
    ? Math.max(
        0,
        Math.min(
          displayConfig?.secondaryImageSplitIndex ??
            Math.min(previewImageIndex, previewSecondaryFields.length),
          previewImageIndex,
          previewSecondaryFields.length
        )
      )
    : 0;
  const previewImageColumn = previewImageIndex + 1;

  // Priorité aux couleurs de l'état si renseignées, sinon celles de la ressource
  const isDesktopChantier = !isMobile && event?.Type === 'Chantier';
  const appointmentColor =
    appointment.Etat?.CouleurFondPlanningEtat ||
    (isDesktopChantier ? defaultChantierColors?.CouleurFondParDefaut : undefined) ||
    event?.CouleurFondPlanningRessource ||
    '#1E40AF';
  const appointmentBorderColor =
    appointment.Etat?.CouleurBordurePlanningEtat ||
    (isDesktopChantier ? defaultChantierColors?.CouleurBordureParDefaut : undefined) ||
    event?.CouleurBordurePlanningRessource ||
    '#1E40AF';
  const appointmentTextColor =
    appointment.Etat?.CouleurTextePlanningEtat ||
    (isDesktopChantier ? defaultChantierColors?.CouleurTexteParDefaut : undefined) ||
    event?.CouleurTextePlanningRessource ||
    '#FFFFFF';

  const containerStyle = useMemo<React.CSSProperties>(() => {
    let transitionValue =
      'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), width 0.15s ease-out, box-shadow 0.15s ease-in-out, opacity 0.2s ease-in-out';

    if (isDragging || !hasMountedRef.current) {
      transitionValue = 'none';
    } else if (isResizing) {
      transitionValue =
        'width 0.08s cubic-bezier(0.2, 0, 0, 1), transform 0.08s cubic-bezier(0.2, 0, 0, 1)';
    }

    // Hachures inclinées dans le sens inverse (-45deg) du mode ghost (45deg)
    const hatchedBackgroundImage =
      !isGhost && isHatched
        ? 'repeating-linear-gradient(-45deg, transparent 0px, transparent 8px, rgba(255, 255, 255, 0.28) 8px, rgba(255, 255, 255, 0.28) 14px)'
        : undefined;

    return {
      width: source === 'demo' ? '100%' : `${appointmentWidthPx}px`,
      height: preview ? 'auto' : `${CELL_HEIGHT}px`,
      minHeight: `${CELL_HEIGHT}px`,
      minWidth: source === 'demo' ? '100%' : `${INTERVAL_WIDTH}px`,
      pointerEvents: isDragging ? 'none' : 'auto',
      transform: `translate3d(${computedLeft}px, ${absoluteTop}px, 0)`,
      left: 0,
      top: 0,
      willChange: isDragging || isResizing ? 'transform, width' : 'auto',
      backgroundColor: isGhost ? 'transparent' : appointmentColor,
      backgroundImage: hatchedBackgroundImage,
      border: isGhost ? 'none' : `2px solid ${appointmentBorderColor}`,
      color: appointmentTextColor,
      transition: transitionValue,
      zIndex: isGhost ? 30 : (isDragging ? 40 : (20 + (appointment.PlanningEvenementPriorite || 0))),
      cursor: (isInactive || isLocked)
        ? 'not-allowed'
        : (isDragging ? 'grabbing' : (source === 'calendar' && canEdit ? 'grab' : source === 'demo' ? 'default' : 'pointer')),
    };
  }, [
    source, appointmentWidthPx, preview, INTERVAL_WIDTH, isDragging, computedLeft, absoluteTop,
    isResizing, isGhost, isHatched, appointmentColor, appointmentBorderColor, appointmentTextColor,
    appointment.PlanningEvenementPriorite, isInactive, isLocked, canEdit
  ]);

  const hasSpaceForBothHandles = appointmentWidthPx >= 60;
  const isSmallAppointment = appointmentWidthPx < (INTERVAL_WIDTH * 1.5);
  const handleWidth = `${Math.min(appointmentWidthPx * 0.1, 12)}px`;
  const canInteract = source === 'calendar' && !isInactive && !isLocked;

  const isSpecialField = useCallback(
    (fieldCode: string) =>
      Boolean(fieldCode) &&
      (displayConfig?.specialFields?.includes(fieldCode) ||
        appointmentFieldOptions.find((option) => option.Code === fieldCode)?.CaractereSpecial === true),
    [displayConfig?.specialFields, appointmentFieldOptions]
  );

  // Concepteur : grille de 4 emplacements fixes par ligne (permettant de laisser une case vide en position 1 et de déposer en 2, 3, etc.)
  const renderPreviewDesigner = (): React.ReactNode => {
    const rowCodesByIndex = [previewPrimaryFields, previewSecondaryFields];

    const isRowBlocked = (
      rowCodes: string[],
      incomingCode: string | undefined,
      rowIndex: number,
      targetSlotIndex: number,
      imageSide?: 'before' | 'after'
    ) => {
      if (incomingCode === imageFieldCode && rowIndex !== 0) return true;
      if (
        incomingCode === imageFieldCode &&
        rowIndex === 0 &&
        previewSecondaryFields.filter(Boolean).length > MAX_PC_DISPLAY_POSITIONS - 1
      ) {
        return true;
      }

      const existingAtTarget = rowCodes[targetSlotIndex];
      const isSwappingWithOccupiedSlot = Boolean(existingAtTarget && existingAtTarget !== incomingCode);

      // Si on dépose sur une case déjà occupée par un champ différent, on autorise le remplacement/échange si les quotas restent valides
      const activeFields = rowCodes.filter(
        (field, idx) => Boolean(field) && field !== incomingCode && (!isSwappingWithOccupiedSlot || idx !== targetSlotIndex)
      );

      const specialCount = activeFields.filter(
        (field) => field !== imageFieldCode && isSpecialField(field)
      ).length;
      const regularCount = activeFields.filter(
        (field) => field !== imageFieldCode && !isSpecialField(field)
      ).length;

      if (hasPreviewImageField && rowIndex === 1 && !isSwappingWithOccupiedSlot) {
        const sourceIndex = rowCodes.indexOf(incomingCode ?? '');
        const splitIndex = Math.max(
          0,
          previewImageSplitIndex -
            (sourceIndex >= 0 && sourceIndex < previewImageSplitIndex ? 1 : 0)
        );
        const side =
          imageSide ??
          (sourceIndex >= 0 && sourceIndex < previewImageSplitIndex ? 'before' : 'after');
        const sideCapacity =
          side === 'before' ? previewImageIndex : MAX_PC_DISPLAY_POSITIONS - previewImageColumn;
        const sideCount = side === 'before' ? splitIndex : activeFields.length - splitIndex;
        if (sideCount >= sideCapacity) return true;
      }

      if (!incomingCode) {
        return (
          regularCount >= MAX_PC_REGULAR_FIELDS_PER_ROW &&
          specialCount >= MAX_PC_SPECIAL_FIELDS_PER_ROW
        );
      }
      if (incomingCode === imageFieldCode) return false;

      return isSpecialField(incomingCode)
        ? specialCount >= MAX_PC_SPECIAL_FIELDS_PER_ROW
        : regularCount >= MAX_PC_REGULAR_FIELDS_PER_ROW;
    };

    const renderDraggableChip = (
      fieldCode: string,
      column: 'primaryFields' | 'secondaryFields'
    ) => {
      const option = appointmentFieldOptions.find((item) => item.Code === fieldCode);
      const special = isSpecialField(fieldCode);
      const fieldLabel = displayConfig?.fieldLabels?.[fieldCode] || option?.Libelle || fieldCode;
      const label = fieldCode === imageFieldCode ? `${fieldLabel} (2 lignes)` : fieldLabel;
      const isHighlighted = highlightedFieldCode === fieldCode;

      return (
        <div
          draggable
          title={fieldLabel}
          onMouseEnter={() => onFieldHighlightChange?.(fieldCode)}
          onMouseLeave={() => onFieldHighlightChange?.(null)}
          onDragStart={(e) => {
            e.stopPropagation();
            onFieldDragStart?.(e, column, fieldCode);
          }}
          className={`relative group/field flex h-full w-full min-w-0 items-center justify-center rounded px-2 py-0.5 cursor-grab active:cursor-grabbing transition-all ${
            special
              ? 'bg-amber-400/25 ring-1 ring-inset ring-amber-200/80 font-mono font-bold text-amber-100 hover:bg-amber-400/35'
              : 'bg-black/25 hover:bg-black/35 ring-1 ring-inset ring-white/30'
          } ${isHighlighted ? '!ring-2 !ring-white bg-white/30' : ''}`}
        >
          <span className="min-w-0 flex-1 truncate text-center">{label}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveField?.(column, fieldCode);
            }}
            className="absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer opacity-0 group-hover/field:opacity-100 rounded p-0.5 bg-black/40 hover:bg-red-500/90 transition-opacity"
            title={`Retirer ${fieldLabel}`}
            aria-label={`Retirer ${label}`}
          >
            <X size={11} />
          </button>
        </div>
      );
    };

    const renderFixedSlot = (rowIndex: number, slotIndex: number) => {
      const column: 'primaryFields' | 'secondaryFields' =
        rowIndex === 0 ? 'primaryFields' : 'secondaryFields';
      const rowCodes = rowCodesByIndex[rowIndex]!;
      const fieldCode = rowCodes[slotIndex] || '';
      const slotOption = fieldCode
        ? appointmentFieldOptions.find((item) => item.Code === fieldCode)
        : undefined;
      const slotLabel = fieldCode
        ? displayConfig?.fieldLabels?.[fieldCode] || slotOption?.Libelle || fieldCode
        : '';
      const imageSide: 'before' | 'after' | undefined =
        hasPreviewImageField && rowIndex === 1
          ? slotIndex < previewImageSplitIndex
            ? 'before'
            : 'after'
          : undefined;

      // Identifiant de cible transmis au parent : code du champ présent dans la case, ou identifiant explicite de position vide
      const slotTargetId = fieldCode || `__slot_${slotIndex}`;

      const isActiveTarget =
        dragOverInfo?.column === column &&
        dragOverInfo?.rowIndex === rowIndex &&
        dragOverInfo?.fieldCode === slotTargetId &&
        !dragOverInfo?.blocked;

      const isBlockedSlot =
        dragOverInfo?.blocked &&
        dragOverInfo.column === column &&
        dragOverInfo.rowIndex === rowIndex &&
        dragOverInfo.fieldCode === slotTargetId;

      return (
        <div
          key={`${rowIndex}-slot-${slotIndex}`}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const incoming = draggedFieldCode || e.dataTransfer.getData('text/plain');
            const blocked = isRowBlocked(rowCodes, incoming, rowIndex, slotIndex, imageSide);
            e.dataTransfer.dropEffect = blocked ? 'none' : 'move';
            onPreviewDragOver?.(
              e,
              column,
              rowIndex,
              slotTargetId,
              blocked,
              false,
              'values',
              imageSide
            );
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onPreviewDragLeave?.();
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const incoming = draggedFieldCode || e.dataTransfer.getData('text/plain');
            if (!isRowBlocked(rowCodes, incoming, rowIndex, slotIndex, imageSide)) {
              onPreviewDrop?.(e, column, rowIndex, slotTargetId, false, imageSide);
            }
          }}
          title={
            fieldCode
              ? slotLabel
              : `Position ${slotIndex + 1} vide — Déposez un champ ou un caractère spécial ici`
          }
          className={`relative flex h-[28px] w-full min-w-0 items-center justify-center overflow-hidden rounded transition-all ${
            fieldCode
              ? 'p-0'
              : 'border-2 border-dashed border-white/75 bg-white/10 px-1 hover:bg-white/20'
          } ${
            isActiveTarget
              ? '!border-solid !border-white !bg-white/30 ring-2 ring-white'
              : ''
          } ${
            isBlockedSlot
              ? '!border-solid !border-red-300 !bg-red-500/40 ring-2 ring-red-300'
              : ''
          }`}
        >
          {fieldCode ? (
            renderDraggableChip(fieldCode, column)
          ) : (
            <span className="pointer-events-none select-none text-[10px] font-semibold text-white/75">
              +{slotIndex + 1}
            </span>
          )}
        </div>
      );
    };

    // Rendu Concepteur AVEC Image (Image sur 2 lignes + emplacements fixes de même largeur autour)
    if (hasPreviewImageField && imageFieldCode) {
      const previewImageCode = imageFieldCode;
      const previewImageLabel =
        displayConfig?.fieldLabels?.[previewImageCode] ||
        appointmentFieldOptions.find((item) => item.Code === previewImageCode)?.Libelle ||
        'Image';
      const hasBeforeSlots = previewImageIndex > 0;
      const afterCount = Math.max(1, MAX_PC_DISPLAY_POSITIONS - previewImageIndex - 1);

      return (
        <div
          className="grid min-w-0 flex-1 items-stretch gap-x-1.5 gap-y-1.5 overflow-hidden"
          style={{
            gridTemplateColumns: [
              ...(hasBeforeSlots ? [`${previewImageIndex}fr`] : []),
              '32px',
              `${afterCount}fr`,
            ].join(' '),
            gridTemplateRows: 'repeat(2, minmax(28px, auto))',
          }}
        >
          {[0, 1].map((rowIndex) => (
            <React.Fragment key={rowIndex}>
              {hasBeforeSlots && (
                <div
                  className="grid items-center gap-1"
                  style={{
                    gridColumn: 1,
                    gridRow: rowIndex + 1,
                    gridTemplateColumns: `repeat(${previewImageIndex}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: previewImageIndex }, (_, i) =>
                    renderFixedSlot(rowIndex, i)
                  )}
                </div>
              )}
              <div
                className="grid items-center gap-1"
                style={{
                  gridColumn: hasBeforeSlots ? 3 : 2,
                  gridRow: rowIndex + 1,
                  gridTemplateColumns: `repeat(${afterCount}, minmax(0, 1fr))`,
                }}
              >
                {Array.from({ length: afterCount }, (_, i) => {
                  const slotIndex =
                    rowIndex === 0
                      ? previewImageIndex + 1 + i
                      : previewImageSplitIndex + i;
                  return renderFixedSlot(rowIndex, slotIndex);
                })}
              </div>
            </React.Fragment>
          ))}

          {/* Tuile Image draggable sur 2 lignes */}
          <div
            draggable
            title={previewImageLabel}
            onMouseEnter={() => onFieldHighlightChange?.(previewImageCode)}
            onMouseLeave={() => onFieldHighlightChange?.(null)}
            onDragStart={(e) => {
              e.stopPropagation();
              onFieldDragStart?.(e, 'primaryFields', previewImageCode);
            }}
            className={`relative group/field flex min-w-0 cursor-grab active:cursor-grabbing items-center justify-center overflow-hidden rounded bg-black/25 ring-1 ring-inset ring-white/50 ${
              highlightedFieldCode === previewImageCode ? '!ring-2 !ring-white bg-white/30' : ''
            }`}
            style={{
              gridColumn: hasBeforeSlots ? 2 : 1,
              gridRow: '1 / span 2',
            }}
          >
            {effectiveImageUrl ? (
              <img
                src={effectiveImageUrl}
                draggable={false}
                className="h-6 w-6 rounded-full object-cover"
                loading="lazy"
                alt={previewImageLabel}
              />
            ) : (
              <span className="text-[10px] italic opacity-85">Image</span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemoveField?.('primaryFields', previewImageCode);
              }}
              className="absolute right-0 top-0 cursor-pointer rounded bg-black/50 p-0.5 opacity-0 group-hover/field:opacity-100 hover:bg-red-500/80"
              title={`Retirer ${previewImageLabel}`}
              aria-label={`Retirer ${previewImageLabel}`}
            >
              <X size={11} />
            </button>
          </div>
        </div>
      );
    }

    // Rendu Concepteur SANS Image : 2 lignes de 4 positions fixes chacune
    return (
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        {([0, 1] as const).map((rowIndex) => {
          const column: 'primaryFields' | 'secondaryFields' =
            rowIndex === 0 ? 'primaryFields' : 'secondaryFields';
          const isBlockedRow =
            dragOverInfo?.column === column &&
            dragOverInfo?.rowIndex === rowIndex &&
            dragOverInfo?.blocked === true;

          return (
            <div key={rowIndex} className="relative flex items-center gap-1">
              {rowIndex === 0 && isLocked && LOCK_ICON_SVG}
              <div className="grid min-w-0 flex-1 grid-cols-4 gap-1">
                {Array.from({ length: MAX_PC_DISPLAY_POSITIONS }, (_, slotIndex) =>
                  renderFixedSlot(rowIndex, slotIndex)
                )}
              </div>
              {isBlockedRow && (
                <span
                  className="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200 shadow-sm z-50"
                  role="status"
                >
                  Ligne pleine : max. {MAX_PC_REGULAR_FIELDS_PER_ROW} champs + {MAX_PC_SPECIAL_FIELDS_PER_ROW} caractère spécial
                </span>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const attachDragRef = useCallback((node: HTMLDivElement | null) => {
    if (node && canInteract && canEdit) drag(node);
  }, [canInteract, canEdit, drag]);

  useEffect(() => {
    const scrollContainer = mainScrollRef?.current;
    const contentEl = contentRef.current;
    const appointmentEl = contentEl?.offsetParent;
    if (!scrollContainer || !contentEl || !appointmentEl || isGhost || source === 'demo') return;

    const updateStickyPosition = () => {
      const scrollportLeft = scrollContainer.getBoundingClientRect().left + scrollContainer.clientLeft;
      const appointmentRect = appointmentEl.getBoundingClientRect();
      const contentLeft = appointmentRect.left + contentEl.offsetLeft;

      contentEl.style.maxWidth = `${Math.min(appointmentEl.clientWidth, scrollContainer.clientWidth)}px`;
      const contentWidth = contentEl.offsetWidth;
      const maxOffset = Math.max(0, appointmentRect.right - contentLeft - contentWidth);
      const offset = Math.min(Math.max(0, scrollportLeft - contentLeft), maxOffset);

      contentEl.style.transform = `translate3d(${offset}px, 0, 0)`;
    };

    updateStickyPosition();
    scrollContainer.addEventListener('scroll', updateStickyPosition, { passive: true });

    const resizeObserver = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(updateStickyPosition);
    resizeObserver?.observe(scrollContainer);

    return () => {
      scrollContainer.removeEventListener('scroll', updateStickyPosition);
      resizeObserver?.disconnect();
    };
  }, [mainScrollRef, isGhost, source, appointmentWidthPx, computedLeft]);

  if (source !== 'demo' && event.droits?.canView !== true) return null;

  return (
    <div
      ref={attachDragRef}
      onClick={handleAppointmentClick}
      onDoubleClick={handleAppointmentDoubleClick}
      onContextMenu={onContextMenuHandler}
      onMouseDown={canEdit && !preview ? handleDragStart : undefined}
      onDragStart={preview ? (e) => e.stopPropagation() : undefined}
      onDragEnter={preview ? (e) => e.stopPropagation() : undefined}
      onDragOver={preview ? (e) => e.stopPropagation() : undefined}
      onDrop={preview ? (e) => e.stopPropagation() : undefined}
      className={`
        appointment-item rounded-xl text-sm
        flex flex-shrink-0 items-center gap-2 overflow-visible whitespace-nowrap text-ellipsis
        z-20 hover:!z-30 ${preview ? 'py-1.5 px-2' : 'h-11'} group
        ${!isGhost ? 'shadow-md hover:shadow-xl' : 'shadow-none'}
        ${isDragging && source === 'calendar' ? 'opacity-60 duration-0' : 'opacity-100 duration-200'}
        ${source === 'calendar' && isSelected ? 'ring-3 ring-color' : ''}
        ${source === 'calendar' ? 'absolute cursor-grab' : 'block'}
        ${className}
      `}
      title={preview ? undefined : titleText}
      style={containerStyle}
    >
      {/* ZONES D'ARRIÈRE-PLAN POUR LE MODE GHOST */}
      {isGhost && ghostSegments.map((segment, index) => {
        const isFirst = index === 0;
        const isLast = index === ghostSegments.length - 1;
        const baseBorder = `2px solid ${appointmentBorderColor}`;
        const hasLeftBorder = segment.widthGhost === 0 && isFirst;

        return (
          <React.Fragment key={index}>
            {segment.widthGhost > 0 && (
              <div
                className="absolute top-0 bottom-0 transition-shadow duration-150 group-hover:shadow-lg"
                style={{
                  left: `${segment.leftOffset}px`,
                  width: `${segment.widthGhost}px`,
                  backgroundImage: `repeating-linear-gradient(45deg, ${appointmentColor} 0px, ${appointmentColor} 10px, rgba(255,255,255,0.8) 10px, rgba(255,255,255,0.8) 20px)`,
                  opacity: isInactive ? 0.2 : 0.4,
                  border: '2px dashed rgba(0,0,0,0.2)',
                  borderRight: segment.widthNoGhost > 0 ? 'none' : undefined,
                  borderLeft: isFirst ? undefined : 'none',
                  borderRadius: isFirst ? '0.75rem 0 0 0.75rem' : '0',
                  zIndex: 1
                }}
              />
            )}
            {segment.widthNoGhost > 0 && (
              <div
                className="absolute top-0 bottom-0 transition-shadow duration-150 group-hover:shadow-lg"
                style={{
                  left: `${segment.leftOffset + segment.widthGhost}px`,
                  width: `${segment.widthNoGhost}px`,
                  backgroundColor: appointmentColor,
                  borderTop: baseBorder,
                  borderBottom: baseBorder,
                  borderLeft: hasLeftBorder ? baseBorder : 'none',
                  borderRight: isLast ? baseBorder : 'none',
                  borderRadius: isLast && hasLeftBorder ? '0.75rem' : isLast ? '0 0.75rem 0.75rem 0' : hasLeftBorder ? '0.75rem 0 0 0.75rem' : '0',
                  opacity: isInactive ? 0.5 : 1,
                  zIndex: 1,
                }}
              />
            )}
          </React.Fragment>
        );
      })}

      {/* Handle de redimensionnement gauche */}
      {canInteract && (
        <div
          className="absolute top-0 h-full cursor-ew-resize z-30"
          title={isSmallAppointment ? "Redimensionner (côté gauche)" : "Redimensionner"}
          onMouseDown={(e) => canEdit && handleMouseDown(e, 'left')}
          style={{
            borderRadius: '4px 0 0 4px',
            cursor: !canEdit ? 'default' : 'ew-resize',
            width: handleWidth
          }}
        />
      )}

      {/* CONTENU */}
      {!isGhost && (
        <div
          ref={contentRef}
          className="relative z-10 flex h-full w-full min-w-0 items-center gap-2"
          style={{
            opacity: isInactive ? 0.5 : 1,
          }}
        >
          {effectiveImageUrl && !hasConfiguredImageField ? (
            <img src={effectiveImageUrl} draggable={false} className="w-6 h-6 object-cover flex-shrink-0 rounded-full" loading="lazy" alt="" />
          ) : !hasConfiguredImageField ? (
            <div className="w-6 h-6 flex items-center justify-center rounded-full flex-shrink-0" />
          ) : null}

          {preview && displayConfig ? (
            renderPreviewDesigner()
          ) : (
            hasConfiguredImageField ? (
              <>
                {isLocked && LOCK_ICON_SVG}
                {(() => {
                  const primaryBefore = primaryDisplayFields
                    .slice(0, imageFieldIndex)
                    .filter(({ value }) => Boolean(value));
                  const primaryAfter = primaryDisplayFields
                    .slice(imageFieldIndex + 1)
                    .filter(({ value }) => Boolean(value));
                  const secondaryBefore = secondaryDisplayFields
                    .slice(0, secondaryImageSplitIndex)
                    .filter(({ value }) => Boolean(value));
                  const secondaryAfter = secondaryDisplayFields
                    .slice(secondaryImageSplitIndex)
                    .filter(({ value }) => Boolean(value));

                  const hasBefore = primaryBefore.length > 0 || secondaryBefore.length > 0;
                  const hasAfter = primaryAfter.length > 0 || secondaryAfter.length > 0;

                  const columns = [
                    ...(hasBefore ? ['max-content'] : []),
                    '24px',
                    ...(hasAfter ? ['minmax(0, 1fr)'] : []),
                  ];

                  const beforeCol = hasBefore ? 1 : 0;
                  const imageCol = hasBefore ? 2 : 1;
                  const afterCol = imageCol + 1;

                  return (
                    <div
                      className="grid min-w-0 flex-1 items-center gap-x-1.5 overflow-hidden px-1.5 py-0.5"
                      style={{
                        gridTemplateColumns: columns.join(' '),
                        gridTemplateRows: 'repeat(2, minmax(0, 1fr))',
                      }}
                    >
                      {/* Ligne 1 - Avant l'image */}
                      {primaryBefore.length > 0 && (
                        <div
                          className="flex min-w-0 items-center gap-0.5 overflow-hidden"
                          style={{
                            gridColumn: beforeCol,
                            gridRow: hasSecondaryDisplayValues ? 1 : '1 / span 2',
                          }}
                        >
                          {primaryBefore.map(({ field, value }) => (
                            <span
                              key={`primary-${field}`}
                              className="appointment-text truncate text-xs font-semibold"
                            >
                              {value}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Image sur 2 lignes */}
                      <div
                        className="flex items-center justify-center"
                        style={{
                          gridColumn: imageCol,
                          gridRow: '1 / span 2',
                        }}
                      >
                        {effectiveImageUrl ? (
                          <img
                            src={effectiveImageUrl}
                            draggable={false}
                            className="h-6 w-6 rounded-full object-cover"
                            loading="lazy"
                            alt=""
                          />
                        ) : (
                          <div className="h-6 w-6 rounded-full" />
                        )}
                      </div>

                      {/* Ligne 1 - Après l'image */}
                      {primaryAfter.length > 0 && (
                        <div
                          className="flex min-w-0 items-center gap-0.5 overflow-hidden"
                          style={{
                            gridColumn: afterCol,
                            gridRow: hasSecondaryDisplayValues ? 1 : '1 / span 2',
                          }}
                        >
                          {primaryAfter.map(({ field, value }) => (
                            <span
                              key={`primary-${field}`}
                              className="appointment-text truncate text-xs font-semibold"
                            >
                              {value}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Ligne 2 - Avant l'image */}
                      {secondaryBefore.length > 0 && (
                        <div
                          className="flex min-w-0 items-center gap-0.5 overflow-hidden"
                          style={{
                            gridColumn: beforeCol,
                            gridRow: 2,
                          }}
                        >
                          {secondaryBefore.map(({ field, value }) => (
                            <span
                              key={`secondary-${field}`}
                              className="truncate text-xs opacity-95"
                            >
                              {value}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Ligne 2 - Après l'image */}
                      {secondaryAfter.length > 0 && (
                        <div
                          className="flex min-w-0 items-center gap-0.5 overflow-hidden"
                          style={{
                            gridColumn: afterCol,
                            gridRow: 2,
                          }}
                        >
                          {secondaryAfter.map(({ field, value }) => (
                            <span
                              key={`secondary-${field}`}
                              className="truncate text-xs opacity-95"
                            >
                              {value}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
            ) : (
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-center gap-1.5 overflow-hidden">
                  {isLocked && LOCK_ICON_SVG}
                  <span className="appointment-text truncate max-w-full text-xs font-semibold">
                    {primaryLabel}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs truncate">
                  <span className="truncate">{secondaryLabel}</span>
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* ICÔNES (Annotation / Étiquette hover) ANCRÉES TOUT À DROITE DE L'ÉVÉNEMENT */}
      {!isGhost && !preview && (appointment.AnnotationPlanningEvenement || (appointment.Etiquette && tagPlacement === 'hover')) && (
        <div
          className="absolute right-1.5 bottom-0.5 z-40"
          style={{ opacity: isInactive ? 0.5 : 1 }}
        >
          <AppointmentMetadata
            annotation={appointment.AnnotationPlanningEvenement}
            tagText={tagPlacement === 'hover' ? appointment.Etiquette?.LibelleLongPlanningEtiquette : undefined}
            mainScrollRef={mainScrollRef as React.RefObject<HTMLDivElement>}
            annotationImgSvg={ANNOTATION_ICON_SVG}
            tagImgSvg={TAG_ICON_SVG}
          />
        </div>
      )}

      {/* ÉTIQUETTE FIXE ANCRÉE TOUT À DROITE DE L'ÉVÉNEMENT */}
      {!isGhost && !preview && appointment.Etiquette?.IdPlanningEtiquette && tagPlacement === 'fixed' && (
        <div
          className="absolute right-2 bg-page -bottom-3 z-40 px-1.5 py-0.5 rounded-sm text-xs font-medium shadow-sm pointer-events-none"
          style={{
            color: 'var(--contraste-max)',
            maxWidth: 'calc(100% - 12px)',
            border: '1px solid var(--color-gray-400)',
            opacity: isInactive ? 0.5 : 1,
          }}
        >
          <span className="truncate block">
            {appointment.Etiquette.LibelleLongPlanningEtiquette}
          </span>
        </div>
      )}

      {/* Handle de redimensionnement droit */}
      {canInteract && (
        <div
          className={`absolute top-0 h-full cursor-ew-resize z-30 ${isSmallAppointment || !hasSpaceForBothHandles ? 'right-0 w-1/3 bg-transparent' : '-right-1 w-3'}`}
          title={isSmallAppointment ? "Redimensionner (côté droit)" : "Redimensionner"}
          onMouseDown={(e) => canEdit && handleMouseDown(e, 'right')}
          style={{
            borderRadius: '0 4px 4px 0',
            cursor: !canEdit ? 'default' : 'ew-resize',
            width: handleWidth
          }}
        />
      )}
    </div>
  );
};

const areGhostIntervalsEqual = (
  a?: { start: number; end: number } | { start: number; end: number }[],
  b?: { start: number; end: number } | { start: number; end: number }[]
): boolean => {
  if (a === b) return true;
  if (!a || !b) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i]!.start !== b[i]!.start || a[i]!.end !== b[i]!.end) return false;
    }
    return true;
  }
  if (!Array.isArray(a) && !Array.isArray(b)) {
    return a.start === b.start && a.end === b.end;
  }
  return false;
};

const arePropsEqual = (prev: AppointmentItemProps, next: AppointmentItemProps) => {
  return (
    prev.appointment.IdPlanningEvenement === next.appointment.IdPlanningEvenement &&
    prev.isFullDay === next.isFullDay &&
    prev.appointment.isLocked === next.appointment.isLocked &&
    prev.appointment.Etat?.EstVerrouillePlanningEtat === next.appointment.Etat?.EstVerrouillePlanningEtat &&
    prev.appointment.Etat?.EstHachurePlanningEtat === next.appointment.Etat?.EstHachurePlanningEtat &&
    prev.appointment.Etat?.IdPlanningEtat === next.appointment.Etat?.IdPlanningEtat &&
    prev.appointment.Etat?.CouleurFondPlanningEtat === next.appointment.Etat?.CouleurFondPlanningEtat &&
    prev.appointment.Etat?.CouleurBordurePlanningEtat === next.appointment.Etat?.CouleurBordurePlanningEtat &&
    prev.appointment.Etat?.CouleurTextePlanningEtat === next.appointment.Etat?.CouleurTextePlanningEtat &&
    prev.appointment.Etat?.Image?.id === next.appointment.Etat?.Image?.id &&
    prev.appointment.Etat?.Image?.image === next.appointment.Etat?.Image?.image &&
    prev.appointment.EtapeValidation === next.appointment.EtapeValidation &&
    prev.appointment.DebutPlanningEvenement === next.appointment.DebutPlanningEvenement &&
    prev.appointment.FinPlanningEvenement === next.appointment.FinPlanningEvenement &&
    prev.appointment.AnnotationPlanningEvenement === next.appointment.AnnotationPlanningEvenement &&
    prev.appointment.Etiquette?.IdPlanningEtiquette === next.appointment.Etiquette?.IdPlanningEtiquette &&
    prev.appointment.Etiquette?.LibelleLongPlanningEtiquette === next.appointment.Etiquette?.LibelleLongPlanningEtiquette &&
    prev.appointment.PlanningEvenementPriorite === next.appointment.PlanningEvenementPriorite &&
    prev.absoluteLeft === next.absoluteLeft &&
    prev.absoluteWidth === next.absoluteWidth &&
    prev.absoluteTop === next.absoluteTop &&
    prev.isGhost === next.isGhost &&
    prev.isSelected === next.isSelected &&
    prev.isDisplayWeekend === next.isDisplayWeekend &&
    prev.isInactive === next.isInactive &&
    prev.tagPlacement === next.tagPlacement &&
    prev.chargeeAffaire === next.chargeeAffaire &&
    prev.appointmentDisplayConfig === next.appointmentDisplayConfig &&
    prev.employeeName === next.employeeName &&
    prev.event === next.event &&
    prev.preview === next.preview &&
    prev.draggedFieldCode === next.draggedFieldCode &&
    prev.dragOverInfo === next.dragOverInfo &&
    prev.highlightedFieldCode === next.highlightedFieldCode &&
    areGhostIntervalsEqual(prev.ghostInterval, next.ghostInterval)
  );
};

export default memo(AppointmentItem, arePropsEqual);