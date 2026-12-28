"use client";

import React, {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Check,
  Globe2,
  GripVertical,
  Loader2,
  Lock,
  Plus,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  UserX,
  X,
} from "lucide-react";

import Modal from "../modals/Modal";
import CustomSelectWithImage from "../ui/CustomSelectWithImage";
import Combobox from "../ui/Combobox";
import type {
  ActiveFilters,
  FilterOption,
  FilterType,
} from "../../utils/searchAndFilterUtils";
import type { CategoryStructure } from "./DataTableFrame";
import calendarConfigService from "@/app/service/calendarConfig.service";
import ressourceService from "@/app/service/ressource.service";
import employeeService from "@/app/service/employee.service";
import { useAuth, useCurrentUser } from "../../hooks/utils/AuthContext";
import { GroupIcon } from "@/app/calendrier";

export type ExtendedFilterOption = FilterOption & {
  isActif?: boolean;
};

export type ChantierView = {
  id: string;
  sourceViewId?: string;
  name: string;
  isPrivate: boolean;
  isLocked: boolean;
  columns: string[];
  filters: ActiveFilters;
  isEphemeral?: boolean;
  users?: number[];
};

export type ChantierViewsControlProps = {
  structure: CategoryStructure[];
  keyOfFilter: Record<
    string,
    {
      label: string;
      type: FilterType;
      badgeColors?: Record<string, string>;
    }
  >;
  activeFilters: ActiveFilters;
  userId?: number;
  planningId: number;
  initialViews: ChantierView[];
  initialViewId: string | null;
  onViewChange: (view: ChantierView | null) => void;
  onViewsListChange?: (views: ChantierView[]) => void;
  compact?: boolean;
};

type ApiView = Record<string, unknown>;

type ViewUser = {
  IdPersonnel: number;
  Nom: string;
  Prenom?: string;
};

const isRecord = (value: unknown): value is ApiView =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const firstValue = (source: ApiView, ...keys: string[]): unknown => {
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined && value !== null) return value;
  }
  return undefined;
};

const normalizeUserIds = (value: unknown): number[] =>
  Array.isArray(value)
    ? value
        .map((user) => {
          const userRecord = isRecord(user) ? user : null;
          return Number(
            userRecord ? firstValue(userRecord, "Id", "IdPersonnel") : user
          );
        })
        .filter((id) => Number.isFinite(id) && id > 0)
    : [];

const normalizeViewUser = (value: unknown): ViewUser | null => {
  if (!isRecord(value)) return null;
  const id = Number(firstValue(value, "Id", "IdPersonnel"));
  if (!Number.isFinite(id) || id <= 0) return null;
  const name = firstValue(value, "Nom", "name");
  const firstName = firstValue(value, "Prenom", "firstName");
  return {
    IdPersonnel: id,
    Nom: typeof name === "string" ? name : "",
    ...(typeof firstName === "string" ? { Prenom: firstName } : {}),
  };
};

const cleanFilters = (filters: unknown = {}): ActiveFilters => {
  if (!isRecord(filters)) return {};
  return Object.fromEntries(
    Object.entries(filters)
      .filter(([, values]) => Array.isArray(values) && values.length > 0)
      .map(([key, values]) => [
        key,
        (values as unknown[]).map((value) => String(value)),
      ])
  );
};

const normalizeFilters = (details: ApiView): ActiveFilters => {
  const source = firstValue(details, "activeFilters", "ActiveFilters", "filtres", "Filtres");

  if (isRecord(source)) {
    return cleanFilters(source);
  }

  const result: ActiveFilters = {};
  const filters = firstValue(details, "filtrePerso", "FiltrePerso");

  if (!Array.isArray(filters)) return result;

  for (const filter of filters) {
    if (!isRecord(filter)) continue;
    const key = firstValue(filter, "CodeFiltre", "Code", "code", "IdFiltre");
    const values = firstValue(filter, "Valeurs", "Valeur");

    const selected = Array.isArray(values)
      ? values
          .filter((value) => isRecord(value) && (value.Selection === 1 || value.selected === true))
          .map((value) =>
            isRecord(value)
              ? String(firstValue(value, "Id", "id", "Value", "value") ?? "")
              : ""
          )
          .filter(Boolean)
      : [];

    if (key && selected.length) {
      result[String(key)] = selected;
    }
  }

  return result;
};

const columnIdToApiCode: Record<string, string> = {
  "IG.Image": "IG.Image",
  "IG.Pole": "IG.Pole",
  "IG.DateOS": "IG.DateOS",
  "IG.DateFin": "IG.DateFin",
  "IG.Code": "IG.Code",
  "IG.Identifiant": "IG.Identifiant",
  "IG.Libelle": "IG.Libelle",
  "IG.Etat": "IG.Etat",
  "IG.ChargeAffaire": "IG.ChargeAffaire",
  "IG.ChefChantier": "IG.ChefChantier",
  "AC.TM": "AC.TM",
  "AC.HR": "AC.HR",
  "AC.SH": "AC.SH",
  "AC.DPF": "AC.DPF",
  "AC.RPF": "AC.RPF",
  "AC.AP": "AC.AP",
  "AC.SP": "AC.SP",
};

const normalizeColumn = (column: unknown): string | null => {
  const code = typeof column === "string"
    ? column
    : isRecord(column)
      ? firstValue(column, "code", "Code", "id", "Id", "PlanningVueColonneCodeColonne")
      : null;

  if (typeof code !== "string" && typeof code !== "number") return null;
  const normalizedCode = String(code);
  return columnIdToApiCode[normalizedCode] ?? normalizedCode;
};

const toApiColumnCode = (id: string): string =>
  columnIdToApiCode[id] ?? id;

