import { format, isBefore, startOfDay } from "date-fns";
import { Loader, normalizeColorForInput } from "../../ui";
import CustomSelectWithImage, { SelectOptionWithImage } from "../../ui/CustomSelectWithImage";
import {
  ApiOperationResult,
  CalendarConfig,
  DayManagementCategory,
  DayType,
  DayTypeSettings,
  NewDayTypePayload,
  NonWorkingDate,
  NonWorkingDateDisplay,
  NonWorkingDatesSettings,
} from "@/app/calendrier/types";
import { isHoliday } from "../../../utils/dates";
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { getErrorMessage } from "../../../utils/errors";
import { SaveAction } from "./ControlPanelModal";
import {
  MasterDetailSplitLayout,
  CollapsibleCreateForm,
  SelectableEntityRow,
  EmptySelectionPlaceholder,
} from "./ui";

const getDayTypeId = (dayType: { Code?: string; Id?: string }) =>
  String(dayType.Code ?? dayType.Id ?? "");

const getCalendarViewOptions = (calendarViews: CalendarConfig[]): SelectOptionWithImage[] =>
  calendarViews.map((view) => ({
    id: view.IdPlanningVue,
    value: view.IdPlanningVue,
    name: view.LibellePlanningVue,
    image: view.PlanningVueImage?.image,
  }));

