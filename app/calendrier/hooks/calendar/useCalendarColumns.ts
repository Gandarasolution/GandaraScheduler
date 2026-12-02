import { useMemo } from 'react';
import { format, isWeekend } from 'date-fns';
import { isHoliday } from '../../utils/dates';
import { CELL_WIDTH } from '../../utils/constants';
import { useDayTypesContext } from '../data/dayTypesContext';

export interface ColumnOverlay {
  left: number;
  key: number;
  className?: string;
  CouleurFond?: string;
  CouleurTexte?: string;
}

interface UseCalendarColumnsParams {
  dayInTimeline: number[];
  nonWorkingDates: Record<string, { Id: number; TypeJourCode: string }>;
}

export const useCalendarColumns = ({
  dayInTimeline,
  nonWorkingDates,
}: UseCalendarColumnsParams): { specialColumns: ColumnOverlay[] } => {
  const { DayTypes } = useDayTypesContext();

  const dayTypesMap = useMemo(() => {
    const map = new Map<string, NonNullable<typeof DayTypes>[number]>();
    DayTypes?.forEach((dt) => map.set(String(dt.Id), dt));
    return map;
  }, [DayTypes]);

  const specialColumns = useMemo(() => {
    const columns: ColumnOverlay[] = [];

    for (let index = 0; index < dayInTimeline.length; index++) {
      const day = dayInTimeline[index]!;
      const formattedDate = format(day, 'yyyy-MM-dd');
      const nonWorkingData = nonWorkingDates[formattedDate];
      

      // 1. Déterminer uniquement le code selon la priorité
      const dayTypeCode = nonWorkingData?.TypeJourCode
        ? String(nonWorkingData.TypeJourCode)
        : isHoliday(day)
          ? 'ferie'
          : isWeekend(day)
            ? 'weekEnd'
            : undefined;

      if (!dayTypeCode) continue;

      const dayTypeInfo = dayTypesMap.get(dayTypeCode);
      const className =
        dayTypeCode === 'weekEnd'
          ? 'WEEKEND'
          : nonWorkingData
            ? 'NON-WORKING'
            : undefined;

      columns.push({
        left: index * CELL_WIDTH,
        key: day,
        className,
        CouleurFond: dayTypeInfo?.CouleurFond,
        CouleurTexte: dayTypeInfo?.CouleurTexte,
      });
    }

    return columns;
  }, [dayInTimeline, nonWorkingDates, dayTypesMap]);

  return { specialColumns };
};