export const normalizeChantierView = (payload: unknown): ChantierView => {
  const item = isRecord(payload) ? payload : {};
  const rawPlanningView = firstValue(item, "planningVue", "PlanningVue", "planningChantierVue");
  const planningVue = isRecord(rawPlanningView) ? rawPlanningView : item;
  const rawColumns = firstValue(
    planningVue,
    "ChantierColonnes",
    "chantierColonnes",
    "Columns",
    "columns",
    "colonnes"
  );

  const columns = Array.isArray(rawColumns)
    ? rawColumns.map(normalizeColumn).filter((column): column is string => column !== null)
    : [];

  const userIds = normalizeUserIds(
    firstValue(item, "utilisateursAutorises", "UtilisateursAutorises") ??
      firstValue(planningVue, "utilisateursAutorises")
  );
  const rawId = firstValue(
    planningVue,
    "IdPlanningChantierVue",
    "id",
    "IdPlanningVue"
  ) ?? item.IdPlanningVue;
  const rawName = firstValue(planningVue, "LibellePlanningVue", "libelle", "name");

  return {
    id: rawId == null ? "" : String(rawId),
    name: typeof rawName === "string" ? rawName : "Vue sans nom",
    isPrivate: userIds.length > 0 || Boolean(planningVue.isPrivate),
    isLocked: Boolean(planningVue.isLocked),
    columns,
    filters: normalizeFilters(planningVue),
    users: userIds,
  };
};

export const extractLastChantierViewId = (
  response: ApiView | null | undefined
): string | null => {
  if (!response || response.success === false) return null;

  const payload = response.data ?? response;
  const candidate = Array.isArray(payload) ? payload[0] : payload;

  if (!candidate || typeof candidate !== "object") return null;

  const id =
    candidate.IdPlanningChantierVue ??
    candidate.idPlanningChantierVue ??
    candidate.IdPlanningVue ??
    candidate.idPlanningVue ??
    candidate.ValeurParametre ??
    candidate.valeurParametre;

  return id == null || id === "" ? null : String(id);
};

