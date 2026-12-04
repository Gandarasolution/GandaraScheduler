"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { MobileAppointmentDisplayConfig } from "@/app/calendrier/types";
import { AppointmentItem } from "../../Calendar";
import { DragOverTarget, MobileAppointmentFieldOption } from "../../Calendar/MobileCalendar/AppointmentList";
import { SaveAction, previewAppointment, previewItem, previewEmployee } from "./ControlPanelModal";
import { Loader } from "../..";
import { AvailableFieldsPalette } from "./ui/AvailableFieldsPalette";

const MAX_PC_DISPLAY_ROWS = 2;
const MAX_PC_REGULAR_FIELDS_PER_ROW = 3;
const MAX_PC_SPECIAL_FIELDS_PER_ROW = 1;

const isSpecialField = (field: string, options: MobileAppointmentFieldOption[]) =>
  options.find((option) => option.Code === field)?.CaractereSpecial === true;

const getPcDisplayRows = (config: MobileAppointmentDisplayConfig): string[][] => {
  const primaryRows = config.primaryFieldRows?.length
    ? config.primaryFieldRows
    : config.primaryFields.length
      ? [config.primaryFields]
      : [];
  const secondaryRows = config.secondaryFieldRows?.length
    ? config.secondaryFieldRows
    : config.secondaryFields.length
      ? [config.secondaryFields]
      : [];
  const rows = [...primaryRows, ...secondaryRows]
    .slice(0, MAX_PC_DISPLAY_ROWS)
    .map((row) => [...new Set(row)]);

  while (rows.length < MAX_PC_DISPLAY_ROWS) rows.push([]);
  return rows;
};

const limitPcDisplayRows = (
  rows: string[][],
  options: MobileAppointmentFieldOption[]
): string[][] =>
  rows.slice(0, MAX_PC_DISPLAY_ROWS).map((row) => {
    let regularCount = 0;
    let specialCount = 0;
    return row.filter((field) => {
      if (isSpecialField(field, options)) {
        if (specialCount >= MAX_PC_SPECIAL_FIELDS_PER_ROW) return false;
        specialCount += 1;
      } else {
        if (regularCount >= MAX_PC_REGULAR_FIELDS_PER_ROW) return false;
        regularCount += 1;
      }
      return true;
    });
  });

