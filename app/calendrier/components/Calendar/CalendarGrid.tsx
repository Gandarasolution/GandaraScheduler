"use client";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isSameDay } from 'date-fns';
import { Appointment, AppointmentDisplayConfig, AppointmentDisplayConfigByType, HalfDayInterval, Equipe, CalendarConfig, Item, User, PoleActivite } from '../../types';
import { useCalendarInteractions } from '@/app/calendrier/hooks';
import { DesktopCalendarGrid, MobileCalendar } from '@/app/calendrier/components';
import type { MobileCalendarState } from './MobileCalendar';
import { CELL_WIDTH } from '../../utils/constants';
import type { PcChantierDefaultColors } from '@/app/service/displaySettings.service';

interface CalendarGridProps {
  employees: User[];
  appointments: Appointment[];
  events: Record<number, Item>;
  defaultChantierColors?: PcChantierDefaultColors | null;
  initialTeams: Record<number, Equipe>;
  poleActivites: Record<number, PoleActivite>;
  user: User;
  dayInTimeline: number[];
  selectedDate: number;
  initialEmployeeId: number | null;
  HALF_DAY_INTERVALS: HalfDayInterval[];
  isFullDay: boolean;
  nonWorkingDates: Record<string, { Id: number; TypeJourCode: string }>;
  isMobile: boolean;
  isDisplayWeekend: boolean;
  tagPlacement?: 'hover' | 'fixed';
  overlapDisplayMode?: 'button' | 'count';
  mobileAppointmentDisplay: AppointmentDisplayConfig;
  mobileAppointmentDisplays: AppointmentDisplayConfigByType;
  mainScrollRef: React.RefObject<HTMLDivElement | null>;
  calendarConfig: CalendarConfig | null;
  onCalendarConfigChange: (config: CalendarConfig) => void;
  availableConfigs: CalendarConfig[];
  onAppointmentMoved: (data: { id: number; newStartDate: number; newEndDate: number; newEmployeeId: number; idRessource: number; resizeDirection?: 'left' | 'right' }, saveToHistory?: boolean, newPriority?: number) => void;
  onCellDoubleClick: (date: number, employeeId: number, intervalName: "morning" | "afternoon" | "day") => void;
  onAppointmentDoubleClick: (appointment: Appointment) => void;
  onExternalDragDrop: (item: Item, date: number, intervalName: 'morning' | 'afternoon', employeeId: number, priority: number) => void;
  handleContextMenu: (e: React.MouseEvent, origin: 'cell' | 'appointment', appointment?: Appointment | null, cell?: { employeeId: number; date: number }) => void;
  handleEmployeeContextMenu: (e: React.MouseEvent, employee: User) => void;
  selectedCell: { employeeId: number; date: number } | null;
  selectedAppointmentId: number | undefined;
  onSelectCell: (cell: { employeeId: number; date: number } | null) => void;
  onSelectAppointment: (appointment: Appointment | null) => void;
  onLoadAppointmentsInRange: (startDate: number, endDate: number, employeeIds?: number[]) => Promise<boolean>;
  mouseUpAfterScroll: () => void;
  onAddAppointment?: (appointment: Appointment, item: Item, includeAllNonWorkingDays: boolean, type: 'create' | 'update') => Promise<{ success: boolean }>;
  onLockedError: (message: string) => void;
  onCalendarPositionChange: (position: { date?: number; idPersonnel?: number }) => void;
  mobileState: MobileCalendarState;
}

