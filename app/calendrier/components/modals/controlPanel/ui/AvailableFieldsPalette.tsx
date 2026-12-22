import { useMemo } from "react";
import { AppointmentFieldOption } from "@/app/calendrier/types";

export const AvailableFieldsPalette = ({
  options,
  usedFieldCodes,
  highlightedFieldCode,
  onHighlightChange,
  onDragStartField,
  description,
}: {
  options: AppointmentFieldOption[];
  usedFieldCodes: string[];
  highlightedFieldCode: string | null;
  onHighlightChange: (code: string | null) => void;
  onDragStartField: (event: React.DragEvent<HTMLDivElement>, fieldCode: string) => void;
  description: string;
}) => {
  const { normalOptions, specialOptions, totalCount } = useMemo(() => {
    return {
      normalOptions: options.filter((opt) => !opt.CaractereSpecial),
      specialOptions: options.filter((opt) => opt.CaractereSpecial),
      totalCount: options.length,
    };
  }, [options]);

  const renderFieldChip = (option: AppointmentFieldOption) => {
    const isHighlighted = highlightedFieldCode === option.Code;

    return (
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
        className={`flex cursor-grab items-center gap-1 rounded-lg border px-2 py-1 text-xs shadow-2xs active:cursor-grabbing transition-all ${
          isHighlighted
            ? "border-solid border-primary-500 bg-primary-500/10 text-primary"
            : "border-dashed border-default bg-primary text-primary hover:border-primary"
        }`}
      >
        <span className="font-medium truncate">{option.Libelle}</span>
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-default bg-secondary/50 p-2.5 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-secondary">
          Champs disponibles ({totalCount})
        </span>
      </div>

      <div>
        <span className="text-[10px] font-medium text-secondary uppercase tracking-wider block mb-1">
          Champs standards ({normalOptions.length})
        </span>
        <div className="flex flex-wrap gap-1.5">
          {normalOptions.map(renderFieldChip)}
          {normalOptions.length === 0 && (
            <span className="text-[11px] text-secondary/60 italic">Aucun champ standard</span>
          )}
        </div>
      </div>

      <div>
        <span className="text-[10px] font-medium text-secondary uppercase tracking-wider block mb-1">
          Caractères / Séparateurs ({specialOptions.length})
        </span>
        <div className="flex flex-wrap gap-1.5">
          {specialOptions.map(renderFieldChip)}
          {specialOptions.length === 0 && (
            <span className="text-[11px] text-secondary/60 italic">Aucun caractère spécial</span>
          )}
        </div>
      </div>

      <div className="mt-2 text-[11px] text-secondary">{description}</div>
    </div>
  );
};