export const PcEventDisplayEditor = ({
  setting,
  registerSaveAction,
}: {
  setting: any;
  registerSaveAction: (id: string, action: SaveAction | null) => void;
}) => {
  const [rows, setRows] = useState<string[][]>(() => getPcDisplayRows(setting.value));
  const [draggedField, setDraggedField] = useState<string | null>(null);
  const [dragOverInfo, setDragOverInfo] = useState<DragOverTarget>(null);
  const [highlightedFieldCode, setHighlightedFieldCode] = useState<string | null>(null);
  const [isLoadingOptions, setIsLoadingOptions] = useState(typeof setting.fetchFieldOptions === "function");
  const [areOptionsLoaded, setAreOptionsLoaded] = useState(typeof setting.fetchFieldOptions !== "function");
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const hasFetchedOptions = useRef(false);
  const options = (setting.options || []) as MobileAppointmentFieldOption[];

  useEffect(() => {
    setRows(getPcDisplayRows(setting.value));
  }, [setting.value]);

  useEffect(() => {
    if (typeof setting.fetchFieldOptions !== "function" || hasFetchedOptions.current) return;
    hasFetchedOptions.current = true;
    setIsLoadingOptions(true);
    setting
      .fetchFieldOptions()
      .then((result: { success?: boolean; message?: string }) => {
        if (result?.success === false) {
          setOptionsError(result.message || "Impossible de charger les champs disponibles.");
        } else {
          setAreOptionsLoaded(true);
        }
      })
      .catch((error: unknown) => {
        setOptionsError(
          error instanceof Error ? error.message : "Impossible de charger les champs disponibles."
        );
      })
      .finally(() => {
        setIsLoadingOptions(false);
      });
  }, [setting.fetchFieldOptions]);

  useEffect(() => {
    if (!areOptionsLoaded) return;
    setRows((currentRows) => limitPcDisplayRows(currentRows, options));
  }, [areOptionsLoaded, options]);

  const initialRows = areOptionsLoaded
    ? limitPcDisplayRows(getPcDisplayRows(setting.value), options)
    : getPcDisplayRows(setting.value);

  const fields = rows.flat();

  const displayConfig = useMemo<MobileAppointmentDisplayConfig>(
    () => ({
      ...setting.value,
      primaryFields: rows[0] || [],
      secondaryFields: rows[1] || [],
      primaryFieldRows: [rows[0] || []],
      secondaryFieldRows: rows[1]?.length ? [rows[1]] : [],
      specialFields: options.filter((option) => option.CaractereSpecial).map((option) => option.Code),
      fieldLabels: Object.fromEntries(options.map((option) => [option.Code, option.Libelle])),
    }),
    [options, rows, setting.value]
  );

  const isDirty = JSON.stringify(rows) !== JSON.stringify(initialRows);

  const handleSave = useCallback(async () => {
    if (typeof setting.onChange !== "function") return;
    const result = await setting.onChange(displayConfig);
    if (result?.success === false) {
      throw new Error(result.message || "Impossible d'enregistrer l'affichage des événements PC.");
    }
  }, [displayConfig, setting]);

  useEffect(() => {
    const actionId = String(setting.id || "pc-event-display-fields");
    registerSaveAction(actionId, { isDirty, save: handleSave });
    return () => registerSaveAction(actionId, null);
  }, [setting.id, isDirty, handleSave, registerSaveAction]);

  const isPcRowFull = useCallback(
    (currentRow: string[], incomingFieldCode?: string) => {
      const filtered = currentRow.filter((f) => f !== incomingFieldCode);
      const specialCount = filtered.filter((f) => isSpecialField(f, options)).length;
      const regularCount = filtered.length - specialCount;

      if (!incomingFieldCode) {
        return (
          regularCount >= MAX_PC_REGULAR_FIELDS_PER_ROW &&
          specialCount >= MAX_PC_SPECIAL_FIELDS_PER_ROW
        );
      }

      return isSpecialField(incomingFieldCode, options)
        ? specialCount >= MAX_PC_SPECIAL_FIELDS_PER_ROW
        : regularCount >= MAX_PC_REGULAR_FIELDS_PER_ROW;
    },
    [options]
  );

  const handleRemoveField = useCallback(
    (_column: "primaryFields" | "secondaryFields", fieldCode: string) => {
      setRows((currentRows) =>
        currentRows.map((row) => row.filter((item) => item !== fieldCode))
      );
    },
    []
  );

  const handlePreviewDrop = useCallback(
    (
      event: React.DragEvent<HTMLDivElement>,
      column: "primaryFields" | "secondaryFields",
      targetRowIndex?: number,
      targetFieldCode?: string
    ) => {
      event.preventDefault();
      event.stopPropagation();

      const fieldCode = event.dataTransfer.getData("text/plain") || draggedField;
      if (!fieldCode) return;

      const rowIndex = targetRowIndex ?? (column === "secondaryFields" ? 1 : 0);

      if (fieldCode === targetFieldCode) {
        setDraggedField(null);
        setDragOverInfo(null);
        return;
      }

      const option = options.find((item) => item.Code === fieldCode);
      if (!option) {
        setDraggedField(null);
        setDragOverInfo(null);
        return;
      }

      setRows((prevRows) => {
        const nextRows = prevRows.map((row) => row.filter((f) => f !== fieldCode));
        const targetRow = nextRows[rowIndex] ? [...nextRows[rowIndex]] : [];

        if (isPcRowFull(targetRow, fieldCode)) {
          return prevRows;
        }

        if (targetFieldCode) {
          const insertIndex = targetRow.indexOf(targetFieldCode);
          if (insertIndex !== -1) {
            targetRow.splice(insertIndex, 0, fieldCode);
          } else {
            targetRow.push(fieldCode);
          }
        } else {
          targetRow.push(fieldCode);
        }

        nextRows[rowIndex] = targetRow;
        return nextRows;
      });

      setDraggedField(null);
      setDragOverInfo(null);
    },
    [draggedField, isPcRowFull, options]
  );

  if (isLoadingOptions) {
    return (
      <div className="w-full flex items-center justify-center min-h-[300px] bg-secondary/40 rounded-xl border border-dashed border-light">
        <Loader size="md" message="Chargement des champs..." />
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col gap-3 poppins">
      {optionsError && (
        <div className="p-3 text-sm text-red-600 bg-red-50 rounded-xl border border-red-200">
          {optionsError}
        </div>
      )}

      <div className="flex flex-col gap-3 h-full">
        <AvailableFieldsPalette
          options={options}
          usedFieldCodes={fields}
          highlightedFieldCode={highlightedFieldCode}
          onHighlightChange={setHighlightedFieldCode}
          onDragStartField={(_, fieldCode) => setDraggedField(fieldCode)}
          description={`Organisez les informations de l'événement ${setting.displayLabel || "PC"}. Glissez un champ directement sur l'événement pour l'insérer à l'endroit désigné par la barre verticale.`}
        />

        <div className="space-y-3 h-full">
          <div className="flex items-center gap-2 pb-1.5 border-b border-ultra-light" />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="flex flex-col gap-2 rounded-xl border border-dashed border-light bg-primary-500/5 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-primary">
                  Concepteur d’affichage
                </span>
                <span className="text-[10px] text-secondary">
                  Max. 3 champs + 1 séparateur par ligne
                </span>
              </div>

              <div className="flex min-h-24 items-center rounded-xl bg-page p-4">
                <AppointmentItem
                  appointment={previewAppointment}
                  event={previewItem}
                  appointmentDisplayConfig={displayConfig}
                  mobileAppointmentFieldOptions={options}
                  isFullDay
                  source="demo"
                  preview
                  isMobile={false}
                  isDisplayWeekend={false}
                  absoluteLeft={0}
                  absoluteTop={0}
                  chargeeAffaire={previewItem.Type === "Projet" ? previewItem.ChargeAffaire : ""}
                  employeeName={`${previewEmployee.Prenom} ${previewEmployee.Nom}`.trim()}
                  draggedFieldCode={draggedField || undefined}
                  dragOverInfo={dragOverInfo}
                  highlightedFieldCode={highlightedFieldCode || undefined}
                  onFieldDragStart={(e, _column, fieldCode) => {
                    setDraggedField(fieldCode);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", fieldCode);
                  }}
                  onPreviewDragOver={(_, column, rowIndex, fieldCode, blocked, insertRow, surface) => {
                    setDragOverInfo({ column, rowIndex, fieldCode, blocked, insertRow, surface });
                  }}
                  onPreviewDragLeave={() => setDragOverInfo(null)}
                  onPreviewDrop={handlePreviewDrop}
                  onRemoveField={handleRemoveField}
                  onDoubleClick={() => {}}
                  onAppointmentResize={() => {}}
                  handleContextMenu={() => {}}
                  tagPlacement="hover"
                  mainScrollRef={null}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2 rounded-xl border border-dashed border-light bg-secondary/30 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-primary">
                  Aperçu du rendu
                </span>
                <span className="text-[10px] text-secondary">
                  Calendrier PC
                </span>
              </div>

              <div className="flex min-h-24 items-center rounded-xl bg-page p-4">
                <AppointmentItem
                  appointment={previewAppointment}
                  event={previewItem}
                  appointmentDisplayConfig={displayConfig}
                  mobileAppointmentFieldOptions={options}
                  isFullDay
                  source="demo"
                  isMobile={false}
                  isDisplayWeekend={false}
                  absoluteLeft={0}
                  absoluteTop={0}
                  chargeeAffaire={previewItem.Type === "Projet" ? previewItem.ChargeAffaire : ""}
                  employeeName={`${previewEmployee.Prenom} ${previewEmployee.Nom}`.trim()}
                  onDoubleClick={() => {}}
                  onAppointmentResize={() => {}}
                  handleContextMenu={() => {}}
                  tagPlacement="hover"
                  mainScrollRef={null}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PcEventDisplayCategoryContent: React.FC<{
  categoryObj: any;
  registerSaveAction: (id: string, action: SaveAction | null) => void;
}> = ({ categoryObj, registerSaveAction }) => {
  const eventSetting = categoryObj.items?.find(
    (item: any) => item.type === "event-appointment-fields"
  );

  if (!eventSetting) return null;

  return (
    <div className="flex-1 h-full min-h-0">
      <PcEventDisplayEditor setting={eventSetting} registerSaveAction={registerSaveAction} />
    </div>
  );
};