const CalendarGrid: React.FC<CalendarGridProps> = ({
  employees,
  appointments,
  initialTeams,
  poleActivites,
  dayInTimeline,
  HALF_DAY_INTERVALS,
  isFullDay,
  events,
  defaultChantierColors,
  user,
  nonWorkingDates,
  isMobile,
  selectedDate,
  initialEmployeeId,
  isDisplayWeekend,
  tagPlacement = 'hover',
  overlapDisplayMode = 'button',
  mobileAppointmentDisplay,
  mobileAppointmentDisplays,
  mainScrollRef,
  calendarConfig,
  onCalendarConfigChange,
  availableConfigs,
  onAppointmentMoved,
  onCellDoubleClick,
  onAppointmentDoubleClick,
  onExternalDragDrop,
  handleContextMenu,
  handleEmployeeContextMenu,
  selectedCell,
  selectedAppointmentId,
  onSelectCell,
  onSelectAppointment,
  onLoadAppointmentsInRange,
  mouseUpAfterScroll,
  onLockedError,
  onCalendarPositionChange,
  mobileState
}) => {
  const columnEmployeeRef = useRef<HTMLDivElement>(null);
  const [hoverColumnLeft, setHoverColumnLeft] = useState<number | null>(null);
  const hasAutoScrolled = useRef(false);
  const [isMobileLandscape, setIsMobileLandscape] = useState(false);

  const handleHoverMove = useCallback(({ colLeft }: { colLeft: number }) => {
    setHoverColumnLeft((prev) => {
      const next = colLeft >= 0 ? colLeft : null;
      return prev === next ? prev : next;
    });
  }, []);

  const {
    tableRef,
    handleMouseMove,
    handleMouseOut,
    handleScrollY,
    updateHighlightedEmployeeRow
  } = useCalendarInteractions({
    dayInTimeline,
    mainScrollRef,
    columnEmployeeRef,
    onHoverMove: handleHoverMove
  });

  // Scroll horizontal initial vers selectedDate (desktop uniquement)
  useEffect(() => {
    if (isMobile || hasAutoScrolled.current) return;
    const scroller = mainScrollRef.current;
    if (!scroller) return;

    const selectedDateIdx = dayInTimeline.findIndex((d) => isSameDay(d, selectedDate));
    if (selectedDateIdx < 0) return;

    scroller.scrollLeft = Math.max(0, selectedDateIdx * CELL_WIDTH);
    hasAutoScrolled.current = true;
  }, [dayInTimeline, isMobile, mainScrollRef, selectedDate]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(orientation: landscape) and (max-height: 500px)');
    const updateOrientation = () => setIsMobileLandscape(mediaQuery.matches);

    updateOrientation();
    mediaQuery.addEventListener('change', updateOrientation);
    return () => mediaQuery.removeEventListener('change', updateOrientation);
  }, []);

  const mobileItems = useMemo(
    () => (isMobile || isMobileLandscape ? Object.values(events) : []),
    [isMobile, isMobileLandscape, events]
  );

  if (isMobile || isMobileLandscape) {
    return (
      <>
        <MobileCalendar
          employees={employees}
          teams={initialTeams}
          appointments={appointments}
          user={user}
          items={mobileItems}
          nonWorkingDates={nonWorkingDates}
          mobileAppointmentDisplay={mobileAppointmentDisplay}
          mobileAppointmentDisplays={mobileAppointmentDisplays}
          mobileState={mobileState}
        />

        {isMobileLandscape && (
          <div
            className="fixed inset-0 z-[9999] flex flex-col items-center justify-center p-6 text-center select-none"
            style={{ backgroundColor: 'var(--bg-primary-500)', color: 'var(--text-primary)' }}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="mb-4 animate-bounce"
              style={{ color: 'var(--color-primary-500)' }}
            >
              <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
              <path d="M12 18h.01" />
            </svg>
            <h2 className="text-lg font-bold mb-2">Mode portrait uniquement</h2>
            <p className="text-sm max-w-xs" style={{ color: 'var(--text-secondary)' }}>
              Veuillez pivoter votre téléphone à la verticale pour utiliser le calendrier.
            </p>
          </div>
        )}
      </>
    );
  }

  return (
    <DesktopCalendarGrid
      employees={employees}
      appointments={appointments}
      dayInTimeline={dayInTimeline}
      initialTeams={initialTeams}
      poleActivites={poleActivites}
      calendarConfig={calendarConfig}
      onCalendarConfigChange={onCalendarConfigChange}
      availableConfigs={availableConfigs}
      HALF_DAY_INTERVALS={HALF_DAY_INTERVALS}
      isFullDay={isFullDay}
      events={events}
      defaultChantierColors={defaultChantierColors}
      nonWorkingDates={nonWorkingDates}
      isDisplayWeekend={isDisplayWeekend}
      tagPlacement={tagPlacement}
      overlapDisplayMode={overlapDisplayMode}
      mainScrollRef={mainScrollRef}
      handleScrollY={handleScrollY}
      columnEmployeeRef={columnEmployeeRef}
      tableRef={tableRef}
      handleMouseOver={handleMouseMove}
      handleMouseOut={handleMouseOut}
      onAppointmentMoved={onAppointmentMoved}
      onCellDoubleClick={onCellDoubleClick}
      onAppointmentDoubleClick={onAppointmentDoubleClick}
      onExternalDragDrop={onExternalDragDrop}
      handleContextMenu={handleContextMenu}
      handleEmployeeContextMenu={handleEmployeeContextMenu}
      updateHighlightedEmployeeRow={updateHighlightedEmployeeRow}
      selectedCell={selectedCell}
      selectedAppointmentId={selectedAppointmentId}
      onSelectCell={onSelectCell}
      onSelectAppointment={onSelectAppointment}
      hoverColumnLeft={hoverColumnLeft}
      onLoadAppointmentsInRange={onLoadAppointmentsInRange}
      initialEmployeeId={initialEmployeeId}
      onCalendarPositionChange={onCalendarPositionChange}
      mouseUpAfterScroll={mouseUpAfterScroll}
      onLockedError={onLockedError}
    />
  );
};

export default memo(CalendarGrid);