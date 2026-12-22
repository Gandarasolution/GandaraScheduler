import React, { useState, useMemo, useEffect, memo, useCallback, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Appointment, CalendarConfig, Item, HalfDayInterval, User, PoleActivite, Equipe } from '../../types';
import { TimelineFrame } from './index';
import CalendarRows from './CalendarRows';
import EmployeeSidebar from './EmployeeSidebar';

import {
  CELL_WIDTH,
  DAY_INTERVALS,
  HOUR_MS,
  CELL_HEIGHT,
  TIMELINE_HEADERGROUPS_CELL_HEIGHT,
  TIMELINE_HEADERITEMS_CELL_HEIGHT,
} from '../../utils/constants';
import { getRowId } from '../../utils/domIds';
import {
  getDimensionItemKey,
  getHierarchicalDimensionItems,
  groupEmployeesHierarchically,
  HierarchicalGroupItem,
} from '../../utils/filters';
import { isSameDay } from 'date-fns';
import { useSmartScroll } from '../../hooks/interactions/useSmartScroll';
import { useAutoScrollOnDrag } from '../../hooks/interactions/useAutoScrollOnDrag';
import type { PcChantierDefaultColors } from '@/app/service/displaySettings.service';
import {
  useCalendarVirtualization,
  useCalendarColumns,
  useCalendarDragDrop,
  useCalendarDataLoader
} from '../../hooks';

const EMPTY_APPOINTMENTS: Appointment[] = [];

interface DesktopCalendarGridProps {
  employees: User[];
  appointments: Appointment[];
  dayInTimeline: number[];
  initialTeams: Record<number, Equipe>;
  poleActivites: Record<number, PoleActivite>;
  calendarConfig: CalendarConfig | null;
  onCalendarConfigChange: (config: CalendarConfig) => void;
  availableConfigs: CalendarConfig[];
  HALF_DAY_INTERVALS: HalfDayInterval[];
  isFullDay: boolean;
  events: Record<number, Item>;
  defaultChantierColors?: PcChantierDefaultColors | null;
  nonWorkingDates: Record<string, { Id: number; TypeJourCode: string }>;
  isDisplayWeekend: boolean;
  tagPlacement?: 'hover' | 'fixed';
  overlapDisplayMode?: 'button' | 'count';
  mainScrollRef: React.RefObject<HTMLDivElement | null>;
  handleScrollY: (e: React.UIEvent<HTMLDivElement>) => void;
  columnEmployeeRef: React.RefObject<HTMLDivElement | null>;
  tableRef: React.RefObject<HTMLDivElement | null>;
  handleMouseOver: (e: React.MouseEvent<HTMLElement>) => void;
  handleMouseOut: (e: React.MouseEvent<HTMLElement>) => void;
  onAppointmentMoved: (data: { id: number; newStartDate: number; newEndDate: number; newEmployeeId: number; idRessource: number; resizeDirection?: 'left' | 'right' }, saveToHistory?: boolean, newPriority?: number) => void;
  onCellDoubleClick: (date: number, employeeId: number, intervalName: "morning" | "afternoon" | "day") => void;
  onAppointmentDoubleClick: (appointment: Appointment) => void;
  onExternalDragDrop: (item: Item, date: number, intervalName: 'morning' | 'afternoon', employeeId: number, priority: number) => void;
  handleContextMenu: (e: React.MouseEvent, origin: 'cell' | 'appointment', appointment?: Appointment | null, cell?: { employeeId: number; date: number }) => void;
  handleEmployeeContextMenu: (e: React.MouseEvent, employee: User) => void;
  updateHighlightedEmployeeRow: (employeeId: number | null) => void;
  selectedCell: { employeeId: number; date: number } | null;
  initialEmployeeId: number | null;
  selectedAppointmentId: number | undefined;
  onSelectCell: (cell: { employeeId: number; date: number } | null) => void;
  onSelectAppointment: (appointment: Appointment | null) => void;
  hoverColumnLeft: number | null;
  onLoadAppointmentsInRange: (startDate: number, endDate: number, employeeIds?: number[]) => Promise<boolean>;
  mouseUpAfterScroll: () => void;
  onLockedError: (message: string) => void;
  onCalendarPositionChange: (position: { date?: number; idPersonnel?: number }) => void;
}

