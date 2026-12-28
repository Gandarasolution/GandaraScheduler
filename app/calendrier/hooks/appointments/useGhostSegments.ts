import { useMemo } from 'react';
import { CELL_WIDTH, DAY_MS } from '../../utils/constants';
import { countWeekends } from '../../utils/dates';
import { isEventHalfDay } from '.';

export interface GhostSegment {
  widthGhost: number;
  widthNoGhost: number;
  leftOffset: number;
}

interface UseGhostSegmentsParams {
  isGhost: boolean;
  ghostInterval?: { start: number; end: number } | { start: number; end: number }[];
  dragStart: number;
  dragEnd: number;
  isDisplayWeekend: boolean;
  timelineStart: number;
  timelineEnd: number;
}

const EMPTY_SEGMENTS: GhostSegment[] = [];

const calculateSegmentWidth = (
  start: number,
  end: number,
  isDisplayWeekend: boolean,
  timelineStart: number,
  timelineEnd: number
): number => {
  const isEventFullDay = !isEventHalfDay(start, end);

  const effectiveStart = timelineStart !== undefined ? Math.max(start, timelineStart) : start;
  const effectiveEnd = timelineEnd !== undefined ? Math.min(end, timelineEnd) : end;

  if (effectiveEnd <= effectiveStart) {
    return 0;
  }

  const intervalMs = isEventFullDay ? DAY_MS : DAY_MS / 2;
  const intervalWidth = isEventFullDay ? CELL_WIDTH : CELL_WIDTH / 2;
  const intervals = Math.round((effectiveEnd - effectiveStart) / intervalMs);
  const weekends = isDisplayWeekend ? 0 : countWeekends(effectiveStart, effectiveEnd);
  const visualDays = Math.max(0, intervals - weekends * (isEventFullDay ? 1 : 2));

  return visualDays * intervalWidth;
};


export const useGhostSegments = ({
  isGhost,
  ghostInterval,
  dragStart,
  dragEnd,
  isDisplayWeekend,
  timelineStart,
  timelineEnd
}: UseGhostSegmentsParams): GhostSegment[] => {
  return useMemo((): GhostSegment[] => {
    if (!isGhost || !ghostInterval) {
      return EMPTY_SEGMENTS;
    }

    const intervals = Array.isArray(ghostInterval) ? ghostInterval : [ghostInterval];
    const sortedIntervals = intervals
      .filter((gi) => gi && gi.end > dragStart && gi.start < dragEnd)
      .sort((a, b) => a.start - b.start);

    if (sortedIntervals.length === 0) {
      return EMPTY_SEGMENTS;
    }

    const ghostWidths: GhostSegment[] = [];
    let currentPos = dragStart;
    let runningLeftOffset = 0;

    for (let i = 0; i < sortedIntervals.length; i++) {
      const gi = sortedIntervals[i]!;
      const overlapStart = Math.max(gi.start, dragStart);
      const overlapEnd = Math.min(gi.end, dragEnd);

      if (overlapStart > currentPos) {
        const visibleSegment = calculateSegmentWidth(currentPos, overlapStart, isDisplayWeekend, timelineStart, timelineEnd);
        if (visibleSegment > 0) {
          ghostWidths.push({ widthGhost: 0, widthNoGhost: visibleSegment, leftOffset: runningLeftOffset });
          runningLeftOffset += visibleSegment;
        }
      }

      const ghostSegment = calculateSegmentWidth(overlapStart, overlapEnd, isDisplayWeekend, timelineStart, timelineEnd);
      if (ghostSegment > 0) {
        ghostWidths.push({ widthGhost: ghostSegment, widthNoGhost: 0, leftOffset: runningLeftOffset });
        runningLeftOffset += ghostSegment;
      }

      currentPos = overlapEnd;
    }

    if (currentPos < dragEnd) {
      const visibleSegment = calculateSegmentWidth(currentPos, dragEnd, isDisplayWeekend, timelineStart, timelineEnd);
      if (visibleSegment > 0) {
        ghostWidths.push({ widthGhost: 0, widthNoGhost: visibleSegment, leftOffset: runningLeftOffset });
      }
    }

    return ghostWidths.length > 0 ? ghostWidths : EMPTY_SEGMENTS;
  }, [isGhost, ghostInterval, dragStart, dragEnd, isDisplayWeekend, timelineStart, timelineEnd]);
};