const Skeleton = memo(function Skeleton({
  className = "",
}: {
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-lg bg-secondary ${className}`}
    />
  );
});

const LoadingMessage = memo(function LoadingMessage({
  message,
}: {
  message: string;
}) {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-3 rounded-xl border border-default bg-secondary px-4 py-5 text-sm text-secondary"
    >
      <Loader2 className="h-4 w-4 animate-spin text-primary" />
      {message}
    </div>
  );
});

const ChantierViewsControl: React.FC<ChantierViewsControlProps> = ({
  structure,
  keyOfFilter,
  activeFilters,
  planningId,
  initialViews,
  initialViewId,
  onViewChange,
  onViewsListChange,
  compact = false,
}) => {
  const { hasPermission, user} = useAuth();


  const userId = user?.IdPersonnel;

  const [detailsLoaded, setDetailsLoaded] = useState(false);
  const availableApiColumnsRef = useRef<string[] | null>(null);

  const globalColumnsMap = useMemo(() => {
    const map = new Map<
      string,
      { id: string; apiCode: string; label: string; categoryLabel: string }
    >();
    structure.forEach((category) => {
      category.attributes.forEach((attribute) => {
        const id = `${category.key}.${attribute.key}`;
        map.set(id, {
          id,
          apiCode: toApiColumnCode(id),
          label: attribute.label || attribute.key,
          categoryLabel: category.label,
        });
      });
    });
    return map;
  }, [structure]);

  const allColumns = useMemo(() => {
    if (
      availableApiColumnsRef.current &&
      availableApiColumnsRef.current.length > 0
    ) {
      return availableApiColumnsRef.current
        .map((colId) => globalColumnsMap.get(colId))
        .filter(Boolean) as Array<{
        id: string;
        apiCode: string;
        label: string;
        categoryLabel: string;
      }>;
    }
    return Array.from(globalColumnsMap.values());
  }, [globalColumnsMap, detailsLoaded]);

  const columnsById = useMemo(
    () => new Map(allColumns.map((column) => [column.id, column])),
    [allColumns]
  );

  const defaultColumns = useMemo(
    () => allColumns.map((column) => column.id),
    [allColumns]
  );

  const filterKeys = useMemo(
    () => Object.keys(keyOfFilter),
    [keyOfFilter]
  );

  const filterKeysSignature = filterKeys.join("|");

  const initialViewsSignature = useMemo(
    () =>
      initialViews
        .map(
          (view) =>
            `${view.id}:${view.name}:${view.columns.join(",")}:${JSON.stringify(
              view.filters
            )}`
        )
        .join("|"),
    [initialViews]
  );

  const [views, setViews] = useState<ChantierView[]>(initialViews);
  const [selectedId, setSelectedId] = useState(
    initialViewId ?? initialViews[0]?.id ?? ""
  );
  const [columns, setColumns] = useState<string[]>(defaultColumns);
  const [filterDraft, setFilterDraft] = useState<ActiveFilters>({});
  const [name, setName] = useState("");
  const [editingView, setEditingView] = useState<ChantierView | null>(null);
  const [isPrivate, setIsPrivate] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState<number[]>([]);
  const [availableUsers, setAvailableUsers] = useState<ViewUser[]>([]);
  const [filterOptions, setFilterOptions] = useState<
    Record<string, ExtendedFilterOption[]>
  >({});
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingOptions, setIsLoadingOptions] = useState(false);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [optionsLoaded, setOptionsLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draggedColumn, setDraggedColumn] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);
  const [activeFilterKey, setActiveFilterKey] = useState<string | null>(null);
  const [deletingViewId, setDeletingViewId] = useState<string | null>(null);

  // État pour la suppression avec modale
  const [viewToDelete, setViewToDelete] = useState<ChantierView | null>(null);

  const columnElementsRef = useRef(new Map<string, HTMLDivElement>());
  const columnRefCallbacks = useRef(
    new Map<string, (element: HTMLDivElement | null) => void>()
  );
  const previousColumnRectsRef = useRef(new Map<string, DOMRect>());
  const draggedColumnRef = useRef<string | null>(null);
  const activeFiltersRef = useRef(activeFilters);
  const initialViewIdRef = useRef(initialViewId);

  useEffect(() => {
    activeFiltersRef.current = activeFilters;
  }, [activeFilters]);

  useEffect(() => {
    initialViewIdRef.current = initialViewId;
  }, [initialViewId]);

  const persistLastChantierView = useCallback(
    async (view: ChantierView) => {
      const id = Number(view.sourceViewId ?? view.id);
      if (!Number.isInteger(id) || id <= 0) return;

      try {
        const response = await calendarConfigService.setLastChantierView(id);
        if (response?.success === false) {
          throw new Error(
            "Impossible d'enregistrer la dernière vue sélectionnée."
          );
        }
      } catch (reason) {
        console.error(
          "Erreur lors de la mémorisation de la vue :",
          reason
        );
      }
    },
    []
  );

  const selectView = useCallback(
    (view: ChantierView) => {
      setSelectedId(view.id);
      setColumns(view.columns.length ? view.columns : defaultColumns);
      setError(null);
      onViewChange(view);
      void persistLastChantierView(view);
    },
    [defaultColumns, onViewChange, persistLastChantierView]
  );

  useEffect(() => {
    setViews(initialViews);

    const initialView =
      initialViews.find((view) => view.id === initialViewId) ??
      initialViews[0];

    if (!initialView) {
      setSelectedId("");
      return;
    }

    setSelectedId(initialView.id);
    setColumns(
      initialView.columns.length ? initialView.columns : defaultColumns
    );
  }, [initialViewsSignature, initialViewId, defaultColumns]);

  const selectedView = useMemo(
    () => views.find((view) => view.id === selectedId),
    [views, selectedId]
  );

  const hasFilters = useMemo(
    () => Object.keys(cleanFilters(activeFilters)).length > 0,
    [activeFilters]
  );

  useEffect(() => {
    if (
      !selectedView?.isEphemeral ||
      selectedView.id === initialViewId ||
      hasFilters
    ) {
      return;
    }

    const fallback = views.find((view) => !view.isEphemeral);
    if (!fallback) return;

    setSelectedId(fallback.id);
    setColumns(fallback.columns.length ? fallback.columns : defaultColumns);
    onViewChange(fallback);
  }, [selectedView, initialViewId, hasFilters, views, defaultColumns, onViewChange]);

  const getColumnRef = useCallback((id: string) => {
    const cached = columnRefCallbacks.current.get(id);
    if (cached) return cached;

    const callback = (element: HTMLDivElement | null) => {
      if (element) {
        columnElementsRef.current.set(id, element);
      } else {
        columnElementsRef.current.delete(id);
      }
    };

    columnRefCallbacks.current.set(id, callback);
    return callback;
  }, []);

  useLayoutEffect(() => {
    const previousRects = previousColumnRectsRef.current;

    columnElementsRef.current.forEach((element, id) => {
      if (id === draggedColumnRef.current) return;

      const previous = previousRects.get(id);
      if (!previous) return;

      const current = element.getBoundingClientRect();
      const deltaX = previous.left - current.left;
      const deltaY = previous.top - current.top;

      if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) return;

      element.style.transition = "none";
      element.style.transform = `translate(${deltaX}px, ${deltaY}px)`;

      void element.offsetHeight;

      element.style.transition =
        "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)";
      element.style.transform = "";

      const handleTransitionEnd = (event: TransitionEvent) => {
        if (event.propertyName !== "transform") return;
        element.style.transition = "";
        element.removeEventListener("transitionend", handleTransitionEnd);
      };

      element.addEventListener("transitionend", handleTransitionEnd);
    });

    return () => {
      const rects = new Map<string, DOMRect>();
      columnElementsRef.current.forEach((element, id) => {
        rects.set(id, element.getBoundingClientRect());
      });
      previousColumnRectsRef.current = rects;
    };
  }, [columns]);

  const openEditor = useCallback((view?: ChantierView) => {
    const editableView = view && !view.isEphemeral ? view : null;

    setEditingView(editableView);
    setName(view?.name === "Vue éphémère" ? "" : view?.name ?? "");
    setIsPrivate(view?.isPrivate ?? false);
    setSelectedUsers([]);
    setFilterDraft(view?.filters ?? {});
    setActiveFilterKey(null);
    setError(null);
    setOptionsLoaded(false);
    setDetailsLoaded(false);
    setIsEditorOpen(true);
  }, []);

  useEffect(() => {
    if (!isEditorOpen) return;

    let cancelled = false;
    setIsLoadingOptions(true);
    setOptionsLoaded(false);

    Promise.all([
      employeeService.getAllUsersActif(),
      ressourceService.getFilterOptionsDynamic("chantier-table", filterKeys),
    ])
      .then(([usersResponse, filtersResponse]) => {
        if (cancelled) return;

        const usersEnvelope: unknown = usersResponse;
        const rawUsers: unknown = isRecord(usersEnvelope)
          ? usersEnvelope.data ?? usersEnvelope
          : usersEnvelope;

        setAvailableUsers(
          Array.isArray(rawUsers)
            ? rawUsers
                .map(normalizeViewUser)
                .filter((user): user is ViewUser => user !== null)
            : []
        );

        const filtersEnvelope: unknown = filtersResponse;
        const filtersData =
          isRecord(filtersEnvelope) && isRecord(filtersEnvelope.data)
            ? filtersEnvelope.data
            : {};
        const payload =
          firstValue(filtersData, "filters", "Filters", "filtres", "Filtres") ??
          filtersData;

        const normalized: Record<string, ExtendedFilterOption[]> = {};

        if (isRecord(payload)) {
          for (const [key, rawOptions] of Object.entries(payload)) {
            normalized[key] = Array.isArray(rawOptions)
              ? rawOptions
                  .map((option): ExtendedFilterOption | null => {
                    if (typeof option === "string") {
                      return { value: option, label: option, isActif: true };
                    }
                    if (!isRecord(option)) return null;

                    const rawIsActif = firstValue(
                      option,
                      "isActif",
                      "IsActif",
                      "actif",
                      "Actif"
                    ) ?? true;
                    const rawValue = firstValue(option, "value", "Id", "id");
                    const rawLabel = firstValue(option, "label", "Nom", "name");
                    const optionValue = String(rawValue ?? "");

                    return {
                      value: optionValue,
                      label: typeof rawLabel === "string" ? rawLabel : optionValue,
                      isActif:
                        rawIsActif !== false &&
                        rawIsActif !== "false" &&
                        rawIsActif !== 0,
                    };
                  })
                  .filter(
                    (option): option is ExtendedFilterOption =>
                      option !== null && option.value.length > 0
                  )
              : [];
          }
        }

        setFilterOptions(normalized);
        setOptionsLoaded(true);
      })
      .catch((reason) => {
        if (cancelled) return;
        console.error("Erreur de chargement des options :", reason);
        setError("Impossible de charger les utilisateurs ou les filtres.");
      })
      .finally(() => {
        if (!cancelled) setIsLoadingOptions(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isEditorOpen, filterKeysSignature]);

  useEffect(() => {
    if (!isEditorOpen) return;

    let cancelled = false;
    const viewId = editingView ? Number(editingView.id) : 0;

    setIsLoadingDetails(true);
    setDetailsLoaded(false);

    if (!editingView) {
      setColumns([]);
      setFilterDraft({});
    }

    Promise.all([
      editingView
        ? calendarConfigService.getChantierViewDetails(viewId, "chantier-table")
        : Promise.resolve(null),
      calendarConfigService.getAvailableColumns
        ? calendarConfigService.getAvailableColumns("chantier-table")
        : Promise.resolve(null),
    ])
      .then(([viewDetailsResponse, columnsResponse]) => {
        if (cancelled) return;

        if (columnsResponse) {
          const rawApiColumns = columnsResponse?.data ?? columnsResponse;
          if (Array.isArray(rawApiColumns)) {
            availableApiColumnsRef.current = rawApiColumns
              .map(normalizeColumn)
              .filter(Boolean) as string[];
          }
        }

        const availableIds =
          availableApiColumnsRef.current ?? Array.from(globalColumnsMap.keys());

        if (editingView && viewDetailsResponse) {
          if (viewDetailsResponse?.success === false) {
            throw new Error(
              viewDetailsResponse.message ??
                "Impossible de charger les données de la vue."
            );
          }

          const payload =
            viewDetailsResponse?.data ?? viewDetailsResponse;
          const details = normalizeChantierView(payload);

          const validSelectedColumns = details.columns.filter((col) =>
            availableIds.includes(col)
          );

          setColumns(validSelectedColumns);

          if (details.name !== "Vue sans nom") {
            setName(details.name);
          }

          setFilterDraft(details.filters);

          const payloadRecord = isRecord(payload) ? payload : {};
          const planningVueValue = firstValue(
            payloadRecord,
            "planningVue",
            "PlanningVue"
          );
          const planningVue = isRecord(planningVueValue)
            ? planningVueValue
            : payloadRecord;
          const userIds = normalizeUserIds(
            firstValue(payloadRecord, "utilisateursAutorises", "UtilisateursAutorises") ??
              firstValue(planningVue, "utilisateursAutorises")
          );

          setIsPrivate(userIds.length > 0);
          setSelectedUsers(userIds);
        } else {
          setColumns([]);
        }

        setDetailsLoaded(true);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;

        const message =
          reason instanceof Error
            ? reason.message
            : "Impossible de charger les données de la vue.";

        setError(message);
        console.error(message, reason);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingDetails(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isEditorOpen, editingView, globalColumnsMap]);

  const availableColumns = useMemo(
    () => allColumns.filter((column) => !columns.includes(column.id)),
    [allColumns, columns]
  );

  const availableColumnsByCategory = useMemo(() => {
    const groups = new Map<string, typeof availableColumns>();

    for (const column of availableColumns) {
      const existing = groups.get(column.categoryLabel) ?? [];
      existing.push(column);
      groups.set(column.categoryLabel, existing);
    }

    return Array.from(groups.entries());
  }, [availableColumns]);

  const selectedFilterCount = useMemo(
    () => Object.keys(cleanFilters(filterDraft)).length,
    [filterDraft]
  );

  const filterEntries = useMemo(
    () => Object.entries(keyOfFilter),
    [keyOfFilter]
  );

  const hasViewPermission = useCallback(
    (view: ChantierView): boolean => {
      if (view.isPrivate) {
        return (
          !view.users ||
          view.users.length === 0 ||
          (userId !== undefined && view.users.includes(userId))
        );
      }

      return hasPermission(220, 3);
    },
    [hasPermission, userId]
  );

  const isEditableView = useCallback(
    (view?: ChantierView | null): boolean => {
      if (!view || view.isEphemeral) return false;

      return hasViewPermission(view);
    },
    [hasViewPermission]
  );

  const isDeletableView = useCallback(
    (view?: ChantierView | null): boolean => {
      if (!view || view.isEphemeral || view.isLocked) return false;

      const viewIdNum = Number(view.id);
      if (!Number.isInteger(viewIdNum) || viewIdNum <= 0) return false;

      return hasViewPermission(view);
    },
    [hasViewPermission]
  );

  const moveColumn = useCallback((target: string) => {
    const source = draggedColumnRef.current;
    if (!source || source === target) return;

    setColumns((current) => {
      const from = current.indexOf(source);
      const to = current.indexOf(target);

      if (from < 0 || to < 0 || from === to) return current;

      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });

    setDraggedColumn(null);
    draggedColumnRef.current = null;
  }, []);

  const saveView = useCallback(async () => {
    if (
      !name.trim() ||
      !userId ||
      columns.length === 0 ||
      isLoadingOptions ||
      isLoadingDetails ||
      isSaving
    ) {
      return;
    }

    setIsSaving(true);
    setError(null);

    const filters = cleanFilters(filterDraft);
    const userList = isPrivate
      ? Array.from(new Set([userId, ...selectedUsers]))
      : [];

    try {
      const payload = {
        planningVue: {
          IdPlanningVue: editingView ? Number(editingView.id) : 0,
          IdPlanning: planningId,
          TypeVue: "chantier-table",
          LibellePlanningVue: name.trim(),
          ChantierColonnes: columns.map(toApiColumnCode),
          DescriptionPlanningVue: "",
          IdPlanningImage: null,
        },
        filtres: filters,
        utilisateursAutorises: userList,
      };

      const response = editingView
        ? await calendarConfigService.updateChantierView(
            Number(editingView.id),
            payload
          )
        : await calendarConfigService.createChantierView(payload);

      if (response?.success === false) {
        throw new Error(
          response.message ?? "Impossible d'enregistrer la vue."
        );
      }

      const saved = normalizeChantierView(response?.data ?? response);
      const savedId = editingView?.id || saved.id;

      if (
        !savedId ||
        savedId === "undefined" ||
        !Number.isFinite(Number(savedId)) ||
        Number(savedId) <= 0
      ) {
        throw new Error(
          "L'API n'a pas renvoyé l'identifiant de la vue créée."
        );
      }

      const next: ChantierView = {
        ...saved,
        id: savedId,
        name:
          saved.name === "Vue sans nom" ? name.trim() : saved.name,
        columns: [...columns],
        filters,
        isPrivate,
        users: userList,
      };

      const nextViews = editingView
        ? views.map((view) => (view.id === editingView.id ? next : view))
        : [...views, next];

      setViews(nextViews);
      onViewsListChange?.(nextViews);

      setIsEditorOpen(false);
      setEditingView(null);
      selectView(next);
    } catch (reason) {
      const message =
        reason instanceof Error
          ? reason.message
          : "Impossible d'enregistrer la vue.";

      setError(message);
      console.error(message, reason);
    } finally {
      setIsSaving(false);
    }
  }, [
    name,
    userId,
    columns,
    isLoadingOptions,
    isLoadingDetails,
    isSaving,
    filterDraft,
    editingView,
    planningId,
    isPrivate,
    selectedUsers,
    views,
    onViewsListChange,
    selectView,
  ]);

  const deleteView = useCallback(
    async (target: ChantierView) => {
      if (!isDeletableView(target) || deletingViewId || target.isLocked)
        return;

      setDeletingViewId(target.id);
      setError(null);

      try {
        const response = await calendarConfigService.deleteChantierVue(
          Number(target.id)
        );

        if (response?.success === false) {
          throw new Error(
            response.message ?? "Impossible de supprimer la vue."
          );
        }

        const remaining = views.filter((view) => view.id !== target.id);
        setViews(remaining);
        onViewsListChange?.(remaining);

        if (editingView?.id === target.id) {
          setIsEditorOpen(false);
          setEditingView(null);
        }

        if (selectedId === target.id) {
          const fallback =
            remaining.find((view) => !view.isEphemeral) ?? remaining[0];

          if (fallback) {
            selectView(fallback);
          } else {
            setSelectedId("");
            setColumns(defaultColumns);
            onViewChange(null);
          }
        }
      } catch (reason) {
        const message =
          reason instanceof Error
            ? reason.message
            : "Impossible de supprimer la vue.";

        setError(message);
        console.error(message, reason);
      } finally {
        setDeletingViewId(null);
      }
    },
    [
      isDeletableView,
      deletingViewId,
      views,
      onViewsListChange,
      editingView,
      selectedId,
      selectView,
      defaultColumns,
      onViewChange,
    ]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!viewToDelete) return;
    const target = viewToDelete;
    setViewToDelete(null);
    await deleteView(target);
  }, [viewToDelete, deleteView]);

  const isEditorLoading = isLoadingOptions || isLoadingDetails;

  const renderFilterCard = ([key, category]: (typeof filterEntries)[number]) => {
    const options = filterOptions[key] || [];
    const values = filterDraft[key] || [];

    const handleFilterChange = (nextValues: string[]) => {
      const normalizedValues =
        category.type === "select" || category.type === "radio"
          ? nextValues.slice(-1)
          : nextValues;

      setFilterDraft((current) => {
        const next = { ...current };

        if (normalizedValues.length > 0) {
          next[key] = normalizedValues;
        } else {
          delete next[key];
        }

        return next;
      });
    };

    const toggleFilter = (categoryKey: string, value: string) => {
      setFilterDraft((prev) => {
        const currentList = prev[categoryKey] || [];
        const isSelected = currentList.includes(value);

        const updatedList = isSelected
          ? currentList.filter((item) => item !== value)
          : [...currentList, value];

        const next = { ...prev };

        if (updatedList.length > 0) {
          next[categoryKey] = updatedList;
        } else {
          delete next[categoryKey];
        }

        return next;
      });
    };

    if (key === "etat") {
      return (
        <div
          key={category.label + "-group-" + key}
          className="min-w-0 space-y-2 rounded-xl border border-default bg-primary p-3"
        >
          <div className="flex items-center justify-between gap-2 px-0.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-secondary">
              {category.label}
            </label>
            {values.length > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-md bg-primary-500/10 px-1.5 text-[10px] font-semibold text-primary">
                {values.length}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {options.map((option) => {
              const isSelected = values.includes(option.value) ?? false;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => toggleFilter(key, option.value)}
                  className={`
                    inline-flex items-center px-3 py-1.5 rounded-full text-xs font-medium
                    transition-all duration-200 cursor-pointer border
                    ${
                      isSelected
                        ? "border-primary bg-primary-500 text-white shadow-sm"
                        : "border-default bg-secondary/60 text-secondary hover:border-primary/40"
                    }
                  `}
                >
                  {option.label}
                  {isSelected && <Check className="ml-1.5 h-3 w-3" />}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    const isPersonFilter =
      key.includes("chargeAffaire") ||
      key.includes("ChargeAffaire") ||
      key.includes("chefChantier") ||
      key.includes("ChefChantier") ;

  

    const comboboxOptions = options.map((option) => ({
      value: String(option.value),
      label: isPersonFilter ? String(option.label) + ' ( ' + String(option.value) + ' )' : String(option.label),
      isActif: option.isActif !== false,
      icon: isPersonFilter ? (
        option.isActif !== false ? (
          <UserCheck className="h-4 w-4 shrink-0 text-emerald-500" />
        ) : (
          <UserX className="h-4 w-4 shrink-0 text-amber-500/80" />
        )
      ) : undefined,
    }));

    return (
      <div
        key={category.label + "-group-" + key}
        className="min-w-0 space-y-2 rounded-xl border border-default bg-primary p-3"
      >
        <div className="flex items-center justify-between gap-2 px-0.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-secondary">
            {category.label}
          </label>
          {values.length > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-md bg-primary-500/10 px-1.5 text-[10px] font-semibold text-primary">
              {values.length}
            </span>
          )}
        </div>

        {isEditorLoading ? (
          <Skeleton className="h-10 w-full rounded-xl" />
        ) : (
          <Combobox
            multiple={true}
            options={comboboxOptions}
            value={values.map(String)}
            onValueChange={handleFilterChange}
            placeholder={`Rechercher ${category.label.toLowerCase()}...`}
            showInactiveToggle={isPersonFilter}
          />
        )}

        {!isEditorLoading && options.length === 0 && (
          <p className="px-1 py-1 text-xs text-secondary">
            Aucune option disponible.
          </p>
        )}
      </div>
    );
  };

  return (
    <>
      <div
        className={
          compact
            ? "relative flex items-center gap-2"
            : "mb-5 flex items-center justify-between gap-4 px-1 py-2"
        }
      >
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          {!compact && (
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-500/10 text-primary">
                <Globe2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                  Configuration
                </p>
                <p className="max-w-64 truncate text-sm font-semibold text-primary">
                  {hasFilters
                    ? "Vue éphémère"
                    : selectedView?.name ?? "Vue par défaut"}
                </p>
              </div>
            </div>
          )}

          <div className="min-w-[280px]">
            <CustomSelectWithImage
              options={views.map((view) => ({
                id: view.id,
                value: view.id,
                name: view.name,
                isEphemeral: view.isEphemeral,
                icon: view.isEphemeral ? (
                  <Sparkles className="h-4 w-4 text-amber-500" />
                ) : view.isPrivate ? (
                  <Lock className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <GroupIcon className="text-primary" />
                ),
                badge: view.isPrivate ? "Privée" : undefined,
                canDelete: isDeletableView(view),
                canEdit: isEditableView(view),
              }))}
              value={selectedId}
              disabled={isSaving || deletingViewId !== null}
              onChange={(value) => {
                const view = views.find((item) => item.id === String(value));
                if (view) selectView(view);
              }}
              onEditOption={(option) => {
                if (!option.canEdit) return;
                const target = views.find((item) => item.id === String(option.id));
                if (target) openEditor(target);
              }}
              onAddOption={hasPermission(220, 3) ? () => openEditor() : undefined}
              addOptionLabel="Créer une vue"
              onDeleteOption={(option) => {
                if (!option.canDelete) return;
                const target = views.find((item) => item.id === String(option.id));
                if (target) {
                  setViewToDelete(target);
                }
              }}
              deletingOptionId={deletingViewId}
              placeholder={
                views.length
                  ? "Sélectionner une vue"
                  : "Aucune vue enregistrée"
              }
              illustrationImage={(() => {
                const view = views.find((item) => item.id === selectedId);
                if (!view) return null;

                if (view.isEphemeral) {
                  return <Sparkles className="h-4 w-4 text-amber-500" />;
                }

                if (view.isPrivate) {
                  return <Lock className="h-3.5 w-3.5 text-primary" />;
                }

                return <GroupIcon className="text-primary" />;
              })()}
              className="rounded-xl border-default bg-secondary px-2 py-1.5"
            />
          </div>
        </div>
      </div>

      {/* Modale d'édition / création de vue */}
      <Modal
        isOpen={isEditorOpen}
        onClose={() => !isSaving && setIsEditorOpen(false)}
        title={
          editingView
            ? "Modifier la vue du tableau"
            : "Créer une vue du tableau"
        }
        className="w-[98vw] max-w-7xl overflow-hidden"
      >
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                <X className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {isLoadingDetails && (
              <LoadingMessage message="Chargement des données de la vue..." />
            )}

            {/* En-tête : Nom & Visibilité dans un cadre (lg:col-span-5) + Utilisateurs autorisés dans l'autre (lg:col-span-7) */}
            <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
              {/* Cadre 1 : Nom de la vue + Visibilité */}
              <section
                className={`flex flex-col justify-between min-w-0 rounded-2xl border border-default bg-secondary/40 p-4 transition-all lg:col-span-7 `}
              >
                <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-12">
                  {/* Input : Nom de la vue */}
                  <div className="sm:col-span-7">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold uppercase tracking-wider text-secondary">
                        Nom de la vue *
                      </label>
                      <span className="text-xs text-secondary">
                        {name.length}/100
                      </span>
                    </div>

                    {isLoadingDetails ? (
                      <Skeleton className="mt-1.5 h-9 w-full" />
                    ) : (
                      <input
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Ex. Suivi des chantiers en cours"
                        maxLength={100}
                        className="mt-1.5 w-full rounded-xl border border-default bg-primary px-3 py-2 text-sm text-primary outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
                        autoFocus
                      />
                    )}
                  </div>

                  {/* Boutons : Visibilité */}
                  <div className="sm:col-span-5">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-secondary mb-1.5">
                      Visibilité
                    </span>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsPrivate(false)}
                        disabled={isLoadingDetails}
                        className={`cursor-pointer flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-all ${
                          !isPrivate
                            ? "border-primary bg-primary-500 text-white"
                            : "border-default bg-primary text-secondary hover:bg-secondary"
                        }`}
                      >
                        <GroupIcon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Publique</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPrivate(true)}
                        disabled={isLoadingDetails}
                        className={`cursor-pointer flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-all ${
                          isPrivate
                            ? "border-primary bg-primary-500 text-white"
                            : "border-default bg-primary text-secondary hover:bg-secondary"
                        }`}
                      >
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Privée</span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Cadre 2 : Sélection des utilisateurs autorisés (S'affiche uniquement si privée) */}
              {isPrivate && (
                <section className="flex flex-col justify-between min-w-0 rounded-2xl border border-default bg-secondary/40 p-4 lg:col-span-5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold uppercase tracking-wider text-secondary">
                        Utilisateurs autorisés
                      </label>
                      <span className="text-xs font-semibold text-primary">
                        {selectedUsers.length} sélectionné(s)
                      </span>
                    </div>

                    <div className="mt-1">
                      {isLoadingOptions ? (
                        <Skeleton className="h-10 w-full rounded-xl" />
                      ) : (
                        <Combobox
                          multiple={true}
                          options={availableUsers
                            .filter((user) => user.IdPersonnel !== userId)
                            .map((user) => ({
                              value: String(user.IdPersonnel),
                              label: `${user.Nom} ${user.Prenom ?? ""} (${user.IdPersonnel})`.trim(),
                            }))}
                          value={selectedUsers.map(String)}
                          onValueChange={(nextValues) =>
                            setSelectedUsers(nextValues.map(Number))
                          }
                          placeholder="Rechercher un collaborateur..."
                        />
                      )}
                    </div>
                  </div>
                </section>
              )}
            </div>

            {/* Layout principal : Colonnes (col-span-7) & Filtres (col-span-5) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <section className="rounded-2xl border border-default bg-secondary/50 p-4 sm:p-5 lg:col-span-7">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-primary">
                      Colonnes affichées et ordre
                    </h3>
                    <p className="mt-0.5 text-xs text-secondary">
                      Glissez les colonnes ou utilisez les flèches.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-primary">
                    {columns.length} colonne(s)
                  </span>
                </div>

                {isLoadingDetails ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
                    <div className="min-w-0 rounded-xl border border-default bg-primary p-3 lg:col-span-5">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-xs font-semibold text-secondary">
                          Disponibles ({availableColumns.length})
                        </span>
                        {availableColumns.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setColumns((current) => [
                                ...current,
                                ...availableColumns.map((column) => column.id),
                              ])
                            }
                            className="cursor-pointer text-xs font-semibold text-primary"
                          >
                            + Tout
                          </button>
                        )}
                      </div>

                      <div className="max-h-[450px] space-y-4 overflow-y-auto">
                        {availableColumnsByCategory.map(
                          ([categoryLabel, categoryColumns]) => (
                            <div key={categoryLabel}>
                              <p className="mb-2 text-[11px] font-semibold uppercase text-secondary">
                                {categoryLabel}
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {categoryColumns.map((column) => (
                                  <button
                                    key={column.id}
                                    type="button"
                                    onClick={() =>
                                      setColumns((current) =>
                                        current.includes(column.id)
                                          ? current
                                          : [...current, column.id]
                                      )
                                    }
                                    className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-dashed border-default px-2 py-1.5 text-xs text-primary hover:border-primary hover:bg-primary-500/5"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    {column.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )
                        )}

                        {availableColumns.length === 0 && (
                          <p className="py-6 text-center text-xs text-secondary">
                            Toutes les colonnes sont affichées.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="min-w-0 rounded-xl border border-default bg-primary p-3 lg:col-span-7">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-xs font-semibold text-secondary">
                          Ordre d'affichage ({columns.length})
                        </span>
                        {columns.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setColumns([])}
                            className="cursor-pointer text-xs text-secondary hover:text-red-600"
                          >
                            Tout retirer
                          </button>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        {columns.map((id, index) => {
                          const column = columnsById.get(id);
                          if (!column) return null;

                          return (
                            <div
                              key={id}
                              ref={getColumnRef(id)}
                              onDragOver={(event) => {
                                event.preventDefault();
                                event.dataTransfer.dropEffect = "move";
                                if (draggedColumnRef.current !== id) {
                                  setDragOverColumn(id);
                                }
                              }}
                              onDragLeave={(event) => {
                                if (
                                  !(event.relatedTarget instanceof Node) ||
                                  !event.currentTarget.contains(
                                    event.relatedTarget
                                  )
                                ) {
                                  setDragOverColumn(null);
                                }
                              }}
                              onDrop={(event) => {
                                event.preventDefault();
                                moveColumn(id);
                                setDragOverColumn(null);
                              }}
                              className={`flex min-w-0 items-center gap-2 rounded-xl border px-2 py-2 text-sm ${
                                draggedColumn === id
                                  ? "border-primary bg-primary-500/10 opacity-50"
                                  : dragOverColumn === id
                                  ? "border-primary bg-primary-500/10"
                                  : "border-default bg-secondary/30"
                              }`}
                            >
                              <button
                                type="button"
                                draggable
                                onDragStart={(event) => {
                                  draggedColumnRef.current = id;
                                  setDraggedColumn(id);
                                  event.dataTransfer.effectAllowed = "move";
                                  event.dataTransfer.setData("text/plain", id);
                                }}
                                onDragEnd={() => {
                                  draggedColumnRef.current = null;
                                  setDraggedColumn(null);
                                  setDragOverColumn(null);
                                }}
                                className="flex h-8 w-6 shrink-0 cursor-grab items-center justify-center text-secondary"
                                aria-label={`Déplacer ${column.label}`}
                              >
                                <GripVertical className="h-4 w-4" />
                              </button>

                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary-500/10 text-xs font-semibold text-primary">
                                {index + 1}
                              </span>

                              <span className="min-w-0 flex-1 truncate text-xs font-medium text-primary">
                                {column.label}
                              </span>

                              <span className="hidden shrink-0 rounded-md bg-primary px-2 py-0.5 text-[10px] text-xs font-semibold uppercase tracking-wide text-secondary sm:inline-block">
                                {column.categoryLabel}
                              </span>

                              <div className="flex shrink-0 items-center">
                                <button
                                  type="button"
                                  disabled={index === 0}
                                  onClick={() =>
                                    setColumns((current) => {
                                      if (index <= 0) return current;
                                      const next = [...current];
                                      [next[index - 1], next[index]] = [
                                        next[index],
                                        next[index - 1],
                                      ];
                                      return next;
                                    })
                                  }
                                  aria-label={`Monter ${column.label}`}
                                  className="rounded p-1 text-secondary hover:text-primary disabled:opacity-30"
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  disabled={index === columns.length - 1}
                                  onClick={() =>
                                    setColumns((current) => {
                                      if (index >= current.length - 1)
                                        return current;
                                      const next = [...current];
                                      [next[index], next[index + 1]] = [
                                        next[index + 1],
                                        next[index],
                                      ];
                                      return next;
                                    })
                                  }
                                  aria-label={`Descendre ${column.label}`}
                                  className="rounded p-1 text-secondary hover:text-primary disabled:opacity-30"
                                >
                                  ↓
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setColumns((current) => {
                                      return current.filter(
                                        (item) => item !== id
                                      );
                                    })
                                  }
                                  aria-label={`Retirer ${column.label}`}
                                  className="cursor-pointer rounded p-1 text-secondary hover:bg-red-50 hover:text-red-600"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {columns.length === 0 && (
                          <p className="py-8 text-center text-sm text-secondary">
                            Ajoutez au moins une colonne.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* Section Filtres : Affichage vertical uniquement */}
              <section className="rounded-2xl border border-default bg-secondary/50 p-4 sm:p-5 lg:col-span-5">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <SlidersHorizontal className="h-5 w-5 text-primary" />
                    <div>
                      <h3 className="text-sm font-semibold text-primary">
                        Filtres de la vue
                      </h3>
                      <p className="text-xs text-secondary">
                        Configurez les filtres enregistrés.
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-primary-500 px-2.5 py-1 text-xs font-semibold text-white">
                    {selectedFilterCount}
                  </span>
                </div>

                {isLoadingOptions ? (
                  <div className="flex flex-col gap-3">
                    {Array.from({ length: 4 }, (_, index) => (
                      <Skeleton key={index} className="h-16 w-full" />
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {filterEntries.map(renderFilterCard)}
                  </div>
                )}
              </section>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-default bg-primary px-5 py-4 sm:px-7">
            <div className="text-xs text-red-600">
              {columns.length === 0 && detailsLoaded
                ? "Sélectionnez au moins une colonne."
                : ""}
            </div>

            <div className="ml-auto flex items-center gap-2.5">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsEditorOpen(false)}
                className="rounded-xl border border-default px-4 py-2.5 text-sm text-secondary hover:bg-secondary disabled:opacity-50"
              >
                Annuler
              </button>

              <button
                type="button"
                disabled={
                  isSaving ||
                  isEditorLoading ||
                  !name.trim() ||
                  columns.length === 0 ||
                  !userId
                }
                onClick={() => void saveView()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-500-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSaving || isEditorLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                {isSaving
                  ? "Enregistrement..."
                  : isEditorLoading
                  ? "Chargement..."
                  : "Enregistrer la vue"}
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Modale de confirmation de suppression */}
      <Modal
        isOpen={viewToDelete !== null}
        onClose={() => setViewToDelete(null)}
        title="Confirmer la suppression"
        className="max-w-md"
      >
        <div className="space-y-4 px-5 py-4">
          <p className="text-sm text-secondary">
            Êtes-vous sûr de vouloir supprimer la vue{" "}
            <span className="font-semibold text-primary">
              "{viewToDelete?.name}"
            </span>{" "}
            ? Cette action est irréversible.
          </p>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setViewToDelete(null)}
              disabled={deletingViewId !== null}
              className="cursor-pointer rounded-xl border border-default px-4 py-2 text-sm font-medium text-secondary hover:bg-secondary disabled:opacity-50"
            >
              Annuler
            </button>

            <button
              type="button"
              onClick={() => void handleConfirmDelete()}
              disabled={deletingViewId !== null}
              className="cursor-pointer inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {deletingViewId !== null && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Supprimer
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
};

export default ChantierViewsControl;