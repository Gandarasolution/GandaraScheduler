"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  APPOINTMENT_DISPLAY_TYPES,
  AppointmentDisplayConfig,
  AppointmentDisplayType,
  AppointmentFieldOption,
} from "@/app/calendrier/types";
import { AppointmentItem } from "../../Calendar";
import { DragOverTarget } from "../../Calendar/MobileCalendar/AppointmentList";
import { SaveAction, getPreviewItem, getPreviewAppointment, previewEmployee } from "./ControlPanelModal";
import { Loader } from "../..";
import { AvailableFieldsPalette } from "./ui/AvailableFieldsPalette";
import { getAppointmentImageFieldCode } from "@/app/calendrier/utils/appointmentDisplay";

const MAX_PC_DISPLAY_ROWS = 2;
const MAX_PC_REGULAR_FIELDS_PER_ROW = 2;
const MAX_PC_SPECIAL_FIELDS_PER_ROW = 1;
const MAX_PC_DISPLAY_POSITIONS = 4;

const isSpecialField = (field: string, options: AppointmentFieldOption[]) =>
  options.find((option) => option.Code === field)?.CaractereSpecial === true;

const getPcDisplayRows = (config: AppointmentDisplayConfig): string[][] => {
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
  options: AppointmentFieldOption[],
  imageFieldCode?: string
): string[][] =>
  rows.slice(0, MAX_PC_DISPLAY_ROWS).map((row) => {
    let regularCount = 0;
    let specialCount = 0;
    return row.filter((field) => {
      if (field === imageFieldCode) return true;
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

const normalizePcDisplayRows = (
  rows: string[][],
  options: AppointmentFieldOption[]
): string[][] => {
  const normalizedRows = rows
    .slice(0, MAX_PC_DISPLAY_ROWS)
    .map((row) => [...new Set(row)]);
  while (normalizedRows.length < MAX_PC_DISPLAY_ROWS) normalizedRows.push([]);

  const imageFieldCode = getAppointmentImageFieldCode(options);
  if (imageFieldCode) {
    const primaryRow = normalizedRows[0]!;
    const secondaryRow = normalizedRows[1]!;
    const imageIndex = secondaryRow.indexOf(imageFieldCode);
    if (imageIndex !== -1) {
      secondaryRow.splice(imageIndex, 1);
      if (!primaryRow.includes(imageFieldCode)) {
        primaryRow.splice(Math.min(imageIndex, primaryRow.length), 0, imageFieldCode);
      }
    }

    const primaryImageIndex = primaryRow.indexOf(imageFieldCode);
    if (primaryImageIndex >= MAX_PC_DISPLAY_POSITIONS) {
      primaryRow.splice(primaryImageIndex, 1);
      primaryRow.splice(MAX_PC_DISPLAY_POSITIONS - 1, 0, imageFieldCode);
    }
  }

  return limitPcDisplayRows(normalizedRows, options, imageFieldCode);
};

const getPcImageSplitIndex = (
  config: AppointmentDisplayConfig,
  options: AppointmentFieldOption[]
): number | undefined => {
  const imageFieldCode = getAppointmentImageFieldCode(options);
  if (!imageFieldCode) return undefined;
  const rows = normalizePcDisplayRows(getPcDisplayRows(config), options);
  const imageIndex = rows[0]!.indexOf(imageFieldCode);
  if (imageIndex === -1) return undefined;
  const configuredIndex = config.secondaryImageSplitIndex;
  const initialSplitIndex =
    typeof configuredIndex === "number" &&
    Number.isInteger(configuredIndex) &&
    configuredIndex >= 0
      ? configuredIndex
      : imageIndex;
  return Math.min(
    initialSplitIndex,
    imageIndex,
    rows[1]!.length
  );
};

export const PcEventDisplayEditor = ({
  setting,
  registerSaveAction,
}: {
  setting: any;
  registerSaveAction: (id: string, action: SaveAction | null) => void;
}) => {
  const options = (setting.options || []) as AppointmentFieldOption[];
  const imageFieldCode = getAppointmentImageFieldCode(options);
  const [rows, setRows] = useState<string[][]>(() =>
    normalizePcDisplayRows(getPcDisplayRows(setting.value), options)
  );
  const [imageSplitIndex, setImageSplitIndex] = useState<number | undefined>(() =>
    getPcImageSplitIndex(setting.value, options)
  );
  const [draggedField, setDraggedField] = useState<string | null>(null);
  const [dragOverInfo, setDragOverInfo] = useState<DragOverTarget>(null);
  const [highlightedFieldCode, setHighlightedFieldCode] = useState<string | null>(null);
  const [isLoadingOptions, setIsLoadingOptions] = useState(typeof setting.fetchFieldOptions === "function");
  const [areOptionsLoaded, setAreOptionsLoaded] = useState(typeof setting.fetchFieldOptions !== "function");
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const hasFetchedOptions = useRef(false);
  const [selectedType, setSelectedType] = useState<AppointmentDisplayType>("Chantier");
  const previewItemForType = useMemo(() => getPreviewItem(selectedType), [selectedType]);
  const previewAppointmentForType = useMemo(() => getPreviewAppointment(selectedType), [selectedType]);

  useEffect(() => {
    setRows(normalizePcDisplayRows(getPcDisplayRows(setting.value), options));
    setImageSplitIndex(getPcImageSplitIndex(setting.value, options));
  }, [options, setting.value]);

  useEffect(() => {
    if (typeof setting.fetchFieldOptions !== "function" || hasFetchedOptions.current) return;
    hasFetchedOptions.current = true;
    setIsLoadingOptions(true);
    setting
      .fetchFieldOptions(selectedType)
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
  }, [setting.fetchFieldOptions, selectedType]);

  const handleTypeChange = async (type: AppointmentDisplayType) => {
    if (type === selectedType || typeof setting.fetchFieldOptions !== "function") return;
    setIsLoadingOptions(true);
    setOptionsError(null);
    setAreOptionsLoaded(false);
    try {
      const result = await setting.fetchFieldOptions(type);
      if (result?.success === false) {
        setOptionsError(result.message || "Impossible de charger les champs disponibles.");
        return;
      }
      setSelectedType(type);
      setAreOptionsLoaded(true);
    } catch (error) {
      setOptionsError(
        error instanceof Error ? error.message : "Impossible de charger les champs disponibles."
      );
    } finally {
      setIsLoadingOptions(false);
    }
  };

  useEffect(() => {
    if (!areOptionsLoaded) return;
    setRows((currentRows) => normalizePcDisplayRows(currentRows, options));
  }, [areOptionsLoaded, options]);

  const initialRows = areOptionsLoaded
    ? normalizePcDisplayRows(getPcDisplayRows(setting.value), options)
    : getPcDisplayRows(setting.value);
  const initialImageSplitIndex = areOptionsLoaded
    ? getPcImageSplitIndex(setting.value, options)
    : setting.value.secondaryImageSplitIndex;

  const fields = rows.flat();

  const displayConfig = useMemo<AppointmentDisplayConfig>(
    () => ({
      ...setting.value,
      primaryFields: rows[0] || [],
      secondaryFields: rows[1] || [],
      primaryFieldRows: [rows[0] || []],
      secondaryFieldRows: rows[1]?.length ? [rows[1]] : [],
      secondaryImageSplitIndex: imageSplitIndex,
      specialFields: options.filter((option) => option.CaractereSpecial).map((option) => option.Code),
      fieldLabels: Object.fromEntries(options.map((option) => [option.Code, option.Libelle])),
    }),
    [imageSplitIndex, options, rows, setting.value]
  );

  const isDirty =
    JSON.stringify(rows) !== JSON.stringify(initialRows) ||
    imageSplitIndex !== initialImageSplitIndex;

  const handleSave = useCallback(async () => {
    if (typeof setting.onChange !== "function") return;
    const result = await setting.onChange(displayConfig, selectedType);
    if (result?.success === false) {
      throw new Error(result.message || "Impossible d'enregistrer l'affichage des événements PC.");
    }
  }, [displayConfig, selectedType, setting]);

  useEffect(() => {
    const actionId = String(setting.id || "pc-event-display-fields");
    registerSaveAction(actionId, { isDirty: isDirty && !isLoadingOptions, save: handleSave });
    return () => registerSaveAction(actionId, null);
  }, [setting.id, isDirty, isLoadingOptions, handleSave, registerSaveAction]);

  const isPcRowFull = useCallback(
    (currentRow: string[], incomingFieldCode: string | undefined, rowIndex: number) => {
      if (incomingFieldCode === imageFieldCode && rowIndex !== 0) return true;
      if (
        incomingFieldCode === imageFieldCode &&
        rowIndex === 0 &&
        (rows[1]?.length ?? 0) > MAX_PC_DISPLAY_POSITIONS - 1
      ) {
        return true;
      }
      const filtered = currentRow.filter((f) => f !== incomingFieldCode);
      const specialCount = filtered.filter(
        (field) => field !== imageFieldCode && isSpecialField(field, options)
      ).length;
      const regularCount = filtered.filter(
        (field) => field !== imageFieldCode && !isSpecialField(field, options)
      ).length;

      if (!incomingFieldCode) {
        return (
          regularCount >= MAX_PC_REGULAR_FIELDS_PER_ROW &&
          specialCount >= MAX_PC_SPECIAL_FIELDS_PER_ROW
        );
      }

      if (incomingFieldCode === imageFieldCode) return false;
      return isSpecialField(incomingFieldCode, options)
        ? specialCount >= MAX_PC_SPECIAL_FIELDS_PER_ROW
        : regularCount >= MAX_PC_REGULAR_FIELDS_PER_ROW;
    },
    [imageFieldCode, options, rows]
  );

  const handleRemoveField = useCallback(
    (column: "primaryFields" | "secondaryFields", fieldCode: string) => {
      if (fieldCode === imageFieldCode) {
        setImageSplitIndex(undefined);
      } else if (column === "secondaryFields") {
        const index = rows[1]?.indexOf(fieldCode) ?? -1;
        if (index >= 0 && imageSplitIndex !== undefined && index < imageSplitIndex) {
          setImageSplitIndex((current) => Math.max(0, (current ?? 0) - 1));
        }
      }
      setRows((currentRows) => currentRows.map((row) => row.filter((item) => item !== fieldCode)));
    },
    [imageFieldCode, imageSplitIndex, rows]
  );

  const handlePreviewDrop = useCallback(
    (
      event: React.DragEvent<HTMLDivElement>,
      column: "primaryFields" | "secondaryFields",
      targetRowIndex?: number,
      targetFieldCode?: string,
      _insertRow?: boolean,
      imageSide?: "before" | "after"
    ) => {
      event.preventDefault();
      event.stopPropagation();

      const fieldCode = event.dataTransfer.getData("text/plain") || draggedField;
      if (!fieldCode) return;

      const rowIndex = targetRowIndex ?? (column === "secondaryFields" ? 1 : 0);
      if (fieldCode === imageFieldCode && rowIndex !== 0) {
        setDraggedField(null);
        setDragOverInfo(null);
        return;
      }

      const currentImageSplit =
        imageSplitIndex ??
        (imageFieldCode ? getPcImageSplitIndex(setting.value, options) : undefined) ??
        0;
      const sourceSecondaryIndex = rows[1]?.indexOf(fieldCode) ?? -1;
      const crossesImage =
        rowIndex === 1 &&
        imageSide !== undefined &&
        sourceSecondaryIndex >= 0 &&
        (sourceSecondaryIndex < currentImageSplit) !== (imageSide === "before");
      if (fieldCode === targetFieldCode && !crossesImage) {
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

      let nextImageSplit =
        sourceSecondaryIndex >= 0 && sourceSecondaryIndex < currentImageSplit
          ? currentImageSplit - 1
          : currentImageSplit;
      const nextRows = rows.map((row) => row.filter((field) => field !== fieldCode));
      if (
        fieldCode === imageFieldCode &&
        rowIndex === 0 &&
        (nextRows[1]?.length ?? 0) > MAX_PC_DISPLAY_POSITIONS - 1
      ) {
        setDraggedField(null);
        setDragOverInfo(null);
        return;
      }
      const targetRow = [...(nextRows[rowIndex] || [])];
      if (isPcRowFull(targetRow, fieldCode, rowIndex)) {
        setDraggedField(null);
        setDragOverInfo(null);
        return;
      }

      const targetIndex = targetFieldCode ? targetRow.indexOf(targetFieldCode) : -1;
      let insertIndex = targetIndex >= 0 ? targetIndex : targetRow.length;
      if (rowIndex === 1 && imageFieldCode && nextRows[0]?.includes(imageFieldCode)) {
        const imageIndex = nextRows[0].indexOf(imageFieldCode);
        const side =
          imageSide ??
          (targetIndex >= 0 && targetIndex < nextImageSplit ? "before" : "after");
        const beforeCapacity = imageIndex;
        const afterCapacity = MAX_PC_DISPLAY_POSITIONS - imageIndex - 1;
        if (
          (side === "before" && nextImageSplit >= beforeCapacity) ||
          (side === "after" && targetRow.length - nextImageSplit >= afterCapacity)
        ) {
          setDraggedField(null);
          setDragOverInfo(null);
          return;
        }

        if (targetIndex === -1) {
          insertIndex = side === "before" ? nextImageSplit : targetRow.length;
        } else if (side === "before") {
          insertIndex = Math.min(targetIndex, nextImageSplit);
        } else {
          insertIndex = Math.max(targetIndex, nextImageSplit);
        }
        targetRow.splice(insertIndex, 0, fieldCode);
        if (side === "before") nextImageSplit += 1;
      } else {
        targetRow.splice(insertIndex, 0, fieldCode);
      }

      nextRows[rowIndex] = targetRow;
      const nextImageIndex = imageFieldCode ? nextRows[0]?.indexOf(imageFieldCode) ?? -1 : -1;
      if (
        fieldCode === imageFieldCode &&
        nextImageIndex >= 0 &&
        !rows[0]?.includes(imageFieldCode)
      ) {
        nextImageSplit = Math.min(nextImageIndex, nextRows[1]?.length ?? 0);
      }
      setImageSplitIndex(
        nextImageIndex < 0
          ? undefined
          : Math.min(nextImageSplit, nextImageIndex, nextRows[1]?.length ?? 0)
      );
      setRows(nextRows);

      setDraggedField(null);
      setDragOverInfo(null);
    },
    [draggedField, imageFieldCode, imageSplitIndex, isPcRowFull, options, rows, setting.value]
  );

  if (isLoadingOptions) {
    return (
      <div className="w-full flex items-center justify-center min-h-[300px] bg-secondary/40 rounded-xl border border-dashed border-light">
        <Loader size="md" message="Chargement des champs..." />
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col gap-2 poppins">
      {optionsError && (
        <div className="p-3 text-sm text-red-600 bg-red-50 rounded-xl border border-red-200">
          {optionsError}
        </div>
      )}

      <label className="flex flex-col gap-1 text-sm font-medium text-primary sm:max-w-sm">
        Type d’affichage
        <select
          value={selectedType}
          onChange={(event) => {
            const type = APPOINTMENT_DISPLAY_TYPES.find(({ value }) => value === event.target.value)?.value;
            if (type) void handleTypeChange(type);
          }}
          className="rounded-lg border border-default bg-primary px-3 py-2"
        >
          {APPOINTMENT_DISPLAY_TYPES.map((type) => (
            <option key={type.value} value={type.value}>{type.label}</option>
          ))}
        </select>
      </label>

      <div className="flex flex-col gap-2 h-full">
        <AvailableFieldsPalette
          options={options}
          usedFieldCodes={fields}
          highlightedFieldCode={highlightedFieldCode}
          onHighlightChange={setHighlightedFieldCode}
          onDragStartField={(_, fieldCode) => setDraggedField(fieldCode)}
          description={`Organisez les informations de l'événement ${setting.displayLabel || "PC"}. Glissez un champ directement sur l'événement pour l'insérer à l'endroit désigné par la barre verticale.`}
        />

        <div className="space-y-2 h-full">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="flex flex-col gap-3 rounded-xl border border-dashed border-light bg-primary-500/5 p-5 lg:col-span-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-primary">
                  Concepteur d’affichage
                </span>
                <span className="text-[11px] text-secondary">
                  Max. 2 champs + 1 caractère spécial par ligne (image exclue)
                </span>
              </div>

              <div className="flex min-h-40 items-center justify-center rounded-xl bg-page p-6">
                <AppointmentItem
                  appointment={previewAppointmentForType}
                  event={previewItemForType}
                  defaultChantierColors={
                    selectedType === "Chantier" ? setting.pcChantierDefaultColors : undefined
                  }
                  appointmentDisplayConfig={displayConfig}
                  appointmentFieldOptions={options}
                  isFullDay
                  source="demo"
                  preview
                  isMobile={false}
                  isDisplayWeekend={false}
                  absoluteLeft={0}
                  absoluteTop={0}
                  chargeeAffaire={previewItemForType.Type === "Chantier" ? previewItemForType.ChargeAffaire : ""}
                  employeeName={`${previewEmployee.Prenom} ${previewEmployee.Nom}`.trim()}
                  draggedFieldCode={draggedField || undefined}
                  dragOverInfo={dragOverInfo}
                  highlightedFieldCode={highlightedFieldCode || undefined}
                  onFieldHighlightChange={setHighlightedFieldCode}
                  onFieldDragStart={(e, _column, fieldCode) => {
                    setDraggedField(fieldCode);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", fieldCode);
                  }}
                  onPreviewDragOver={(_, column, rowIndex, fieldCode, blocked, insertRow, surface, imageSide) => {
                    setDragOverInfo({ column, rowIndex, fieldCode, blocked, insertRow, surface, imageSide });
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
                  appointment={previewAppointmentForType}
                  event={previewItemForType}
                  defaultChantierColors={
                    selectedType === "Chantier" ? setting.pcChantierDefaultColors : undefined
                  }
                  appointmentDisplayConfig={displayConfig}
                  appointmentFieldOptions={options}
                  isFullDay
                  source="demo"
                  isMobile={false}
                  isDisplayWeekend={false}
                  absoluteLeft={0}
                  absoluteTop={0}
                  chargeeAffaire={previewItemForType.Type === "Chantier" ? previewItemForType.ChargeAffaire : ""}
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