const getAllDimensionItemKeys = (items: HierarchicalGroupItem[]): (string | number)[] => {
  return items.flatMap(item => [
    getDimensionItemKey(item.id),
    ...(item.children?.length ? getAllDimensionItemKeys(item.children) : []),
  ]);
};

const DesktopCalendarGrid: React.FC<DesktopCalendarGridProps> = ({
  employees, dayInTimeline, HALF_DAY_INTERVALS, isFullDay, nonWorkingDates, events, appointments,
  onAppointmentMoved, onAppointmentDoubleClick, onExternalDragDrop, handleContextMenu, handleEmployeeContextMenu,
  selectedCell, initialEmployeeId, selectedAppointmentId, onSelectCell, onSelectAppointment, calendarConfig,
  onCalendarConfigChange, availableConfigs, mainScrollRef, handleScrollY, columnEmployeeRef, tableRef, initialTeams,
  poleActivites, onLoadAppointmentsInRange, updateHighlightedEmployeeRow, handleMouseOver, handleMouseOut,
  hoverColumnLeft, isDisplayWeekend, tagPlacement = 'hover', overlapDisplayMode = 'button', onLockedError,
  mouseUpAfterScroll, defaultChantierColors
}) => {
  const [expandedOverlapRows, setExpandedOverlapRows] = useState<Record<number, boolean>>({});
  const [expandedOverlapCounts, setExpandedOverlapCounts] = useState<Record<number, number>>({});
  const [hiddenOverlapCounts, setHiddenOverlapCounts] = useState<Record<number, number>>({});
  const [scrollLeftQuantized, setScrollLeftQuantized] = useState(0);
  const userCollapsedEmployeesRef = useRef<Set<number>>(new Set());

  const employeeHeights = useMemo(() => {
    return employees.map(employee => {
      const maxExpandedOverlap = expandedOverlapCounts[employee.IdPersonnel] ?? 0;
      const calculatedHeight = maxExpandedOverlap > 1
        ? (maxExpandedOverlap * (CELL_HEIGHT + 6)) + 6
        : CELL_HEIGHT + 6;

      return { employeeId: employee.IdPersonnel, height: calculatedHeight, dayKey: undefined };
    });
  }, [employees, expandedOverlapCounts]);

  const [collapseTriggers, setCollapseTriggers] = useState<Record<number, number>>({});
  const [expandTriggers, setExpandTriggers] = useState<Record<number, number>>({});
  const initialEmployeeScrolledRef = useRef<number | null>(null);
  const [todayTs, setTodayTs] = useState<number | null>(null);

  const { isGrabbing, isScrolling } = useSmartScroll(mainScrollRef as React.RefObject<HTMLElement>, mouseUpAfterScroll);

  useAutoScrollOnDrag({
    scrollContainerRef: mainScrollRef as React.RefObject<HTMLElement>,
    enabled: isGrabbing,
    edgeThreshold: 160,
    scrollSpeed: 10,
  });

  const handleTimelineScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    handleScrollY(e);
    const step = CELL_WIDTH * 3;
    const quantized = Math.floor(e.currentTarget.scrollLeft / step) * step;
    setScrollLeftQuantized((prev) => (prev !== quantized ? quantized : prev));
  }, [handleScrollY]);

  useEffect(() => {
    if (mainScrollRef.current) {
      const step = CELL_WIDTH * 3;
      setScrollLeftQuantized(Math.floor(mainScrollRef.current.scrollLeft / step) * step);
    }
  }, [dayInTimeline, mainScrollRef]);

  const { visibleWindowStart, visibleWindowEnd } = useMemo(() => {
    if (!dayInTimeline.length) return { visibleWindowStart: 0, visibleWindowEnd: 0 };
    const clientWidth = mainScrollRef.current?.clientWidth ?? 1920;
    const startPx = Math.max(0, scrollLeftQuantized - CELL_WIDTH * 3);
    const endPx = scrollLeftQuantized + clientWidth + CELL_WIDTH * 6;
    const startIndex = Math.max(0, Math.min(Math.floor(startPx / CELL_WIDTH), dayInTimeline.length - 1));
    const endIndex = Math.max(0, Math.min(Math.ceil(endPx / CELL_WIDTH), dayInTimeline.length - 1));

    return {
      visibleWindowStart: dayInTimeline[startIndex] ?? 0,
      visibleWindowEnd: (dayInTimeline[endIndex] ?? 0) + 86_400_000
    };
  }, [dayInTimeline, scrollLeftQuantized, mainScrollRef]);

  const appointmentsInHorizontalWindow = useMemo(() => {
    return appointments.filter(app => app.FinPlanningEvenement > visibleWindowStart && app.DebutPlanningEvenement < visibleWindowEnd);
  }, [appointments, visibleWindowStart, visibleWindowEnd]);

  const visibleEmployeeIdsInWindow = useMemo(() => {
    const ids = new Set<number>();
    for (let i = 0; i < appointmentsInHorizontalWindow.length; i++) {
      ids.add(appointmentsInHorizontalWindow[i]!.IdEmploye);
    }
    return ids;
  }, [appointmentsInHorizontalWindow]);

  const overlappingEmployeeIds = useMemo(() => {
    const ids = new Set<number>();
    const appointmentsByEmp = new Map<number, Appointment[]>();

    for (let i = 0; i < appointmentsInHorizontalWindow.length; i++) {
      const appointment = appointmentsInHorizontalWindow[i]!;
      const employeeId = Number(appointment.IdEmploye);
      let list = appointmentsByEmp.get(employeeId);
      if (!list) {
        list = [];
        appointmentsByEmp.set(employeeId, list);
      }
      list.push(appointment);
    }

    appointmentsByEmp.forEach((employeeAppointments, employeeId) => {
      if (employeeAppointments.length < 2) return;
      const sortedAppointments = [...employeeAppointments].sort(
        (a, b) => a.DebutPlanningEvenement - b.DebutPlanningEvenement
      );
      let latestEnd = sortedAppointments[0]!.FinPlanningEvenement;

      for (let i = 1; i < sortedAppointments.length; i++) {
        const app = sortedAppointments[i]!;
        if (app.DebutPlanningEvenement < latestEnd) {
          ids.add(employeeId);
          break;
        }
        if (app.FinPlanningEvenement > latestEnd) {
          latestEnd = app.FinPlanningEvenement;
        }
      }
    });

    return ids;
  }, [appointmentsInHorizontalWindow]);

  const filteredEmployees = useMemo(() => {
    if (!calendarConfig) return employees;
    return employees.filter(emp => emp.Actif !== false || visibleEmployeeIdsInWindow.has(emp.IdPersonnel));
  }, [employees, visibleEmployeeIdsInWindow, calendarConfig]);

  const dimensionItems = useMemo(() => {
    return getHierarchicalDimensionItems(calendarConfig?.Group, filteredEmployees, initialTeams, poleActivites);
  }, [calendarConfig?.Group, filteredEmployees, initialTeams, poleActivites]);

  const [openItems, setOpenItems] = useState<(string | number)[]>();
  const knownDimensionKeysRef = useRef<Set<string | number>>(new Set());

  useEffect(() => {
    setExpandedOverlapRows((previous) => {
      let hasChanged = false;
      const next: Record<number, boolean> = {};

      overlappingEmployeeIds.forEach((employeeId) => {
        const isManuallyCollapsed = userCollapsedEmployeesRef.current.has(employeeId);
        const val = isManuallyCollapsed ? false : (previous[employeeId] ?? false);
        next[employeeId] = val;
        if (previous[employeeId] !== val) hasChanged = true;
      });

      if (!hasChanged && Object.keys(previous).length === overlappingEmployeeIds.size) {
        return previous;
      }
      return next;
    });
  }, [overlappingEmployeeIds]);

  useEffect(() => {
    const dimensionKeys = getAllDimensionItemKeys(dimensionItems);

    setOpenItems((previous) => {
      if (!previous) {
        knownDimensionKeysRef.current = new Set(dimensionKeys);
        return dimensionKeys;
      }

      const currentKeys = new Set(previous);
      let added = false;
      dimensionKeys.forEach((key) => {
        if (!knownDimensionKeysRef.current.has(key)) {
          currentKeys.add(key);
          added = true;
        }
      });

      knownDimensionKeysRef.current = new Set([
        ...knownDimensionKeysRef.current,
        ...dimensionKeys,
      ]);

      return added ? [...currentKeys] : previous;
    });
  }, [dimensionItems]);

  const employeesByDimension = useMemo(() => {
    return groupEmployeesHierarchically(filteredEmployees, calendarConfig?.Group, initialTeams, poleActivites);
  }, [filteredEmployees, calendarConfig?.Group, initialTeams, poleActivites]);

  const flatRows = useCalendarVirtualization({
    dimensionItems, openItems: openItems || [], employeeHeights, expandedOverlapRows
  });

  const rowVirtualizer = useVirtualizer({
    count: flatRows.length,
    getScrollElement: () => mainScrollRef.current,
    estimateSize: (index) => flatRows[index]?.height ?? CELL_HEIGHT,
    overscan: 25,
  });

  useEffect(() => {
    rowVirtualizer.measure();
  }, [expandedOverlapRows, employeeHeights, rowVirtualizer]);

  const virtualItems = rowVirtualizer.getVirtualItems();

  const visibleRows = useMemo(() => {
    return virtualItems.map((virtualRow) => {
      const row = flatRows[virtualRow.index];
      return {
        ...row,
        index: virtualRow.index,
        start: virtualRow.start,
        end: virtualRow.start + virtualRow.size,
        domId: row.type === 'employee' ? getRowId('employee', row.id as number) : getRowId('group', row.id as string)
      };
    });
  }, [virtualItems, flatRows]);

  const totalContentHeight = rowVirtualizer.getTotalSize();

  const todayIndex = useMemo(() => {
    if (!todayTs) return -1;
    return dayInTimeline.findIndex(day => isSameDay(day, todayTs));
  }, [dayInTimeline, todayTs]);

  const visibleEmployeeIds = useMemo(() => (
    visibleRows.filter((row) => row.type === 'employee').map((row) => Number(row.id))
  ), [visibleRows]);

  const { specialColumns } = useCalendarColumns({ dayInTimeline, nonWorkingDates });

  const dropRef = useCalendarDragDrop({
    tableRef, rowBoundaries: visibleRows,
    dayInTimeline, HALF_DAY_INTERVALS, isFullDay, nonWorkingDates,
    appointments: appointmentsInHorizontalWindow, onAppointmentMoved, onExternalDragDrop,
  });

  useCalendarDataLoader({
    visibleWindowStart, visibleWindowEnd, isGrabbing, isScrolling, visibleEmployeeIds,
    onLoadAppointmentsInRange
  });

  const setTableRef = useCallback((node: HTMLDivElement | null) => {
    if (tableRef.current !== node) tableRef.current = node;
    dropRef(node);
  }, [dropRef, tableRef]);

  const handleGridContextMenu = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!tableRef.current || !visibleRows.length || !dayInTimeline.length) return;
    const tableRect = tableRef.current.getBoundingClientRect();
    const relativeX = e.clientX - tableRect.left;
    const relativeY = (e.clientY - tableRect.top) + (mainScrollRef.current?.scrollTop || 0);

    const dayIndex = Math.floor(relativeX / CELL_WIDTH);
    const targetRow = visibleRows.find((row) => relativeY >= row.start && relativeY < row.end);
    if (!targetRow || targetRow.type !== 'employee') return;

    const intervals = isFullDay ? DAY_INTERVALS : HALF_DAY_INTERVALS;
    const offsetInDay = relativeX - dayIndex * CELL_WIDTH;
    const intervalIndex = Math.min(intervals.length - 1, Math.max(0, Math.floor(offsetInDay / (CELL_WIDTH / Math.max(1, intervals.length)))));
    const targetDate = (dayInTimeline[dayIndex] ?? 0) + (intervals[intervalIndex]?.startHour ?? 0) * HOUR_MS;

    handleContextMenu(e, 'cell', null, { employeeId: Number(targetRow.id), date: targetDate });
  }, [HALF_DAY_INTERVALS, dayInTimeline, handleContextMenu, isFullDay, visibleRows, mainScrollRef, tableRef]);

  const appointmentsByEmployee = useMemo(() => {
    const map: Record<number, Appointment[]> = {};
    for (let i = 0; i < visibleRows.length; i++) {
      const row = visibleRows[i]!;
      if (row.type === 'employee') map[Number(row.id)] = [];
    }
    for (let i = 0; i < appointmentsInHorizontalWindow.length; i++) {
      const app = appointmentsInHorizontalWindow[i]!;
      const bucket = map[Number(app.IdEmploye)];
      if (bucket) bucket.push(app);
    }
    return map;
  }, [appointmentsInHorizontalWindow, visibleRows]);

  const toggleItem = useCallback((itemId: string | number) => {
    const itemKey = getDimensionItemKey(itemId);
    setOpenItems(open => open?.includes(itemKey) ? open.filter(id => id !== itemKey) : [...(open || []), itemKey]);
  }, []);

  const handleCollapseRow = useCallback((employeeId: number) => {
    userCollapsedEmployeesRef.current.add(employeeId);
    setExpandedOverlapRows(prev => ({ ...prev, [employeeId]: false }));
    setExpandedOverlapCounts(prev => ({ ...prev, [employeeId]: 0 }));
    setCollapseTriggers(prev => ({ ...prev, [employeeId]: (prev[employeeId] || 0) + 1 }));
  }, []);

  const handleExpandRow = useCallback((employeeId: number) => {
    userCollapsedEmployeesRef.current.delete(employeeId);
    setExpandedOverlapRows(prev => ({ ...prev, [employeeId]: true }));
    setExpandTriggers(prev => ({ ...prev, [employeeId]: (prev[employeeId] || 0) + 1 }));
  }, []);

  const handleOverlapExpansionChange = useCallback((employeeId: number, expandedOverlapCount: number) => {
    setExpandedOverlapCounts((previous) => {
      if (previous[employeeId] === expandedOverlapCount) return previous;
      return { ...previous, [employeeId]: expandedOverlapCount };
    });

    setExpandedOverlapRows((previous) => {
      const expanded = expandedOverlapCount > 0;
      if (previous[employeeId] === expanded) return previous;
      return { ...previous, [employeeId]: expanded };
    });
  }, []);

  const handleHiddenOverlapCountChange = useCallback((employeeId: number, hiddenOverlapCount: number) => {
    setHiddenOverlapCounts((previous) => {
      if (previous[employeeId] === hiddenOverlapCount) return previous;
      return { ...previous, [employeeId]: hiddenOverlapCount };
    });
  }, []);

  useEffect(() => { setTodayTs(Date.now()); }, []);

  useEffect(() => {
    if (!initialEmployeeId || !flatRows.length || !mainScrollRef.current) return;
    if (initialEmployeeScrolledRef.current === initialEmployeeId) return;

    const targetIndex = flatRows.findIndex(row => row.type === 'employee' && Number(row.id) === initialEmployeeId);
    if (targetIndex !== -1) {
      rowVirtualizer.scrollToIndex(targetIndex, { align: 'start' });
      initialEmployeeScrolledRef.current = initialEmployeeId;
    }
  }, [initialEmployeeId, flatRows, rowVirtualizer, mainScrollRef]);

  useEffect(() => { if (initialEmployeeId === null) initialEmployeeScrolledRef.current = null; }, [initialEmployeeId]);

  const gridStyle = useMemo<React.CSSProperties>(() => ({
    width: `${dayInTimeline.length * CELL_WIDTH}px`,
    position: 'relative',
    height: totalContentHeight,
  }), [dayInTimeline.length, totalContentHeight]);

  return (
    <div className="relative flex h-full flex-row calendar-grid" data-testid="calendar-grid">
      <EmployeeSidebar
        dimensionItems={dimensionItems}
        employeesByDimension={employeesByDimension}
        flatRows={flatRows}
        overlappingEmployeeIds={overlappingEmployeeIds}
        openItems={openItems || []}
        expandedOverlapRows={expandedOverlapRows}
        hiddenOverlapCounts={hiddenOverlapCounts}
        overlapDisplayMode={overlapDisplayMode}
        onToggleItem={toggleItem}
        onCollapseRow={handleCollapseRow}
        onExpandRow={handleExpandRow}
        onEmployeeContextMenu={handleEmployeeContextMenu}
        calendarConfig={calendarConfig}
        availableConfigs={availableConfigs}
        onCalendarConfigChange={onCalendarConfigChange}
        updateHighlightedEmployeeRow={updateHighlightedEmployeeRow}
        handleScrollY={handleScrollY}
        columnEmployeeRef={columnEmployeeRef}
      />

      <TimelineFrame
        dayInTimeline={dayInTimeline}
        mainScrollRef={mainScrollRef}
        onScroll={handleTimelineScroll}
        todayLineColor="#ffcdde"
        nonworkingDates={nonWorkingDates}
      >
        {isGrabbing && (
          <div
            className="absolute left-0 bg-black opacity-30 pointer-events-none z-20"
            style={{
              width: `${dayInTimeline.length * CELL_WIDTH}px`,
              height: totalContentHeight,
              top: TIMELINE_HEADERGROUPS_CELL_HEIGHT + TIMELINE_HEADERITEMS_CELL_HEIGHT
            }}
          />
        )}

        <div
          className="calendar-table bg-secondary relative"
          style={gridStyle}
          onMouseMove={handleMouseOver}
          onMouseOut={handleMouseOut}
          onContextMenu={handleGridContextMenu}
          ref={setTableRef}
        >
          {specialColumns.map((col) => (
            <div
              key={`overlay-${col.key}`}
              className={`pointer-events-none absolute top-0 bottom-0 ${col.className}`}
              style={{
                left: col.left,
                width: CELL_WIDTH,
                backgroundColor: col.CouleurFond,
                color: col.CouleurTexte,
                zIndex: 5,
                opacity: 0.95,
                borderRight: '1px solid var(--border-100)'
              }}
            />
          ))}

          {hoverColumnLeft !== null && (
            <div
              className="pointer-events-none absolute top-0 bottom-0 bg-cell-hover"
              style={{ left: hoverColumnLeft, width: CELL_WIDTH, zIndex: 5 }}
            />
          )}

          <CalendarRows
            visibleRows={visibleRows}
            dayInTimeline={dayInTimeline}
            todayIndex={todayIndex}
            isFullDay={isFullDay}
            isGrabbing={isGrabbing}
            appointmentsByEmployee={appointmentsByEmployee}
            EMPTY_APPOINTMENTS={EMPTY_APPOINTMENTS}
            events={events}
            defaultChantierColors={defaultChantierColors}
            visibleWindowStart={visibleWindowStart}
            visibleWindowEnd={visibleWindowEnd}
            isDisplayWeekend={isDisplayWeekend}
            onAppointmentMoved={onAppointmentMoved}
            onAppointmentDoubleClick={onAppointmentDoubleClick}
            handleContextMenu={handleContextMenu}
            selectedCell={selectedCell}
            selectedAppointmentId={selectedAppointmentId}
            onSelectCell={onSelectCell}
            onSelectAppointment={onSelectAppointment}
            onOverlapExpansionChange={handleOverlapExpansionChange}
            onHiddenOverlapCountChange={handleHiddenOverlapCountChange}
            tagPlacement={tagPlacement}
            collapseTriggers={collapseTriggers}
            expandTriggers={expandTriggers}
            mainScrollRef={mainScrollRef as React.RefObject<HTMLDivElement>}
            onLockedError={onLockedError}
          />
        </div>
      </TimelineFrame>
    </div>
  );
};

export default memo(DesktopCalendarGrid);