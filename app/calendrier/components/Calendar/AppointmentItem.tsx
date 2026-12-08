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
  event,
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
    event.Type === 'Projet'
      ? 'Projet'
      : event.Type === 'Paie'
        ? 'SocialRubriquePaie'
        : 'PlanningRubriquePersonnalise';
  const displayConfig = appointmentDisplayConfig === undefined
    ? eventAppointmentDisplays[appointmentDisplayType] ?? eventAppointmentDisplay
    : appointmentDisplayConfig;
  const imageFieldCode = getAppointmentImageFieldCode(appointmentFieldOptions);

  const canEdit = useMemo(() => {
    if (event.Type === 'Projet') {
      return hasPermission(232, 3) || hasPermission(225, 3);
    }
    if (event.Type === 'Paie') {
      return hasPermission(231, 3) || hasPermission(226, 3);
    }
    if (event.Type === 'Rubrique Perso') {
      return hasPermission(234, 3) || hasPermission(226, 3);
    }

    return false;
  }, [hasPermission, event.Type]);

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
  }, [startDate, endDate]);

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

  const chargeAffairePaddingRight = useMemo(() => {
    if (preview) return 0;
    const hasAnnotation = !!appointment.AnnotationPlanningEvenement;
    const hasTag = !!appointment.Etiquette && !isGhost;
    if (!hasAnnotation && !hasTag) return 0;

    let iconSpace = hasAnnotation ? 20 : 0;
    if (hasTag) {
      if (tagPlacement === 'hover') {
        iconSpace += 20;
      } else {
        const tag = appointment.Etiquette?.LibelleLongPlanningEtiquette || '';
        iconSpace += Math.min(120, 6 * tag.length + 16) + 4;
      }
    }
    return iconSpace + 4;
  }, [appointment.AnnotationPlanningEvenement, appointment.Etiquette, isGhost, preview, tagPlacement]);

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
        if (field === imageFieldCode) return '';
        const option = appointmentFieldOptions.find((fieldOption) => fieldOption.Code === field);
        if (option?.CaractereSpecial || displayConfig.specialFields?.includes(field)) {
          return field;
        }

        const values: Record<string, unknown> = {
          LibellePlanningRessource: event.LibellePlanningRessource,
          CodePlanningRessource: event.CodePlanningRessource,
          Type: event.Type === 'Projet' ? 'Chantier' : event.Type,
          DebutPlanningEvenement: format(new Date(appointment.DebutPlanningEvenement), 'dd/MM HH:mm'),
          FinPlanningEvenement: format(new Date(appointment.FinPlanningEvenement), 'dd/MM HH:mm'),
          AnnotationPlanningEvenement: appointment.AnnotationPlanningEvenement,
          IdEmploye: employeeName,
          EtapeValidation: appointment.EtapeValidation,
          Etiquette: appointment.Etiquette?.LibelleLongPlanningEtiquette,
        };
        if (event.Type === 'Projet') {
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
          .map((src) => Object.entries(src).find(([key]) => key === field)?.[1])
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

    if (event.Type === 'Projet') {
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
  const imageGridColumnCount = Math.max(
    primaryDisplayFields.length,
    hasConfiguredImageField
      ? imageFieldIndex + 1 + secondaryDisplayFields.length - secondaryImageSplitIndex
      : secondaryDisplayFields.length,
    1
  );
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
  const previewGridColumnCount = Math.max(
    previewPrimaryFields.length,
    hasPreviewImageField
      ? previewImageColumn + previewSecondaryFields.length - previewImageSplitIndex
      : previewSecondaryFields.length,
    3,
    1
  );
  const appointmentColor = event?.CouleurFondPlanningRessource || '#1E40AF';
  const appointmentBorderColor = event?.CouleurBordurePlanningRessource || '#1E40AF';
  const appointmentTextColor = event?.CouleurTextePlanningRessource || '#FFFFFF';

  const containerStyle = useMemo<React.CSSProperties>(() => {
    let transitionValue =
      'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), width 0.15s ease-out, box-shadow 0.15s ease-in-out, opacity 0.2s ease-in-out';

    if (isDragging || !hasMountedRef.current) {
      transitionValue = 'none';
    } else if (isResizing) {
      transitionValue =
        'width 0.08s cubic-bezier(0.2, 0, 0, 1), transform 0.08s cubic-bezier(0.2, 0, 0, 1)';
    }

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
    isResizing, isGhost, appointmentColor, appointmentBorderColor, appointmentTextColor,
    appointment.PlanningEvenementPriorite, isInactive, isLocked, canEdit
  ]);

  const hasSpaceForBothHandles = appointmentWidthPx >= 60;
  const isSmallAppointment = appointmentWidthPx < (INTERVAL_WIDTH * 1.5);
  const handleWidth = `${Math.min(appointmentWidthPx * 0.1, 12)}px`;
  const canInteract = source === 'calendar' && !isInactive && !isLocked;

  const renderPreviewImageLayout = (): React.ReactNode => {
    if (!imageFieldCode) return null;
    const previewImageCode = imageFieldCode;
    const rowCodesByIndex = [previewPrimaryFields, previewSecondaryFields];
    const isSpecialField = (fieldCode: string) =>
      displayConfig?.specialFields?.includes(fieldCode) ||
      appointmentFieldOptions.find((option) => option.Code === fieldCode)?.CaractereSpecial === true;
    const isRowBlocked = (
      rowCodes: string[],
      incomingCode: string | undefined,
      rowIndex: number,
      imageSide?: 'before' | 'after'
    ) => {
      if (incomingCode === imageFieldCode && rowIndex !== 0) return true;
      if (
        incomingCode === imageFieldCode &&
        rowIndex === 0 &&
        previewSecondaryFields.length > 2
      ) {
        return true;
      }
      const currentFields = rowCodes.filter((field) => field !== incomingCode);
      const specialCount = currentFields.filter(isSpecialField).length;
      const regularCount = currentFields.length - specialCount;
      if (rowIndex === 1) {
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
          side === 'before' ? previewImageIndex : 3 - previewImageColumn;
        const sideCount = side === 'before' ? splitIndex : currentFields.length - splitIndex;
        if (sideCount >= sideCapacity) return true;
      }
      if (!incomingCode) return regularCount >= 3 && specialCount >= 1;
      return isSpecialField(incomingCode) ? specialCount >= 1 : regularCount >= 3;
    };
    const renderField = (
      fieldCode: string,
      rowCodes: string[],
      rowIndex: number,
      column: 'primaryFields' | 'secondaryFields',
      fieldIndex: number
    ) => {
      const option = appointmentFieldOptions.find((item) => item.Code === fieldCode);
      const fieldLabel = displayConfig?.fieldLabels?.[fieldCode] || option?.Libelle || fieldCode;
      const label = fieldCode === imageFieldCode ? `${fieldLabel} (2 lignes)` : fieldLabel;
      const nextFieldCode = rowCodes[fieldIndex + 1];
      const imageSide =
        rowIndex === 1
          ? fieldIndex < previewImageSplitIndex
            ? 'before'
            : 'after'
          : undefined;
      const blocked = isRowBlocked(rowCodes, draggedFieldCode, rowIndex, imageSide);
      const isTargetBefore =
        dragOverInfo?.column === column &&
        dragOverInfo?.rowIndex === rowIndex &&
        dragOverInfo?.fieldCode === fieldCode &&
        !blocked;

      return (
        <div
          key={fieldCode}
          draggable
          onDragStart={(e) => {
            e.stopPropagation();
            onFieldDragStart?.(e, column, fieldCode);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const isBefore = e.clientX - rect.left < rect.width / 2;
            const targetCode = isBefore ? fieldCode : nextFieldCode;
            const incoming = draggedFieldCode || e.dataTransfer.getData('text/plain');
            onPreviewDragOver?.(
              e,
              column,
              rowIndex,
              targetCode,
              isRowBlocked(rowCodes, incoming, rowIndex, imageSide),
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
            const rect = e.currentTarget.getBoundingClientRect();
            const isBefore = e.clientX - rect.left < rect.width / 2;
            const targetCode = isBefore ? fieldCode : nextFieldCode;
            const incoming = draggedFieldCode || e.dataTransfer.getData('text/plain');
            if (!isRowBlocked(rowCodes, incoming, rowIndex, imageSide)) {
              onPreviewDrop?.(e, column, rowIndex, targetCode, false, imageSide);
            }
          }}
          className={`relative group/field inline-flex min-w-0 max-w-full items-center gap-0.5 rounded px-1 py-0.5 cursor-grab active:cursor-grabbing bg-black/15 hover:bg-black/25 transition-all ${
            highlightedFieldCode === fieldCode ? 'ring-2 ring-white bg-white/25' : ''
          }`}
        >
          {isTargetBefore && (
            <span className="absolute -left-1 inset-y-0 w-1 bg-white rounded-full shadow-md z-30 animate-pulse" />
          )}
          {fieldCode === imageFieldCode && event?.Image?.image ? (
            <img
              src={event.Image.image}
              draggable={false}
              className="h-6 w-6 flex-shrink-0 rounded-full object-cover"
              loading="lazy"
              alt={label}
            />
          ) : (
            <span className="min-w-0 truncate">{label}</span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveField?.(column, fieldCode);
            }}
            className="cursor-pointer ml-0.5 shrink-0 opacity-0 group-hover/field:opacity-100 rounded p-0.5 hover:bg-red-500/80 transition-opacity"
            title="Retirer ce champ"
            aria-label={`Retirer ${label}`}
          >
            <X size={11} />
          </button>
        </div>
      );
    };

    return (
      <div
        className="grid min-w-0 flex-1 items-stretch gap-x-0.5 gap-y-1 overflow-hidden"
        style={{
          gridTemplateColumns: Array.from(
            { length: previewGridColumnCount },
            (_, index) => index + 1 === previewImageColumn ? '24px' : 'minmax(0, 1fr)'
          ).join(' '),
          gridTemplateRows: 'repeat(2, minmax(28px, auto))',
        }}
      >
        {[0, 1].flatMap((rowIndex) => {
          const rowCodes = rowCodesByIndex[rowIndex]!;
          const column = rowIndex === 0 ? 'primaryFields' : 'secondaryFields';
          return Array.from({ length: previewGridColumnCount }, (_, columnIndex) => {
            const gridColumn = columnIndex + 1;
            if (gridColumn === previewImageColumn) return null;

            const fieldIndex =
              rowIndex === 0
                ? gridColumn - 1
                : gridColumn < previewImageColumn
                  ? gridColumn - 1
                  : previewImageSplitIndex + gridColumn - previewImageColumn - 1;
            const fieldCode =
              rowIndex === 1 && gridColumn < previewImageColumn
                ? fieldIndex < previewImageSplitIndex
                  ? rowCodes[fieldIndex]
                  : undefined
                : rowCodes[fieldIndex] === previewImageCode
                  ? undefined
                  : rowCodes[fieldIndex];
            const targetFieldCode =
              rowIndex === 1 && gridColumn < previewImageColumn
                ? rowCodes[Math.min(gridColumn - 1, previewImageSplitIndex)]
                : fieldCode;
            const imageSide =
              rowIndex === 1
                ? gridColumn < previewImageColumn
                  ? 'before'
                  : 'after'
                : undefined;
            const isActiveTarget =
              dragOverInfo?.column === column &&
              dragOverInfo?.rowIndex === rowIndex &&
              dragOverInfo?.fieldCode === targetFieldCode &&
              dragOverInfo?.imageSide === imageSide &&
              !dragOverInfo?.blocked;

            return (
              <div
                key={`${rowIndex}-${gridColumn}`}
                style={{ gridColumn, gridRow: rowIndex + 1 }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const incoming = draggedFieldCode || e.dataTransfer.getData('text/plain');
                  const isBlocked = isRowBlocked(rowCodes, incoming, rowIndex, imageSide);
                  e.dataTransfer.dropEffect = isBlocked ? 'none' : 'move';
                  onPreviewDragOver?.(
                    e,
                    column,
                    rowIndex,
                    targetFieldCode,
                    isBlocked,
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
                  if (!isRowBlocked(rowCodes, incoming, rowIndex, imageSide)) {
                    onPreviewDrop?.(e, column, rowIndex, targetFieldCode, false, imageSide);
                  }
                }}
                className={`relative flex min-w-0 items-center overflow-hidden rounded px-0.5 ${
                  fieldCode ? '' : 'border border-dashed border-white/40'
                } ${isActiveTarget ? 'bg-white/15' : ''} ${
                  dragOverInfo?.blocked &&
                  dragOverInfo.column === column &&
                  dragOverInfo.rowIndex === rowIndex &&
                  dragOverInfo.imageSide === imageSide
                    ? 'bg-red-500/30 ring-1 ring-red-300'
                    : ''
                }`}
              >
                {fieldCode
                  ? renderField(fieldCode, rowCodes, rowIndex, column, fieldIndex)
                  : null}
              </div>
            );
          });
        })}
        <div
          draggable
          onDragStart={(e) => {
            e.stopPropagation();
            onFieldDragStart?.(e, 'primaryFields', previewImageCode);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const isSecondRow = e.clientY >= rect.top + rect.height / 2;
            const rowIndex = isSecondRow ? 1 : 0;
            const column = isSecondRow ? 'secondaryFields' : 'primaryFields';
            const rowCodes = rowCodesByIndex[rowIndex]!;
            const imageSide = isSecondRow
              ? e.clientX - rect.left < rect.width / 2
                ? 'before'
                : 'after'
              : undefined;
            const targetFieldCode = isSecondRow
              ? rowCodes[previewImageSplitIndex]
              : e.clientX - rect.left < rect.width / 2
                ? previewImageCode
                : previewPrimaryFields[previewImageIndex + 1];
            const incoming = draggedFieldCode || e.dataTransfer.getData('text/plain');
            const blocked = isRowBlocked(rowCodes, incoming, rowIndex, imageSide);
            e.dataTransfer.dropEffect = blocked ? 'none' : 'move';
            onPreviewDragOver?.(
              e,
              column,
              rowIndex,
              targetFieldCode,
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
            const rect = e.currentTarget.getBoundingClientRect();
            const isSecondRow = e.clientY >= rect.top + rect.height / 2;
            const rowIndex = isSecondRow ? 1 : 0;
            const column = isSecondRow ? 'secondaryFields' : 'primaryFields';
            const rowCodes = rowCodesByIndex[rowIndex]!;
            const imageSide = isSecondRow
              ? e.clientX - rect.left < rect.width / 2
                ? 'before'
                : 'after'
              : undefined;
            const targetFieldCode = isSecondRow
              ? rowCodes[previewImageSplitIndex]
              : e.clientX - rect.left < rect.width / 2
                ? previewImageCode
                : previewPrimaryFields[previewImageIndex + 1];
            const incoming = draggedFieldCode || e.dataTransfer.getData('text/plain');
            if (!isRowBlocked(rowCodes, incoming, rowIndex, imageSide)) {
              onPreviewDrop?.(e, column, rowIndex, targetFieldCode, false, imageSide);
            }
          }}
          className={`relative group/field flex min-w-0 items-center justify-center overflow-hidden rounded bg-black/15 ${
            highlightedFieldCode === previewImageCode ? 'ring-2 ring-white bg-white/25' : ''
          }`}
          style={{
            gridColumn: previewImageColumn,
            gridRow: '1 / span 2',
          }}
        >
          {event?.Image?.image ? (
            <img
              src={event.Image.image}
              draggable={false}
              className="h-6 w-6 rounded-full object-cover"
              loading="lazy"
              alt="Image (2 lignes)"
            />
          ) : (
            <span className="text-[10px] italic opacity-75">Image</span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveField?.('primaryFields', previewImageCode);
            }}
            className="absolute right-0 top-0 cursor-pointer rounded bg-black/40 p-0.5 opacity-0 group-hover/field:opacity-100 hover:bg-red-500/80"
            title="Retirer l'image"
            aria-label="Retirer l'image"
          >
            <X size={11} />
          </button>
        </div>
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
        z-20 hover:!z-30 ${preview ? 'py-1 px-2' : 'h-11'} group
        ${!isGhost ? 'shadow-md hover:shadow-xl' : 'shadow-none'}
        ${isDragging && source === 'calendar' ? 'opacity-60 duration-0' : 'opacity-100 duration-200'}
        ${source === 'calendar' && isSelected ? 'ring-3 ring-color' : ''}
        ${source === 'calendar' ? 'absolute cursor-grab' : 'block'}
        ${className}
      `}
      title={titleText}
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
            paddingRight: chargeAffairePaddingRight > 0 ? `${chargeAffairePaddingRight}px` : undefined,
          }}
        >
          {event?.Image?.image && !hasConfiguredImageField ? (
            <img src={event.Image.image} draggable={false} className="w-6 h-6 object-cover flex-shrink-0 rounded-full" loading="lazy" alt="" />
          ) : !hasConfiguredImageField ? (
            <div className="w-6 h-6 flex items-center justify-center rounded-full flex-shrink-0" />
          ) : null}

          {preview && displayConfig ? (
            hasPreviewImageField ? (
              renderPreviewImageLayout()
            ) : (
            <div className="flex flex-col min-w-0 flex-1 justify-center gap-1">
              {([0, 1] as const).map((rowIndex) => {
                const column: "primaryFields" | "secondaryFields" =
                  rowIndex === 0 ? "primaryFields" : "secondaryFields";
                const rowCodes =
                  rowIndex === 0
                    ? displayConfig.primaryFieldRows?.[0] || displayConfig.primaryFields || []
                    : displayConfig.secondaryFieldRows?.[0] || displayConfig.secondaryFields || [];

                const checkSpecial = (code: string) =>
                  displayConfig.specialFields?.includes(code) ||
                  appointmentFieldOptions.find((o) => o.Code === code)?.CaractereSpecial === true;

                const isRowBlocked = (incomingCode?: string) => {
                  if (incomingCode === imageFieldCode && rowIndex !== 0) return true;
                  const filtered = rowCodes.filter((f) => f !== incomingCode);
                  const specialCount = filtered.filter(checkSpecial).length;
                  const regularCount = filtered.length - specialCount;
                  if (!incomingCode) return regularCount >= 3 && specialCount >= 1;
                  return checkSpecial(incomingCode) ? specialCount >= 1 : regularCount >= 3;
                };

                const isBlockedTarget =
                  dragOverInfo?.column === column &&
                  dragOverInfo?.rowIndex === rowIndex &&
                  dragOverInfo?.blocked === true;

                const isRowEndTarget =
                  dragOverInfo?.column === column &&
                  dragOverInfo?.rowIndex === rowIndex &&
                  !dragOverInfo?.fieldCode &&
                  !dragOverInfo?.blocked;

                return (
                  <div
                    key={rowIndex}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const incoming = draggedFieldCode || e.dataTransfer.getData("text/plain");
                      const blocked = isRowBlocked(incoming);
                      e.dataTransfer.dropEffect = blocked ? "none" : "move";
                      onPreviewDragOver?.(e, column, rowIndex, undefined, blocked, false, "values");
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onPreviewDragLeave?.();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const incoming = draggedFieldCode || e.dataTransfer.getData("text/plain");
                      if (!isRowBlocked(incoming)) {
                        onPreviewDrop?.(e, column, rowIndex, undefined, false);
                      }
                    }}
                    className={`relative flex flex-wrap items-center gap-1 min-h-[24px] rounded px-1 py-0.5 transition-colors ${
                      rowIndex === 0 ? "font-semibold text-xs" : "text-xs opacity-95"
                    } ${
                      isBlockedTarget
                        ? "bg-red-500/30 ring-1 ring-red-300"
                        : isRowEndTarget
                          ? "bg-white/15"
                          : rowCodes.length === 0
                            ? "border border-dashed border-white/40"
                            : ""
                    }`}
                  >
                    {rowIndex === 0 && isLocked && LOCK_ICON_SVG}

                    {rowCodes.length === 0 ? (
                      <span className="text-[11px] italic opacity-75 pointer-events-none select-none">
                        {rowIndex === 0 ? "Ligne 1 — Déposez un champ ici" : "Ligne 2 — Déposez un champ ici"}
                      </span>
                    ) : (
                      rowCodes.map((fieldCode, idx) => {
                        const option = appointmentFieldOptions.find((o) => o.Code === fieldCode);
                        const fieldLabel =
                          displayConfig.fieldLabels?.[fieldCode] || option?.Libelle || fieldCode;
                        const label =
                          fieldCode === imageFieldCode ? `${fieldLabel} (2 lignes)` : fieldLabel;
                        const nextFieldCode = rowCodes[idx + 1];
                        const blocked = isRowBlocked(draggedFieldCode);
                        const isTargetBefore =
                          dragOverInfo?.column === column &&
                          dragOverInfo?.rowIndex === rowIndex &&
                          dragOverInfo?.fieldCode === fieldCode &&
                          !blocked;

                        return (
                          <div
                            key={fieldCode}
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              onFieldDragStart?.(e, column, fieldCode);
                            }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              const isBefore = e.clientX - rect.left < rect.width / 2;
                              const targetCode = isBefore ? fieldCode : nextFieldCode;
                              const incoming = draggedFieldCode || e.dataTransfer.getData("text/plain");
                              onPreviewDragOver?.(
                                e,
                                column,
                                rowIndex,
                                targetCode,
                                isRowBlocked(incoming),
                                false,
                                "values"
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
                              const rect = e.currentTarget.getBoundingClientRect();
                              const isBefore = e.clientX - rect.left < rect.width / 2;
                              const targetCode = isBefore ? fieldCode : nextFieldCode;
                              const incoming = draggedFieldCode || e.dataTransfer.getData("text/plain");
                              if (!isRowBlocked(incoming)) {
                                onPreviewDrop?.(e, column, rowIndex, targetCode, false);
                              }
                            }}
                            className={`relative group/field inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 cursor-grab active:cursor-grabbing bg-black/15 hover:bg-black/25 transition-all ${
                              highlightedFieldCode === fieldCode
                                ? "ring-2 ring-white bg-white/25"
                                : ""
                            }`}
                          >
                            {isTargetBefore && (
                              <span className="absolute -left-1 inset-y-0 w-1 bg-white rounded-full shadow-md z-30 animate-pulse" />
                            )}

                            {fieldCode === imageFieldCode && event?.Image?.image ? (
                              <img
                                src={event.Image.image}
                                draggable={false}
                                className="h-6 w-6 rounded-full object-cover"
                                loading="lazy"
                                alt={label}
                              />
                            ) : (
                              <span className="truncate max-w-[140px]">{label}</span>
                            )}

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemoveField?.(column, fieldCode);
                              }}
                              className="cursor-pointer ml-0.5 shrink-0 opacity-0 group-hover/field:opacity-100 rounded p-0.5 hover:bg-red-500/80 transition-opacity"
                              title="Retirer ce champ"
                              aria-label={`Retirer ${label}`}
                            >
                              <X size={11} />
                            </button>
                          </div>
                        );
                      })
                    )}

                    {isRowEndTarget && rowCodes.length > 0 && (
                      <span className="h-4 w-1 bg-white rounded-full shadow-md animate-pulse" />
                    )}

                    {isBlockedTarget && (
                      <span
                        className="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200 shadow-sm z-50"
                        role="status"
                      >
                        Ligne pleine : max. 3 champs et 1 séparateur
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            )
          ) : (
            hasConfiguredImageField ? (
              <>
                {isLocked && LOCK_ICON_SVG}
                <div
                  className="grid min-w-0 flex-1 items-center gap-x-0.5 overflow-hidden px-1.5 py-0.5"
                  style={{
                    gridTemplateColumns: Array.from(
                      { length: imageGridColumnCount },
                                (_, index) => index === imageFieldIndex ? '24px' : 'minmax(0, 1fr)'
                    ).join(' '),
                    gridTemplateRows: 'repeat(2, minmax(0, 1fr))',
                  }}
                >
                  {primaryDisplayFields.map(({ field, value }, index) =>
                    field === imageFieldCode || !value ? null : (
                      <span
                        key={`primary-${field}`}
                        className="appointment-text w-full min-w-0 truncate text-xs font-semibold"
                        style={{
                          gridColumn: index + 1,
                          gridRow: hasSecondaryDisplayValues ? 1 : '1 / span 2',
                        }}
                      >
                        {value}
                      </span>
                    )
                  )}
                  <div
                    className="flex items-center justify-center"
                    style={{
                      gridColumn: imageFieldIndex + 1,
                      gridRow: '1 / span 2',
                    }}
                  >
                    {event?.Image?.image ? (
                      <img
                        src={event.Image.image}
                        draggable={false}
                        className="h-6 w-6 rounded-full object-cover"
                        loading="lazy"
                        alt=""
                      />
                    ) : (
                      <div className="h-6 w-6 rounded-full" />
                    )}
                  </div>
                  {secondaryDisplayFields.map(({ field, value }, index) =>
                    !value ? null : (
                      <span
                        key={`secondary-${field}`}
                        className="w-full min-w-0 truncate text-xs opacity-95"
                        style={{
                          gridColumn:
                            index < secondaryImageSplitIndex
                              ? index + 1
                              : imageFieldIndex + 2 + index - secondaryImageSplitIndex,
                          gridRow: 2,
                        }}
                      >
                        {value}
                      </span>
                    )
                  )}
                </div>
              </>
            ) : (
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-center gap-1.5 overflow-hidden">
                  {isLocked && LOCK_ICON_SVG}
                  <span className="appointment-text flex-grow truncate max-w-full text-xs font-semibold">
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