const NewDayTypeForm = ({
  onAdd,
  setError,
  calendarViews,
  currentViewId,
}: {
  onAdd?: (newType: NewDayTypePayload) => Promise<ApiOperationResult>;
  setError: (msg: string | null) => void;
  calendarViews: CalendarConfig[];
  currentViewId?: number | null;
}) => {
  const [Libelle, setLibelle] = useState("");
  const [CouleurFond, setCouleurFond] = useState("#2563eb");
  const [CouleurTexte, setCouleurTexte] = useState("#ffffff");
  const [selectedViewId, setSelectedViewId] = useState(currentViewId ? String(currentViewId) : "");
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedViewId(currentViewId ? String(currentViewId) : "");
  }, [currentViewId]);

  const resetForm = () => {
    setLibelle("");
    setCouleurFond("#2563eb");
    setCouleurTexte("#ffffff");
    setSelectedViewId(currentViewId ? String(currentViewId) : "");
    setIsBold(false);
    setIsItalic(false);
    setFormError(null);
  };

  const handleCreate = async () => {
    if (!Libelle.trim()) {
      setFormError("Le libellé est obligatoire.");
      return;
    }
    if (!selectedViewId) {
      setFormError("Veuillez choisir une vue.");
      return;
    }
    setFormError(null);
    setError(null);
    setIsSubmitting(true);

    try {
      if (onAdd) {
        const res = await onAdd({
          Libelle: Libelle.trim(),
          CouleurFond: normalizeColorForInput(CouleurFond),
          CouleurTexte: normalizeColorForInput(CouleurTexte),
          isBold,
          isItalic,
          IdPlanningVue: Number(selectedViewId),
        });

        if (res && res.success) {
          resetForm();
        } else {
          setError(res?.message || "Erreur lors de la création du type de jour.");
        }
      }
    } catch (e: unknown) {
      setError(getErrorMessage(e, "Une erreur inattendue est survenue."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <CollapsibleCreateForm
      addButtonLabel="Ajouter un type de jour"
      headerTitle="Nouveau type de jour"
      isSubmitting={isSubmitting}
      error={formError}
      onOpen={() => setError(null)}
      onReset={resetForm}
      onSubmit={handleCreate}
    >
      <div className="grid w-full min-w-0 flex-1 grid-cols-1 gap-x-4 gap-y-2.5 md:grid-cols-[minmax(0,220px)_minmax(0,200px)_auto] md:grid-rows-2">
        {/* Colonne Gauche Haut : Libellé */}
        <div className="flex w-full max-w-[200px] flex-col gap-1 md:col-start-1 md:row-start-1">
          <label htmlFor="newDayTypeLabel" className="text-xs text-secondary font-medium poppins">
            Libellé
          </label>
          <input
            id="newDayTypeLabel"
            type="text"
            value={Libelle}
            onChange={(e) => {
              setLibelle(e.target.value);
              if (formError) setFormError(null);
              setError(null);
            }}
            placeholder="Ex: Astreinte, Congé..."
            className="w-full max-w-[200px] border border-default rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary transition-all duration-200 poppins text-xs bg-primary shadow-sm hover:shadow-md"
          />
        </div>

        {/* Colonne Gauche Bas : Vue associée */}
        <div className="flex w-full max-w-[200px] flex-col gap-1 md:col-start-1 md:row-start-2">
          <label htmlFor="new-day-type-view" className="text-xs text-secondary font-medium poppins">
            Vue associée
          </label>
          <CustomSelectWithImage
            id="new-day-type-view"
            ariaLabel="Vue associée"
            options={getCalendarViewOptions(calendarViews)}
            value={selectedViewId}
            onChange={(value) => setSelectedViewId(String(value))}
            placeholder="Choisir une vue"
            showImages
            illustrationImage={null}
            className="w-full max-w-[200px] border border-default rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary poppins text-xs bg-primary shadow-sm"
          />
        </div>

        {/* Colonne Milieu Haut : Couleur Fond */}
        <div className="flex w-full max-w-[180px] flex-col gap-1 md:col-start-2 md:row-start-1">
          <label htmlFor="new-color-fond-hex" className="text-xs text-secondary font-medium poppins">
            Couleur Fond
          </label>
          <div className="flex w-full max-w-[180px] items-center gap-1.5 bg-primary border border-default rounded-xl p-1 shadow-sm">
            <label
              htmlFor="new-color-fond"
              className="w-6 h-6 rounded-lg border border-default cursor-pointer hover:scale-105 transition-transform shrink-0 shadow-sm"
              style={{ backgroundColor: normalizeColorForInput(CouleurFond) }}
              title="Choisir couleur de fond"
            />
            <input
              id="new-color-fond"
              type="color"
              value={normalizeColorForInput(CouleurFond)}
              onChange={(e) => setCouleurFond(e.target.value)}
              className="w-0 h-0 border-0 opacity-0 absolute pointer-events-none"
            />
            <input
              id="new-color-fond-hex"
              type="text"
              value={CouleurFond}
              onChange={(e) => setCouleurFond(e.target.value)}
              placeholder="#2563EB"
              className="flex-1 min-w-0 px-1 py-0.5 text-xs font-mono font-semibold text-primary uppercase focus:outline-none bg-transparent"
            />
          </div>
        </div>

        {/* Colonne Milieu Bas : Couleur Texte */}
        <div className="flex w-full max-w-[180px] flex-col gap-1 md:col-start-2 md:row-start-2">
          <label htmlFor="new-color-texte-hex" className="text-xs text-secondary font-medium poppins">
            Couleur Texte
          </label>
          <div className="flex w-full max-w-[180px] items-center gap-1.5 bg-primary border border-default rounded-xl p-1 shadow-sm">
            <label
              htmlFor="new-color-texte"
              className="w-6 h-6 rounded-lg border border-default cursor-pointer hover:scale-105 transition-transform shrink-0 shadow-sm"
              style={{ backgroundColor: normalizeColorForInput(CouleurTexte, "#FFFFFF") }}
              title="Choisir couleur de texte"
            />
            <input
              id="new-color-texte"
              type="color"
              value={normalizeColorForInput(CouleurTexte, "#FFFFFF")}
              onChange={(e) => setCouleurTexte(e.target.value)}
              className="w-0 h-0 border-0 opacity-0 absolute pointer-events-none"
            />
            <input
              id="new-color-texte-hex"
              type="text"
              value={CouleurTexte}
              onChange={(e) => setCouleurTexte(e.target.value)}
              placeholder="#FFFFFF"
              className="flex-1 min-w-0 px-1 py-0.5 text-xs font-mono font-semibold text-primary uppercase focus:outline-none bg-transparent"
            />
          </div>
        </div>

        {/* Colonne Droite : Style et Aperçu centrés verticalement */}
        <div className="flex flex-wrap items-center gap-4 md:col-start-3 md:row-span-2 md:self-center">
          <div className="flex flex-col items-center gap-1 text-center">
            <span className="text-xs text-secondary font-medium poppins">Style</span>
            <div className="flex items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsBold((prev) => !prev)}
                title="Gras"
                className={`h-9 px-3.5 rounded-xl border text-sm font-black poppins transition-all duration-150 cursor-pointer flex items-center justify-center active:scale-95 ${
                  isBold
                    ? "bg-primary-500 text-white border-primary shadow-sm"
                    : "bg-primary text-primary border-light hover:bg-secondary/10"
                }`}
              >
                B
              </button>
              <button
                type="button"
                onClick={() => setIsItalic((prev) => !prev)}
                title="Italique"
                className={`h-9 px-3.5 rounded-xl border text-sm italic font-serif transition-all duration-150 cursor-pointer flex items-center justify-center active:scale-95 ${
                  isItalic
                    ? "bg-primary-500 text-white border-primary shadow-sm"
                    : "bg-primary text-primary border-light hover:bg-secondary/10"
                }`}
              >
                I
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center gap-1 text-center">
            <span className="text-xs text-secondary font-medium poppins">Aperçu</span>
            <div className="w-12 h-12 border border-light rounded-xl overflow-hidden shrink-0 shadow-sm bg-primary">
              <div
                className="flex flex-col justify-center items-center h-full w-full text-center relative transition-all p-1"
                style={{
                  backgroundColor: normalizeColorForInput(CouleurFond, "#2563eb"),
                  color: normalizeColorForInput(CouleurTexte, "#ffffff"),
                  fontWeight: isBold ? "700" : "400",
                  fontStyle: isItalic ? "italic" : "normal",
                }}
              >
                <span className="block text-xs leading-none font-semibold">14</span>
                <span className="block text-[9px] opacity-80 uppercase tracking-wider mt-0.5">Lun.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </CollapsibleCreateForm>
  );
};

const DayTypeSingleEditor = ({
  dayType,
  priorityNumber,
  isSelected,
  onSelect,
  onUpdate,
  onCheckDelete,
  onDelete,
  setError,
  canDelete,
  canEdit,
  registerSaveAction,
  calendarViews,
  isDragging,
  isDragOver,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: {
  dayType: DayType;
  priorityNumber: number;
  isSelected: boolean;
  onSelect: () => void;
  onUpdate?: (updated: DayType) => Promise<ApiOperationResult>;
  onCheckDelete?: (id: number | string) => Promise<{ checkRequired: boolean; message?: string }>;
  onDelete?: (id: number | string, count: number) => Promise<{ success: boolean; message?: string }>;
  setError: (msg: string | null) => void;
  canDelete: boolean;
  canEdit: boolean;
  registerSaveAction: (id: string, action: SaveAction | null) => void;
  calendarViews: CalendarConfig[];
  isDragging?: boolean;
  isDragOver?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
  onDragEnd?: () => void;
}) => {
  const [localType, setLocalType] = useState(dayType);

  useEffect(() => {
    setLocalType(dayType);
  }, [dayType]);

  const isDirty =
    localType.Libelle !== dayType.Libelle ||
    localType.CouleurFond !== dayType.CouleurFond ||
    localType.CouleurTexte !== dayType.CouleurTexte ||
    localType.isBold !== dayType.isBold ||
    localType.isItalic !== dayType.isItalic ||
    Number(localType.IdPlanningVue ?? 0) !== Number(dayType.IdPlanningVue ?? 0);

  const handleLabelChange = (value: string) => {
    setLocalType((prev) => ({ ...prev, Libelle: value }));
    setError(null);
  };

  const handleColorChange = (key: "CouleurFond" | "CouleurTexte", value: string) => {
    setLocalType((prev) => ({ ...prev, [key]: value }));
    setError(null);
  };

  const handleToggle = (key: "isBold" | "isItalic") => {
    setLocalType((prev) => ({ ...prev, [key]: !prev[key] }));
    setError(null);
  };

  const handleSave = async () => {
    if (!onUpdate) return;
    if (!dayType.isLocked && !localType.IdPlanningVue) {
      setError("Veuillez choisir une vue.");
      return;
    }
    try {
      const res = await onUpdate({
        ...localType,
        CouleurFond: normalizeColorForInput(localType.CouleurFond),
        CouleurTexte: normalizeColorForInput(localType.CouleurTexte),
      });
      if (res && !res.success) {
        setError(res?.message || "Erreur lors de la mise à jour.");
      }
    } catch (e: unknown) {
      setError(getErrorMessage(e, "Erreur lors de la mise à jour."));
    }
  };

  const handleDelete = async (count: number) => {
    if (!onDelete) return;
    try {
      const res = await onDelete(dayType.Code, count);
      if (res && !res.success) {
        setError(res?.message || "Erreur lors de la suppression.");
      }
    } catch (e: unknown) {
      setError(getErrorMessage(e, "Erreur lors de la suppression."));
    }
  };



  return (
    <div
      draggable={canEdit}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={`rounded-2xl transition-all duration-150 ${
        isDragging ? "opacity-40 scale-[0.99]" : ""
      } ${isDragOver ? "ring-2 ring-primary ring-offset-2" : ""}`}
    >
      <SelectableEntityRow
        actionId={`day-type-${dayType.Code}`}
        isSelected={isSelected}
        isDirty={isDirty}
        canEdit={canEdit}
        canDelete={canDelete}
        isLocked={Boolean(dayType.isLocked)}
        canView={dayType.viewDay}
        selectButtonLabel="Voir les jours"
        deleteModalTitle="Supprimer le type de jour ?"
        deleteModalDescription={
          <>
            Êtes-vous sûr de vouloir supprimer le type de jour{" "}
            <strong className="text-primary">{dayType.Libelle}</strong> ? Cette action est irréversible.
          </>
        }
        onSelect={onSelect}
        onCardClick={dayType.viewDay ? () => onSelect() : undefined}
        onSave={handleSave}
        onCheckDelete={onCheckDelete ? () => onCheckDelete(dayType.Code) : undefined}
        onDelete={handleDelete}
        setError={setError}
        registerSaveAction={registerSaveAction}
      >
        {/* Poignée de drag + badge de priorité */}
        <div
          title={canEdit ? "Glisser pour réorganiser la priorité" : "Priorité"}
          className={`flex flex-col items-center justify-center gap-1 pr-2 border-r border-ultra-light select-none shrink-0 self-stretch ${
            canEdit ? "cursor-grab active:cursor-grabbing text-secondary hover:text-primary" : "text-secondary/50"
          }`}
        >
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-secondary/15 text-primary poppins">
            #{priorityNumber}
          </span>
          {canEdit && (
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
              <path d="M7 4a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zm0 6a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zm0 6a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zm6-12a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zm0 6a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zm0 6a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
            </svg>
          )}
        </div>

        <div className="grid w-full min-w-0 flex-1 grid-cols-1 gap-x-4 gap-y-2.5 md:grid-cols-[minmax(0,220px)_minmax(0,200px)_auto] md:grid-rows-2">
          
          <div
            className={`flex w-full max-w-[200px] flex-col gap-1 md:col-start-1 ${
              dayType.isLocked ? "md:row-span-2" : "md:row-start-1"
            }`}
          >
            {dayType.isLocked && (
              <span
                className="w-fit inline-flex items-center gap-1 py-0.5 rounded text-[10px] font-medium bg-secondary/10 text-secondary"
                title="Ce libellé système ne peut pas être modifié"
              >
                <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                  />
                </svg>
                Type système
              </span>
            )}

            <div className={`flex flex-col gap-1 ${dayType.isLocked ? "flex-1 justify-center" : ""}`}>
              <label
                htmlFor={!dayType.isLocked ? `dayTypeLabelInput-${dayType.Code}` : undefined}
                className="flex items-center gap-1.5 text-xs text-secondary font-medium poppins"
              >
                Libellé
              </label>

              {dayType.isLocked ? (
                <div
                  className="flex items-center gap-2 py-1 text-xs font-semibold text-primary poppins cursor-not-allowed select-text"
                  title="Libellé système non modifiable"
                >
                  <span className="truncate">{localType.Libelle || "—"}</span>
                </div>
              ) : (
                <input
                  id={`dayTypeLabelInput-${dayType.Code}`}
                  type="text"
                  value={localType.Libelle || ""}
                  onChange={(e) => handleLabelChange(e.target.value)}
                  placeholder="Ex: Jour Férié..."
                  className={`w-full max-w-[200px] border border-default rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary transition-all duration-200 poppins text-xs bg-primary shadow-sm hover:shadow-md ${
                    !canEdit ? "cursor-not-allowed opacity-70" : "cursor-text"
                  }`}
                  disabled={!canEdit}
                />
              )}
            </div>
          </div>

          {!dayType.isLocked && (
            <div className="flex w-full max-w-[200px] flex-col gap-1 md:col-start-1 md:row-start-2">
              <label htmlFor={`dayTypeView-${dayType.Code}`} className="text-xs text-secondary font-medium poppins">
                Vue associée
              </label>
              <CustomSelectWithImage
                id={`dayTypeView-${dayType.Code}`}
                ariaLabel="Vue associée"
                options={getCalendarViewOptions(calendarViews)}
                value={localType.IdPlanningVue ?? ""}
                onChange={(value) =>
                  setLocalType((prev) => ({
                    ...prev,
                    IdPlanningVue: value ? Number(value) : null,
                  }))
                }
                placeholder="Choisir une vue"
                showImages
                illustrationImage={null}
                className="w-full max-w-[200px] border border-default rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary poppins text-xs bg-primary shadow-sm"
                disabled={!canEdit}
              />
            </div>
          )}

          {/* Colonne Milieu Haut : Couleur Fond */}
          <div className="flex w-full max-w-[180px] flex-col gap-1 md:col-start-2 md:row-start-1">
            <span className="text-xs text-secondary font-medium poppins">Couleur Fond</span>
            <div className="flex w-full max-w-[180px] items-center gap-1.5 bg-primary border border-default rounded-xl p-1 shadow-sm">
              <label
                htmlFor={`color-fond-${dayType.Code}`}
                className="w-6 h-6 rounded-lg border border-default cursor-pointer hover:scale-105 transition-transform shrink-0 shadow-sm"
                style={{ backgroundColor: normalizeColorForInput(localType.CouleurFond, "#1E40AF") }}
                title="Changer couleur de fond"
              />
              <input
                id={`color-fond-${dayType.Code}`}
                type="color"
                value={normalizeColorForInput(localType.CouleurFond)}
                onChange={(e) => handleColorChange("CouleurFond", e.target.value)}
                className="w-0 h-0 border-0 opacity-0 absolute pointer-events-none"
                disabled={!canEdit}
              />
              <input
                type="text"
                value={localType.CouleurFond || ""}
                onChange={(e) => handleColorChange("CouleurFond", e.target.value)}
                placeholder="#1E40AF"
                className="flex-1 min-w-0 px-1 py-0.5 text-xs font-mono font-semibold text-primary uppercase focus:outline-none bg-transparent"
                disabled={!canEdit}
              />
            </div>
          </div>

          {/* Colonne Milieu Bas : Couleur Texte (180px max) */}
          <div className="flex w-full max-w-[180px] flex-col gap-1 md:col-start-2 md:row-start-2">
            <span className="text-xs text-secondary font-medium poppins">Couleur Texte</span>
            <div className="flex w-full max-w-[180px] items-center gap-1.5 bg-primary border border-default rounded-xl p-1 shadow-sm">
              <label
                htmlFor={`color-texte-${dayType.Code}`}
                className="w-6 h-6 rounded-lg border border-default cursor-pointer hover:scale-105 transition-transform shrink-0 shadow-sm"
                style={{ backgroundColor: normalizeColorForInput(localType.CouleurTexte, "#FFFFFF") }}
                title="Changer couleur de texte"
              />
              <input
                id={`color-texte-${dayType.Code}`}
                type="color"
                value={normalizeColorForInput(localType.CouleurTexte, "#FFFFFF")}
                onChange={(e) => handleColorChange("CouleurTexte", e.target.value)}
                className="w-0 h-0 border-0 opacity-0 absolute pointer-events-none"
                disabled={!canEdit}
              />
              <input
                type="text"
                value={localType.CouleurTexte || ""}
                onChange={(e) => handleColorChange("CouleurTexte", e.target.value)}
                placeholder="#FFFFFF"
                className="flex-1 min-w-0 px-1 py-0.5 text-xs font-mono font-semibold text-primary uppercase focus:outline-none bg-transparent"
                disabled={!canEdit}
              />
            </div>
          </div>

          {/* Colonne Droite : Style et Aperçu centrés verticalement */}
          <div className="flex flex-wrap items-center gap-4 md:col-start-3 md:row-span-2 md:self-center">
            <div className="flex flex-col items-center gap-1 text-center">
              <span className="text-xs text-secondary font-medium poppins">Style</span>
              <div className="flex items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggle("isBold")}
                  title="Gras"
                  className={`${
                    !canEdit ? "opacity-50 cursor-not-allowed" : ""
                  } h-9 px-3.5 rounded-xl border text-sm font-black poppins transition-all duration-150 cursor-pointer flex items-center justify-center active:scale-95 ${
                    localType.isBold
                      ? "bg-primary-500 text-white border-primary shadow-sm"
                      : "bg-primary text-primary border-light hover:bg-secondary/10"
                  }`}
                  disabled={!canEdit}
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => handleToggle("isItalic")}
                  title="Italique"
                  className={`${
                    !canEdit ? "opacity-50 cursor-not-allowed" : ""
                  } h-9 px-3.5 rounded-xl border text-sm italic font-serif transition-all duration-150 cursor-pointer flex items-center justify-center active:scale-95 ${
                    localType.isItalic
                      ? "bg-primary-500 text-white border-primary shadow-sm"
                      : "bg-primary text-primary border-light hover:bg-secondary/10"
                  }`}
                  disabled={!canEdit}
                >
                  I
                </button>
              </div>
            </div>

            <div className="flex flex-col items-center gap-1 text-center">
              <span className="text-xs text-secondary font-medium poppins">Aperçu</span>
              <div className="w-12 h-12 border border-light rounded-xl overflow-hidden shrink-0 shadow-sm bg-primary">
                <div
                  className="flex flex-col justify-center items-center h-full w-full text-center relative transition-all p-1"
                  style={{
                    backgroundColor: normalizeColorForInput(localType.CouleurFond, "#1E40AF"),
                    color: normalizeColorForInput(localType.CouleurTexte, "#FFFFFF"),
                    fontWeight: localType.isBold ? "700" : "400",
                    fontStyle: localType.isItalic ? "italic" : "normal",
                  }}
                >
                  <span className="block text-xs leading-none font-semibold">14</span>
                  <span className="block text-[9px] opacity-80 uppercase tracking-wider mt-0.5">Lun.</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </SelectableEntityRow>
    </div>
  );
};

const NonWorkingDaysEditor = ({
  setting,
  dayTypesList,
  selectedDayTypeId,
  setSelectedDayTypeId,
  canEdit,
  canDelete,
  canAdd,
}: {
  setting: NonWorkingDatesSettings;
  dayTypesList?: DayType[];
  selectedDayTypeId: string | null;
  setSelectedDayTypeId: (id: string | null) => void;
  canEdit: boolean;
  canDelete: boolean;
  canAdd: boolean;
}) => {
  const isHolidayTypeSelected = String(selectedDayTypeId).toLowerCase() === "ferie";
  const [isOpen, setIsOpen] = useState(false);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [availableYearsState, setAvailableYearsState] = useState<number[]>([]);
  const [newDate, setNewDate] = useState<string>("");
  const [newTypeId, setNewTypeId] = useState<string>("");
  const [isAdding, setIsAdding] = useState(false);
  const [isLoadingYear, setIsLoadingYear] = useState(false);
  const [deletingDates, setDeletingDates] = useState<Record<string, boolean>>({});
  const [dateErrorMessage, setDateErrorMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const availableDayTypes = useMemo<DayType[]>(() => {
    if (dayTypesList && dayTypesList.length > 0) return dayTypesList;
    if (setting.dayTypes && setting.dayTypes.length > 0) return setting.dayTypes;
    return setting.dayTypesOptions || [];
  }, [dayTypesList, setting.dayTypes, setting.dayTypesOptions]);

  const selectableDayTypes = useMemo(
    () =>
      availableDayTypes.filter(
        (dayType) => getDayTypeId(dayType) === "nonTravaille" || !Boolean(dayType.isLocked)
      ),
    [availableDayTypes]
  );

  const extractTypeCode = useCallback((val: unknown): string => {
    if (val === null || val === undefined) return "";
    if (typeof val !== "object") return String(val);
    const raw = [
      "TypeJourCode",
      "typeJourCode",
      "IdTypeJour",
      "idTypeJour",
      "TypeJourId",
      "typeJourId",
      "IdType",
      "idType",
    ]
      .map((key) => Reflect.get(val, key))
      .find((value) => value !== null && value !== undefined) ?? "";
    return raw !== null && raw !== undefined ? String(raw) : "";
  }, []);

  const [pendingDeleteDate, setPendingDeleteDate] = useState<{
    dateKey: string;
    id: number | string;
    formattedDate: string;
  } | null>(null);

  const filterType = selectedDayTypeId || "all";

  useEffect(() => {
    if (selectedDayTypeId) {
      const isSelectable = selectableDayTypes.some(
        (dayType) => getDayTypeId(dayType) === String(selectedDayTypeId)
      );
      if (selectedDayTypeId !== "all" && isSelectable) {
        setNewTypeId(String(selectedDayTypeId));
      }
    }
  }, [selectedDayTypeId, selectableDayTypes]);

  const [editingDateKey, setEditingDateKey] = useState<string | null>(null);
  const [editDateValue, setEditDateValue] = useState<string>("");
  const [editTypeIdValue, setEditTypeIdValue] = useState<string>("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [pendingPastDateAction, setPendingPastDateAction] = useState<{
    type: "add" | "edit";
    dateStr: string;
    typeId: string;
    originalKey?: string;
    originalVal?: NonWorkingDateDisplay;
  } | null>(null);

  const settingRef = useRef(setting);
  useEffect(() => {
    settingRef.current = setting;
  }, [setting]);

  useEffect(() => {
    const fetchYears = settingRef.current.getAvailablesYearForNonWorkingDate || settingRef.current.fetchAvailableYears;
    if (typeof fetchYears === "function") {
      fetchYears()
        .then((res: number[] | ApiOperationResult<number[]>) => {
          if (Array.isArray(res)) {
            setAvailableYearsState(res);
          } else if (res && res.success && Array.isArray(res.data)) {
            setAvailableYearsState(res.data);
          }
        })
        .catch(() => {});
    }
  }, []);

  const availableYears: number[] = useMemo(() => {
    if (availableYearsState.length > 0) return availableYearsState;
    if (setting.availableYears && setting.availableYears.length > 0) {
      return setting.availableYears;
    }
    const currentYear = new Date().getFullYear();
    return [currentYear - 1, currentYear, currentYear + 1];
  }, [availableYearsState, setting.availableYears]);

  useEffect(() => {
    if (!selectedDayTypeId) return;

    const currentSetting = settingRef.current;
    const fetchDays = currentSetting.fetchNonWorkingDays || currentSetting.fetchNonWorkingDates;

    if (typeof fetchDays === "function") {
      setIsLoadingYear(true);
      setError(null);

      fetchDays([selectedYear], filterType === "all" ? undefined : filterType)
        .then((res: ApiOperationResult) => {
          if (res && !res.success && res.message) {
            setError(res.message);
          }
        })
        .catch((err: unknown) => {
          setError(getErrorMessage(err, "Erreur lors de la récupération des jours."));
        })
        .finally(() => {
          setIsLoadingYear(false);
        });
    }
  }, [selectedDayTypeId, selectedYear, filterType]);

  const filteredDates = useMemo((): Array<[string, NonWorkingDateDisplay, boolean]> => {
    const dates = setting.nonWorkingDates || {};
    const normalizedFilter = String(filterType).trim().toLowerCase();

    const filteredEntries = Object.entries(dates).reduce<Array<[string, NonWorkingDateDisplay, boolean]>>(
      (entries, [dateKey, val]) => {
        const year = new Date(dateKey).getFullYear();
        const matchYear = year === Number(selectedYear);
        if (!matchYear) return entries;

        const rawTypeCode = extractTypeCode(val);
        const effectiveTypeCode =
          rawTypeCode || (filterType !== "all" ? String(filterType) : "");

        const matchType =
          normalizedFilter === "all" ||
          effectiveTypeCode.trim().toLowerCase() === normalizedFilter ||
          (normalizedFilter === "ferie" && isHoliday(new Date(dateKey)));

        if (matchType) {
          const normalizedVal: NonWorkingDateDisplay = {
            ...val,
            TypeJourCode: effectiveTypeCode,
          };
          entries.push([dateKey, normalizedVal, false]);
        }
        return entries;
      },
      []
    );

    if (normalizedFilter === "ferie") {
      const existingDateKeys = new Set(filteredEntries.map(([dateKey]) => dateKey));
      for (let month = 0; month < 12; month += 1) {
        const daysInMonth = new Date(Number(selectedYear), month + 1, 0).getDate();
        for (let day = 1; day <= daysInMonth; day += 1) {
          const holidayDate = new Date(Number(selectedYear), month, day);
          const dateKey = format(holidayDate, "yyyy-MM-dd");
          if (isHoliday(holidayDate) && !existingDateKeys.has(dateKey)) {
            filteredEntries.push([dateKey, { TypeJourCode: "ferie" }, true]);
          }
        }
      }
    }

    return filteredEntries.sort(([dateA], [dateB]) => dateA.localeCompare(dateB));
  }, [setting.nonWorkingDates, selectedYear, filterType, extractTypeCode]);

  const resetForm = () => {
    setNewDate("");
    setDateErrorMessage(null);
  };

  const executeAddDate = async (dateStr: string, typeId: string) => {
    if (!canAdd) return;
    const formattedInputDate = format(new Date(dateStr), "yyyy-MM-dd");

    setDateErrorMessage(null);
    setError(null);
    setIsAdding(true);

    const parsedDate = new Date(dateStr).getTime();

    try {
      if (setting.addNonWorkingDatesToPlanning) {
        const response = await setting.addNonWorkingDatesToPlanning(parsedDate, typeId);
        if (response && response.success && response.data) {
          setting.setNonWorkingDates((prev) => {
            const updated = {
              ...prev,
              [formattedInputDate]: {
                Id: Number(response.data),
                TypeJourCode: typeId,
              },
            };

            const sortedKeys = Object.keys(updated).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

            return sortedKeys.reduce<Record<string, NonWorkingDate>>((acc, key) => {
              acc[key] = updated[key];
              return acc;
            }, {});
          });
          setAvailableYearsState((prev) => {
            const yearToAdd = new Date(dateStr).getFullYear();
            if (!prev.includes(yearToAdd)) {
              return [...prev, yearToAdd].sort((a, b) => a - b);
            }
            return prev;
          });
          resetForm();
          setIsOpen(false);
        } else {
          setError(response?.message || "Erreur lors de l'ajout de la date.");
        }
      }
    } catch (error: unknown) {
      setError(getErrorMessage(error, "Erreur réseau lors de l'ajout de la date."));
    } finally {
      setIsAdding(false);
    }
  };

  const resolvedNewTypeId = useMemo(() => {
    if (newTypeId && selectableDayTypes.some((dayType) => getDayTypeId(dayType) === String(newTypeId))) {
      return String(newTypeId);
    }
    if (
      selectedDayTypeId &&
      selectedDayTypeId !== "all" &&
      selectableDayTypes.some((dayType) => getDayTypeId(dayType) === String(selectedDayTypeId))
    ) {
      return String(selectedDayTypeId);
    }
    return selectableDayTypes[0] ? getDayTypeId(selectableDayTypes[0]) : "";
  }, [newTypeId, selectedDayTypeId, selectableDayTypes]);

  const handleAddDate = async () => {
    if (!canAdd) return;

    if (!newDate) {
      setDateErrorMessage("Veuillez choisir une date.");
      return;
    }

    if (!resolvedNewTypeId) {
      setDateErrorMessage("Veuillez choisir un type de jour.");
      return;
    }

    const formattedInputDate = format(new Date(newDate), "yyyy-MM-dd");

    if (setting.nonWorkingDates && setting.nonWorkingDates[formattedInputDate]) {
      setDateErrorMessage(
        `Un jour non travaillé existe déjà à cette date (${
          availableDayTypes.find(
            (dayType) =>
              getDayTypeId(dayType) === String(setting.nonWorkingDates[formattedInputDate].TypeJourCode)
          )?.Libelle || "Inconnu"
        }).`
      );
      return;
    }

    const inputDateStart = startOfDay(new Date(newDate));
    const todayStart = startOfDay(new Date());

    if (isBefore(inputDateStart, todayStart)) {
      setPendingPastDateAction({
        type: "add",
        dateStr: newDate,
        typeId: resolvedNewTypeId,
      });
      return;
    }

    await executeAddDate(newDate, resolvedNewTypeId);
  };

  const handleStartEdit = (dateKey: string, currentVal: NonWorkingDateDisplay) => {
    if (!canEdit) return;

    const itemObj = typeof currentVal === "object" ? currentVal : { TypeJourCode: currentVal };
    setEditingDateKey(dateKey);
    setEditDateValue(dateKey);

    const isSelectedDayTypeAllowed =
      selectedDayTypeId &&
      selectedDayTypeId !== "all" &&
      selectableDayTypes.some((dayType) => getDayTypeId(dayType) === String(selectedDayTypeId));

    const initialTypeId =
      itemObj.TypeJourCode ??
      (isSelectedDayTypeAllowed ? selectedDayTypeId : null) ??
      (selectableDayTypes[0] ? getDayTypeId(selectableDayTypes[0]) : null) ??
      "";
    setEditTypeIdValue(String(initialTypeId));
    setError(null);
  };

  const handleCancelEdit = () => {
    setEditingDateKey(null);
    setEditDateValue("");
    setEditTypeIdValue("");
  };

  const executeSaveEdit = async (
    originalDateKey: string,
    originalVal: NonWorkingDateDisplay,
    newDateValueStr: string,
    newTypeIdStr: string
  ) => {
    if (!canEdit) return;

    const formattedNewDate = format(new Date(newDateValueStr), "yyyy-MM-dd");
    const dateId = originalVal.Id ?? originalVal.id;
    if (dateId === undefined) {
      setError("L'identifiant de cette date non travaillée est manquant.");
      return;
    }

    setIsSavingEdit(true);
    setError(null);

    try {
      if (setting.updateNonWorkingDate) {
        const response = await setting.updateNonWorkingDate({
          id: dateId,
          date: new Date(newDateValueStr),
          typeJourCode: newTypeIdStr,
        });

        if (!response || !response.success) {
          setError(response?.message || "Erreur lors de la modification du jour.");
          setIsSavingEdit(false);
          return;
        }
      }

      setting.setNonWorkingDates((prev) => {
        const updated = { ...prev };
        delete updated[originalDateKey];

        updated[formattedNewDate] = {
          Id: dateId,
          TypeJourCode: newTypeIdStr,
        };

        const sortedKeys = Object.keys(updated).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

        return sortedKeys.reduce<Record<string, NonWorkingDate>>((acc, key) => {
          acc[key] = updated[key];
          return acc;
        }, {});
      });

      handleCancelEdit();
    } catch (error: unknown) {
      setError(getErrorMessage(error, "Erreur lors de la mise à jour du jour."));
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleSaveEdit = async (originalDateKey: string, originalVal: NonWorkingDateDisplay) => {
    if (!editDateValue || !editTypeIdValue || !canEdit) return;

    const formattedNewDate = format(new Date(editDateValue), "yyyy-MM-dd");

    if (formattedNewDate !== originalDateKey && setting.nonWorkingDates?.[formattedNewDate]) {
      setError(
        `Un jour non travaillé existe déjà à cette date (${
          availableDayTypes.find(
            (dayType) =>
              getDayTypeId(dayType) === String(setting.nonWorkingDates[formattedNewDate].TypeJourCode)
          )?.Libelle || "Inconnu"
        }).`
      );
      return;
    }

    const inputDateStart = startOfDay(new Date(editDateValue));
    const todayStart = startOfDay(new Date());

    if (isBefore(inputDateStart, todayStart)) {
      setPendingPastDateAction({
        type: "edit",
        dateStr: editDateValue,
        typeId: editTypeIdValue,
        originalKey: originalDateKey,
        originalVal: originalVal,
      });
      return;
    }

    await executeSaveEdit(originalDateKey, originalVal, editDateValue, editTypeIdValue);
  };

  const executeDeleteDate = async (dateKey: string, dateId: number | string) => {
    if (!canDelete) return;

    setDeletingDates((prev) => ({ ...prev, [dateKey]: true }));
    setError(null);

    try {
      if (setting.removeNonWorkingDatesFromPlanning) {
        const response = await setting.removeNonWorkingDatesFromPlanning(dateId);
        if (response && response.success) {
          setting.setNonWorkingDates((prev) => {
            const newDates = { ...prev };
            delete newDates[dateKey];
            return newDates;
          });
        } else {
          setError(response?.message || "Erreur lors de la suppression.");
        }
      } else {
        setting.setNonWorkingDates((prev) => {
          const newDates = { ...prev };
          delete newDates[dateKey];
          return newDates;
        });
      }
    } catch (error: unknown) {
      setError(getErrorMessage(error, "Erreur lors de la suppression."));
    } finally {
      setDeletingDates((prev) => {
        const next = { ...prev };
        delete next[dateKey];
        return next;
      });
    }
  };

  const getDayTypeColor = (typeCode: string) => {
    const dt = availableDayTypes.find((item) => getDayTypeId(item) === String(typeCode));
    return normalizeColorForInput(dt?.CouleurFond, "#2563eb");
  };

  if (!selectedDayTypeId) {
    return (
      <EmptySelectionPlaceholder
        icon={
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.8}
              d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
            />
          </svg>
        }
        title="Aucun type de jour sélectionné"
        actionLabel="Voir les jours"
        targetDescription="un type de jour"
      />
    );
  }

  return (
    <div className="flex flex-col gap-4 w-full h-full min-h-0 relative">
      <h4 className="text-sm font-semibold text-primary pb-2 border-b border-ultra-light">Jours enregistrés</h4>

      {pendingDeleteDate && (
        <div className="absolute inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 rounded-xl">
          <div className="bg-primary p-5 rounded-2xl shadow-xl max-w-sm w-full space-y-4 border border-light animate-in fade-in zoom-in-95 duration-150 text-left">
            <div className="flex items-center gap-3 text-red-600">
              <svg className="w-6 h-6 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                />
              </svg>
              <h5 className="font-semibold text-sm text-primary poppins">Supprimer ce jour ?</h5>
            </div>
            <p className="text-xs text-secondary leading-relaxed poppins">
              Êtes-vous sûr de vouloir supprimer la date du{" "}
              <strong className="text-primary">{pendingDeleteDate.formattedDate}</strong> ?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                className="px-3.5 py-1.5 rounded-xl border border-light text-xs font-semibold text-secondary hover:bg-secondary/10 transition-colors cursor-pointer poppins"
                onClick={() => setPendingDeleteDate(null)}
              >
                Annuler
              </button>
              <button
                type="button"
                className="px-3.5 py-1.5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer poppins"
                onClick={async () => {
                  const target = pendingDeleteDate;
                  setPendingDeleteDate(null);
                  await executeDeleteDate(target.dateKey, target.id);
                }}
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingPastDateAction && (
        <div className="absolute inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 rounded-xl">
          <div className="bg-primary p-5 rounded-2xl shadow-xl max-w-sm w-full space-y-4 border border-light animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-amber-600">
              <svg className="w-6 h-6 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <h5 className="font-semibold text-sm text-primary">Date antérieure détectée</h5>
            </div>
            <p className="text-xs text-secondary leading-relaxed">
              La date choisie (<strong>{format(new Date(pendingPastDateAction.dateStr), "dd/MM/yyyy")}</strong>) est
              antérieure à aujourd&apos;hui. Souhaitez-vous vraiment continuer ?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                className="px-3.5 py-1.5 rounded-xl border border-light text-xs font-semibold text-secondary hover:bg-secondary/10 transition-colors cursor-pointer"
                onClick={() => setPendingPastDateAction(null)}
              >
                Non
              </button>
              <button
                type="button"
                className="px-3.5 py-1.5 rounded-xl bg-primary-500 text-white text-xs font-semibold hover:bg-primary-500-600 shadow-sm transition-colors cursor-pointer"
                onClick={async () => {
                  const action = pendingPastDateAction;
                  setPendingPastDateAction(null);
                  if (action.type === "add") {
                    await executeAddDate(action.dateStr, action.typeId);
                  } else if (action.type === "edit" && action.originalKey && action.originalVal) {
                    await executeSaveEdit(action.originalKey, action.originalVal, action.dateStr, action.typeId);
                  }
                }}
              >
                Oui, confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 bg-primary p-3 rounded-xl border border-light shadow-sm">
        <div className="flex items-center gap-2 ml-auto">
          <span className="text-xs font-semibold text-secondary whitespace-nowrap">Année :</span>
          <select
            id="year-select"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            disabled={isLoadingYear}
            className="border border-default rounded-xl px-3 py-1.5 text-xs bg-primary font-medium focus:outline-none focus:ring-2 focus:ring-primary shadow-sm disabled:opacity-50"
          >
            {availableYears.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>
      </div>

      {canAdd && !isHolidayTypeSelected &&
        (!isOpen ? (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setDateErrorMessage(null);
              setIsOpen(true);
            }}
            className="w-full py-2.5 px-3 rounded-xl border-2 border-dashed border-primary/40 bg-primary-500/5 hover:bg-primary-500/10 text-primary font-medium text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm shrink-0"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
            Ajouter une date
          </button>
        ) : (
          <div className="p-3 rounded-xl border-2 border-dashed border-primary/40 bg-primary-500/5 flex flex-col gap-2.5 shadow-sm shrink-0">
            <div className="flex items-center justify-between pb-1 border-b border-primary/20">
              <h5 className="text-xs font-semibold text-primary">Nouveau jour</h5>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setIsOpen(false);
                }}
                className="text-secondary hover:text-primary transition-colors p-0.5 cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="date"
                value={newDate}
                onChange={(e) => {
                  setNewDate(e.target.value);
                  if (dateErrorMessage) setDateErrorMessage(null);
                }}
                className="border border-default rounded-lg px-2.5 py-1.5 text-xs bg-primary shadow-sm flex-1 focus:ring-2 focus:ring-primary focus:outline-none"
              />

              <select
                value={resolvedNewTypeId}
                onChange={(e) => setNewTypeId(e.target.value)}
                className="border border-default rounded-lg px-2.5 py-1.5 text-xs bg-primary shadow-sm flex-1 focus:ring-2 focus:ring-primary focus:outline-none truncate"
              >
                {selectableDayTypes.length === 0 && (
                  <option value="">Aucun type de jour disponible</option>
                )}
                {selectableDayTypes.map((dt) => (
                  <option key={getDayTypeId(dt)} value={getDayTypeId(dt)}>
                    {dt.Libelle}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleAddDate}
                disabled={isAdding}
                className="px-3 py-1.5 cursor-pointer bg-primary-500 text-white rounded-lg font-medium text-xs shadow-md hover:shadow-lg flex items-center justify-center gap-1 shrink-0 disabled:opacity-50 min-w-[70px]"
              >
                {isAdding ? (
                  <svg className="animate-spin w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                ) : (
                  "Valider"
                )}
              </button>
            </div>

            {dateErrorMessage && <p className="text-[11px] text-red-500 font-medium">{dateErrorMessage}</p>}
            {error && <p className="text-[11px] text-red-500 font-medium">{error}</p>}
          </div>
        ))}

      <div className="bg-primary/60 rounded-xl p-3 min-h-[160px] relative flex-1 min-h-0 border border-light overflow-y-auto">
        {isLoadingYear ? (
          <div className="py-8">
            <Loader size="md" message={`Chargement...`} />
          </div>
        ) : (
          <div className="space-y-2">
            {filteredDates.length > 0 ? (
              filteredDates.map(([dateKey, val, isAutomaticHoliday]) => {
                const itemObj = typeof val === "object" ? val : { id: val, TypeJourCode: selectedDayTypeId };
                const isEditingThisDate = editingDateKey === dateKey;
                const hasEditTypeOption = selectableDayTypes.some(
                  (dayType) => getDayTypeId(dayType) === String(editTypeIdValue)
                );

                if (isEditingThisDate) {
                  return (
                    <div
                      key={dateKey}
                      className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between bg-primary-500/10 rounded-xl p-2.5 shadow-sm border border-primary/30 gap-2"
                    >
                      <div className="flex flex-1 items-center gap-2">
                        <input
                          type="date"
                          value={editDateValue}
                          disabled={isSavingEdit}
                          onChange={(e) => setEditDateValue(e.target.value)}
                          className="border border-default rounded-lg px-2 py-1 text-xs bg-primary shadow-sm flex-1 focus:ring-2 focus:ring-primary focus:outline-none disabled:opacity-50"
                        />

                        <select
                          value={editTypeIdValue}
                          disabled={isSavingEdit}
                          onChange={(e) => setEditTypeIdValue(e.target.value)}
                          className="border border-default rounded-lg px-2 py-1 text-xs bg-primary shadow-sm flex-1 focus:ring-2 focus:ring-primary focus:outline-none truncate disabled:opacity-50"
                        >
                          {editTypeIdValue && !hasEditTypeOption && (
                            <option value={editTypeIdValue}>Type actuel ({editTypeIdValue})</option>
                          )}
                          {selectableDayTypes.map((dt) => (
                            <option key={getDayTypeId(dt)} value={getDayTypeId(dt)}>
                              {dt.Libelle}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 justify-end">
                        <button
                          type="button"
                          disabled={isSavingEdit}
                          onClick={() => handleSaveEdit(dateKey, val)}
                          title="Enregistrer"
                          className="text-white bg-primary-500 p-1.5 rounded-lg transition-all disabled:opacity-50 cursor-pointer shadow-xs"
                        >
                          {isSavingEdit ? (
                            <svg className="animate-spin w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                              <path
                                className="opacity-75"
                                fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                              />
                            </svg>
                          ) : (
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isSavingEdit}
                          onClick={handleCancelEdit}
                          title="Annuler"
                          className="text-secondary bg-primary p-1.5 rounded-lg border border-light transition-all cursor-pointer shadow-xs hover:bg-secondary/10 disabled:opacity-50"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  );
                }

                const dateObj = new Date(dateKey);
                const isDeletingThisDate = Boolean(deletingDates[dateKey]);
                const currentTypeColor = getDayTypeColor(itemObj.TypeJourCode);
                const currentTypeObj = availableDayTypes.find(
                  (dt) => getDayTypeId(dt) === String(itemObj.TypeJourCode)
                );
                const formattedDateStr = format(dateObj, "dd/MM/yyyy");

                return (
                  <div
                    key={dateKey}
                    className="flex items-center justify-between bg-primary rounded-lg p-2.5 shadow-sm border border-light hover:shadow-md transition-all group"
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-3 h-3 rounded-full shrink-0 shadow-sm"
                        style={{ backgroundColor: currentTypeColor }}
                        title={currentTypeObj?.Libelle || `Type ID: ${itemObj.TypeJourCode}`}
                      />
                      <span className="text-xs font-medium text-primary">{formattedDateStr}</span>
                      {isAutomaticHoliday ? (
                        <span className="text-[10px] text-secondary/70 bg-secondary px-2 py-0.5 rounded-full border border-ultra-light">
                          Jour férié
                        </span>
                      ) : (
                        currentTypeObj && (
                          <span className="text-[10px] text-secondary/70 bg-secondary px-2 py-0.5 rounded-full border border-ultra-light">
                            {currentTypeObj.Libelle}
                          </span>
                        )
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {canEdit && !isAutomaticHoliday && (
                        <button
                          type="button"
                          className={
                            "text-secondary hover:text-primary p-1 rounded transition-all cursor-pointer" +
                            (isDeletingThisDate || !canEdit ? " disabled" : "")
                          }
                          title="Modifier le jour (date et type)"
                          onClick={() => handleStartEdit(dateKey, val)}
                          disabled={isDeletingThisDate || !canEdit}
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                            />
                          </svg>
                        </button>
                      )}

                      {canDelete && !isAutomaticHoliday && (
                        <button
                          type="button"
                          className={
                            "text-red-400 hover:text-red-600 p-1 rounded transition-all cursor-pointer disabled:opacity-50" +
                            (isDeletingThisDate || !canDelete ? " disabled" : "")
                          }
                          disabled={isDeletingThisDate || !canDelete}
                          title="Supprimer"
                          onClick={() => {
                            const id = itemObj.Id ?? itemObj.id;
                            if (id === undefined) {
                              setError("L'identifiant de cette date non travaillée est manquant.");
                              return;
                            }
                            setPendingDeleteDate({
                              dateKey,
                              id,
                              formattedDate: formattedDateStr,
                            });
                          }}
                        >
                          {isDeletingThisDate ? (
                            <svg className="animate-spin w-3.5 h-3.5 text-red-500" fill="none" viewBox="0 0 24 24">
                              <circle
                                className="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="currentColor"
                                strokeWidth="4"
                              ></circle>
                              <path
                                className="opacity-75"
                                fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                              ></path>
                            </svg>
                          ) : (
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                              />
                            </svg>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-secondary italic text-center py-4">
                Aucun jour configuré pour cette sélection en {selectedYear}.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const DaysManagementCategoryContent: React.FC<{
  categoryObj: DayManagementCategory;
  selectedDayTypeId: string | null;
  setSelectedDayTypeId: (id: string | null) => void;
  setApiError: (err: string | null) => void;
  registerSaveAction: (id: string, action: SaveAction | null) => void;
}> = ({
  categoryObj,
  selectedDayTypeId,
  setSelectedDayTypeId,
  setApiError,
  registerSaveAction,
}) => {

  const dayTypeSetting = categoryObj.items.find(
    (item): item is DayTypeSettings => item.type === "day-type-settings"
  );
  const nonWorkingSetting = categoryObj.items.find(
    (item): item is NonWorkingDatesSettings => item.type === "custom-non-working-dates"
  );

 const [calendarViews, setCalendarViews] = useState<CalendarConfig[]>([]);
  const [viewsLoaded, setViewsLoaded] = useState(false);
  const [isLoadingDayTypes, setIsLoadingDayTypes] = useState(true);
  const [activeViewId, setActiveViewId] = useState<number | null>(null);
  const dayTypeSettingRef = useRef<DayTypeSettings | undefined>(dayTypeSetting);
  useEffect(() => {
    dayTypeSettingRef.current = dayTypeSetting;
  }, [dayTypeSetting]);


  
  const activeViewLabel = useMemo(() => {
    const found = calendarViews.find(
      (v) => Number(v.IdPlanningVue) === Number(activeViewId)
    );
    return found?.LibellePlanningVue;
  }, [calendarViews, activeViewId]);

  // État local ordonné pour le drag & drop des priorités
  const [orderedDayTypes, setOrderedDayTypes] = useState<DayType[]>([]);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isSavingPriority, setIsSavingPriority] = useState(false);

  // Référence de l'élément attrapé pour le verrouillage/déverrouillage API
  const lockedDragItemRef = useRef<DayType | null>(null);

  // Refs pour l'auto-scroll près des bords haut/bas
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollAnimFrameRef = useRef<number | null>(null);
  const scrollSpeedRef = useRef<number>(0);

  // Tri systématique par priorité croissante
  const sortedDayTypes = useMemo(() => {
    const incoming: DayType[] = dayTypeSetting?.dayTypes || [];
    return [...incoming].sort((a, b) => {
      const priority = (dayType: DayType) =>
        Number(
          dayType.priorite ??
            Reflect.get(dayType, "Priorite") ??
            Reflect.get(dayType, "Ordre") ??
            Reflect.get(dayType, "priority") ??
            Number.MAX_SAFE_INTEGER
        );
      const pA = priority(a);
      const pB = priority(b);
      return pA - pB;
    });
  }, [dayTypeSetting?.dayTypes]);

  useEffect(() => {
    setOrderedDayTypes(sortedDayTypes);
  }, [sortedDayTypes]);

  const stopAutoScroll = useCallback(() => {
    scrollSpeedRef.current = 0;
    if (scrollAnimFrameRef.current !== null) {
      cancelAnimationFrame(scrollAnimFrameRef.current);
      scrollAnimFrameRef.current = null;
    }
  }, []);

  const startAutoScrollLoop = useCallback(() => {
    if (scrollAnimFrameRef.current !== null) return;
    const step = () => {
      if (scrollContainerRef.current && scrollSpeedRef.current !== 0) {
        scrollContainerRef.current.scrollTop += scrollSpeedRef.current;
        scrollAnimFrameRef.current = requestAnimationFrame(step);
      } else {
        scrollAnimFrameRef.current = null;
      }
    };
    scrollAnimFrameRef.current = requestAnimationFrame(step);
  }, []);

  const notifyLockState = useCallback(
    async (dayType: DayType, locked: boolean) => {
      try {
        if (typeof dayTypeSetting?.onLockDayType === "function") {
          await dayTypeSetting.onLockDayType(dayType.Code, locked, Boolean(dayType.isLocked));
        } else if (typeof dayTypeSetting?.onSetDayTypeLock === "function") {
          await dayTypeSetting.onSetDayTypeLock({
            id: dayType.Code,
            isLocked: locked,
            isSystem: Boolean(dayType.isLocked),
          });
        }
      } catch (err: unknown) {
        setApiError(getErrorMessage(err, "Erreur lors de la mise à jour du verrouillage."));
      }
    },
    [dayTypeSetting, setApiError]
  );

  useEffect(() => {
    return () => {
      stopAutoScroll();
      if (lockedDragItemRef.current) {
        notifyLockState(lockedDragItemRef.current, false);
        lockedDragItemRef.current = null;
      }
    };
  }, [stopAutoScroll, notifyLockState]);

  const handleContainerDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = scrollContainerRef.current;
    if (!container || draggedIndex === null) return;

    const rect = container.getBoundingClientRect();
    const edgeThreshold = 60;
    const maxSpeed = 12;

    if (e.clientY - rect.top < edgeThreshold) {
      const ratio = 1 - Math.max(0, e.clientY - rect.top) / edgeThreshold;
      scrollSpeedRef.current = -Math.ceil(ratio * maxSpeed);
      startAutoScrollLoop();
    } else if (rect.bottom - e.clientY < edgeThreshold) {
      const ratio = 1 - Math.max(0, rect.bottom - e.clientY) / edgeThreshold;
      scrollSpeedRef.current = Math.ceil(ratio * maxSpeed);
      startAutoScrollLoop();
    } else {
      stopAutoScroll();
    }
  };

  const handleDropReorder = async (targetIndex: number) => {
    stopAutoScroll();
    const sourceIndex = draggedIndex;
    setDraggedIndex(null);
    setDragOverIndex(null);

    if (lockedDragItemRef.current) {
      const itemToUnlock = lockedDragItemRef.current;
      lockedDragItemRef.current = null;
      await notifyLockState(itemToUnlock, false);
    }

    if (sourceIndex === null || sourceIndex === targetIndex) return;

    const previousList = [...orderedDayTypes];
    const updatedList = [...orderedDayTypes];
    const [movedItem] = updatedList.splice(sourceIndex, 1);
    updatedList.splice(targetIndex, 0, movedItem);

    const reindexedList = updatedList.map((dt, idx) => ({
      ...dt,
      priorite: idx + 1,
      isSystem: Boolean(dt.isLocked),
    }));

    setOrderedDayTypes(reindexedList);

    if (!dayTypeSetting?.canEdit) return;
    setIsSavingPriority(true);
    setApiError(null);

    try {
      if (typeof dayTypeSetting?.onReorderDayTypes === "function") {
        const res = await dayTypeSetting.onReorderDayTypes(reindexedList, activeViewId);
        if (res && !res.success) {
          setOrderedDayTypes(previousList);
          setApiError(res.message || "Erreur lors de la mise à jour des priorités.");
        }
      }
    } catch (err: unknown) {
      setOrderedDayTypes(previousList);
      setApiError(getErrorMessage(err, "Erreur lors de la mise à jour des priorités."));
    } finally {
      setIsSavingPriority(false);
    }
  };

  

  useEffect(() => {
    const loadViewsFn = dayTypeSettingRef.current?.fetchCalendarViews;
    if (typeof loadViewsFn !== "function") {
      // Fallback si la fonction n'est pas fournie
      const fallbackViews: CalendarConfig[] = dayTypeSettingRef.current?.calendarViews || [];
      if (fallbackViews.length > 0) {
        setCalendarViews(fallbackViews);
        const preferredId = Number(dayTypeSettingRef.current?.currentViewId);
        const validId =
          preferredId > 0 && fallbackViews.some((v) => Number(v.IdPlanningVue) === preferredId)
            ? preferredId
            : Number(fallbackViews[0].IdPlanningVue);
        setActiveViewId(validId);
        setViewsLoaded(true);
      }
      setIsLoadingDayTypes(false);
      return;
    }

    let isMounted = true;
    setViewsLoaded(false);
    setApiError(null);

    Promise.resolve(loadViewsFn())
      .then((res: ApiOperationResult<CalendarConfig[]> | CalendarConfig[]) => {
        if (!isMounted) return;

        // S'adapte si loadConfigs() renvoie soit un tableau direct, soit { success: true, data: [...] }
        const isSuccess = Array.isArray(res) ? res.length > 0 : Boolean(res?.success);
        const views: CalendarConfig[] = Array.isArray(res)
          ? res
          : Array.isArray(res?.data)
            ? res.data
            : dayTypeSettingRef.current?.calendarViews || [];

        if (!isSuccess || views.length === 0) {
          const message = Array.isArray(res) ? undefined : res.message;
          setApiError(message || "Impossible de charger les vues du planning.");
          return; // viewsLoaded reste false -> fetchDayTypes ne sera JAMAIS appelé
        }

        setCalendarViews(views);

        const preferredId = Number(dayTypeSettingRef.current?.currentViewId);
        const existsInViews =
          preferredId > 0 && views.some((v) => Number(v.IdPlanningVue) === preferredId);

        setActiveViewId(existsInViews ? preferredId : Number(views[0].IdPlanningVue));
        setViewsLoaded(true);
      })
      .catch((err: unknown) => {
        if (isMounted) {
          setApiError(getErrorMessage(err, "Erreur lors du chargement des vues."));
        }
      })

    return () => {
      isMounted = false;
    };
  }, [setApiError]);

  // ÉTAPE 2 : Ne s'exécute QUE si viewsLoaded === true ET activeViewId est un vrai ID (> 0)
  useEffect(() => {
    if (!viewsLoaded || !activeViewId || activeViewId <= 0) return;

    const fetchFn = dayTypeSettingRef.current?.fetchDayTypes;
    if (typeof fetchFn !== "function") return;

    let isMounted = true;
    setIsLoadingDayTypes(true);
    setApiError(null);

    Promise.resolve(fetchFn(activeViewId))
      .catch((err: unknown) => {
        if (isMounted) {
          setApiError(getErrorMessage(err, "Erreur lors du chargement des types de jours."));
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingDayTypes(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [viewsLoaded, activeViewId, setApiError]);

  return (
    <MasterDetailSplitLayout
      leftTitle="Types de jours"
      leftContent={
        <div className="flex flex-col h-full min-h-0 gap-3">
          {/* Sélecteur de la vue chargée */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-primary p-3 rounded-xl border border-light shadow-sm">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs text-secondary font-medium poppins whitespace-nowrap">
                Vue chargée :
              </span>
              <CustomSelectWithImage
                id="loaded-view-select"
                ariaLabel="Vue chargée"
                options={getCalendarViewOptions(calendarViews)}
                value={activeViewId ?? ""}
                disabled={isLoadingDayTypes}
                onChange={(value) => {
                  const nextId = value ? Number(value) : null;
                  setActiveViewId(nextId);
                  setSelectedDayTypeId(null);
                }}
                placeholder="Choisir une vue"
                showImages
                illustrationImage={null}
                className="w-[200px] border border-default rounded-xl px-3 py-1.5 text-xs bg-primary font-medium focus:outline-none focus:ring-2 focus:ring-primary shadow-sm disabled:opacity-50"
              />
            </div>   
          </div>

          {/* Zone fixe en haut (hors scroll) */}
          {dayTypeSetting && dayTypeSetting.canAdd && (
            <div className="shrink-0">
              <NewDayTypeForm
                onAdd={dayTypeSetting.onAddDayType}
                setError={setApiError}
                calendarViews={calendarViews}
                currentViewId={activeViewId}
              />
            </div>
          )}

          {/* Indicateur de sauvegarde des priorités */}
          {isSavingPriority && (
            <div className="flex items-center gap-2 text-xs text-primary font-medium px-2">
              <svg className="animate-spin w-3.5 h-3.5" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              <span>Mise à jour des priorités...</span>
            </div>
          )}

          {/* Zone scrollable contenant la liste avec auto-scroll au drag */}
          <div
            ref={scrollContainerRef}
            onDragOver={handleContainerDragOver}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                stopAutoScroll();
              }
            }}
            onDrop={stopAutoScroll}
            className="flex-1 min-h-0 overflow-y-auto pr-1"
          >
            {isLoadingDayTypes ? (
              <div className="py-8">
                <Loader size="md" message="Chargement des types de jours..." />
              </div>
            ) : (
              <div className="space-y-3">
                {/* Carte fixe "Tous les types" */}
                <div
                  className={`p-3.5 rounded-2xl border transition-all duration-200 flex items-center justify-between gap-3 shadow-sm cursor-pointer ${
                    selectedDayTypeId === "all"
                      ? "border-primary bg-primary-500/10"
                      : "border-light bg-secondary/10 hover:border-primary/30"
                  }`}
                  onClick={() => setSelectedDayTypeId("all")}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-primary-500/10 flex items-center justify-center text-primary">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M4 6h16M4 10h16M4 14h16M4 18h16"
                        />
                      </svg>
                    </div>
                    <span className="text-xs font-semibold text-primary poppins">Tous les types</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedDayTypeId("all");
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold poppins transition-all cursor-pointer flex items-center gap-1.5 shadow-sm active:scale-95 ${
                      selectedDayTypeId === "all"
                        ? "bg-primary-500 text-white ring-2 ring-primary/20"
                        : "bg-primary border border-light hover:bg-primary-500/5 text-primary"
                    }`}
                  >
                    <span>Voir les jours</span>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>

                {orderedDayTypes.map((dayType: DayType, index: number) => {
                  const displayPriority = index + 1;

                  return (
                    <DayTypeSingleEditor
                      key={dayType.Code}
                      dayType={dayType}
                      priorityNumber={displayPriority}
                      isSelected={String(dayType.Code) === String(selectedDayTypeId)}
                      onSelect={() => setSelectedDayTypeId(String(dayType.Code))}
                      onUpdate={dayTypeSetting?.onUpdateDayType}
                      onCheckDelete={
                        dayTypeSetting
                          ? (id) => dayTypeSetting.onCheckDeleteDayType(String(id))
                          : undefined
                      }
                      onDelete={async (id: string | number, count: number) => {
                        if (!dayTypeSetting) {
                          return { success: false, message: "Configuration des types de jours indisponible." };
                        }
                        const result = await dayTypeSetting.onDeleteDayType(String(id), count);
                        if (result?.success) {
                          setSelectedDayTypeId("all");
                        }
                        return result;
                      }}
                      setError={setApiError}
                      canEdit={Boolean(dayTypeSetting?.canEdit) && !isSavingPriority}
                      canDelete={Boolean(dayTypeSetting?.canDelete)}
                      registerSaveAction={registerSaveAction}
                      calendarViews={calendarViews}
                      isDragging={draggedIndex === index}
                      isDragOver={dragOverIndex === index && draggedIndex !== index}
                      onDragStart={(e) => {
                        setDraggedIndex(index);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", String(index));

                        lockedDragItemRef.current = dayType;
                        notifyLockState(dayType, true);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverIndex !== index) {
                          setDragOverIndex(index);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropReorder(index);
                      }}
                      onDragEnd={async () => {
                        stopAutoScroll();
                        setDraggedIndex(null);
                        setDragOverIndex(null);

                        if (lockedDragItemRef.current) {
                          const itemToUnlock = lockedDragItemRef.current;
                          lockedDragItemRef.current = null;
                          await notifyLockState(itemToUnlock, false);
                        }
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      }
      rightContent={
        nonWorkingSetting && (
          <NonWorkingDaysEditor
            setting={nonWorkingSetting}
            dayTypesList={orderedDayTypes}
            selectedDayTypeId={selectedDayTypeId}
            setSelectedDayTypeId={setSelectedDayTypeId}
            canAdd={nonWorkingSetting.canAdd}
            canEdit={nonWorkingSetting.canEdit}
            canDelete={nonWorkingSetting.canDelete}
          />
        )
      }
    />
  );
};