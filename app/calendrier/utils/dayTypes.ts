import { DayType } from '../types';

export const getPrioritizedDayTypeCode = (
  candidateCodes: readonly (string | undefined)[],
  dayTypesMap: ReadonlyMap<string, DayType>
): string | undefined => {
  let prioritizedCode: string | undefined;
  let prioritizedValue = Number.POSITIVE_INFINITY;

  for (const code of candidateCodes) {
    if (!code) continue;

    const priority = Number(dayTypesMap.get(code)?.priorite);
    const priorityValue = Number.isFinite(priority) ? priority : Number.POSITIVE_INFINITY;

    if (prioritizedCode === undefined || priorityValue < prioritizedValue) {
      prioritizedCode = code;
      prioritizedValue = priorityValue;
    }
  }

  return prioritizedCode;
};
