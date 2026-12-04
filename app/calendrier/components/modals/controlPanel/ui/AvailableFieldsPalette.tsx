import { useMemo } from "react";
import { MobileAppointmentFieldOption } from "../../../Calendar/MobileCalendar/AppointmentList";

export const AvailableFieldsPalette = ({
  options,
  usedFieldCodes,
  highlightedFieldCode,
  onHighlightChange,
  onDragStartField,
  description,
}: {
  options: MobileAppointmentFieldOption[];
  usedFieldCodes: string[];
  highlightedFieldCode: string | null;
  onHighlightChange: (code: string | null) => void;
  onDragStartField: (event: React.DragEvent<HTMLDivElement>, fieldCode: string) => void;
  description: string;
}) => {
  const { normalAvailableOptions, specialAvailableOptions, totalAvailableCount } = useMemo(() => {
    const unassigned = options.filter((opt) => !usedFieldCodes.includes(opt.Code));
    return {
      normalAvailableOptions: unassigned.filter((opt) => !opt.CaractereSpecial),
      specialAvailableOptions: unassigned.filter((opt) => opt.CaractereSpecial),
      totalAvailableCount: unassigned.length,
    };
  }, [options, usedFieldCodes]);

  return (
    <div className="rounded-xl border border-default bg-secondary/50 p-2.5 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-secondary">
          Champs disponibles ({totalAvailableCount})
        </span>
      </div>

      <div>
        <span className="text-[10px] font-medium text-secondary uppercase tracking-wider block mb-1">
          Champs standards ({normalAvailableOptions.length})
        </span>
        <div className="flex flex-wrap gap-1.5">
          {normalAvailableOptions.map((option) => (
            <div
              key={option.Code}
              draggable
              onDragStart={(event) => {
                event.stopPropagation();
                onDragStartField(event, option.Code);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", option.Code);
              }}
              onMouseEnter={() => onHighlightChange(option.Code)}
              onMouseLeave={() => onHighlightChange(null)}
              className={`flex cursor-grab items-center gap-1 rounded-lg border border-dashed border-default bg-primary px-2 py-1 text-xs text-primary shadow-2xs active:cursor-grabbing hover:border-primary transition-colors ${
                highlightedFieldCode === option.Code ? "ring-2 ring-primary ring-offset-1" : ""
              }`}
            >
              <span className="font-medium truncate">{option.Libelle}</span>
            </div>
          ))}
          {normalAvailableOptions.length === 0 && (
            <span className="text-[11px] text-secondary/60 italic">Aucun champ standard</span>
          )}
        </div>
      </div>

      <div>
        <span className="text-[10px] font-medium text-secondary uppercase tracking-wider block mb-1">
          Caractères / Séparateurs ({specialAvailableOptions.length})
        </span>
        <div className="flex flex-wrap gap-1.5">
          {specialAvailableOptions.map((option) => (
            <div
              key={option.Code}
              draggable
              onDragStart={(event) => {
                event.stopPropagation();
                onDragStartField(event, option.Code);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", option.Code);
              }}
              onMouseEnter={() => onHighlightChange(option.Code)}
              onMouseLeave={() => onHighlightChange(null)}
              className={`flex cursor-grab items-center gap-1 rounded-lg border border-dashed border-default bg-primary px-2 py-1 text-xs text-primary shadow-2xs active:cursor-grabbing hover:border-primary transition-colors ${
                highlightedFieldCode === option.Code ? "ring-2 ring-primary ring-offset-1" : ""
              }`}
            >
              <span className="font-medium truncate">{option.Libelle}</span>
            </div>
          ))}
          {specialAvailableOptions.length === 0 && (
            <span className="text-[11px] text-secondary/60 italic">Aucun caractère spécial</span>
          )}
        </div>
      </div>

      <div className="mt-2 text-[11px] text-secondary">{description}</div>
    </div>
  );
};