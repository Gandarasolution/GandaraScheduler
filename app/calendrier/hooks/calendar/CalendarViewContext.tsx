import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  ReactNode,
} from 'react';
import {
  APPOINTMENT_DISPLAY_TYPES,
  AppointmentDisplayConfig,
  AppointmentDisplayConfigByType,
  AppointmentFieldOption,
  AppointmentFieldPlacement,
  AppointmentDisplayType,
  CalendarConfig,
  PcAppointmentDisplaySettings,
  PlanningAffichageApiResponse,
  TypeSupport,
  User,
} from '../../types';
import { getAppointmentImageFieldCode } from '../../utils/appointmentDisplay';
import { ActiveFilters } from '@/app/calendrier/utils/searchAndFilterUtils';
import { useCalendarConfig } from '@/app/calendrier';
import { DAY_INTERVALS, HALF_DAY_INTERVALS } from '../../utils/constants';
import { axiosAgent } from '@/app/service/axios.service';
import { calendarConfigService, parametreService } from '@/app/service';
import displaySettingsService, { PcChantierDefaultColors } from '@/app/service/displaySettings.service';
import { useAuth } from '../utils/AuthContext';

export type ViewType =
  | 'calendar'
  | 'chantier-table'
  | 'paie-table'
  | 'employee-table'
  | 'manual-event-table';

const normalizeAppointmentFieldOptions = (fields: unknown[]): AppointmentFieldOption[] =>
  fields.flatMap((field, index) => {
    if (!field || typeof field !== 'object') return [];
    const option = field as Record<string, unknown>;
    const rawId = option.Id ?? option.id;
    const Id = typeof rawId === 'number' ? rawId : index + 1;
    const Libelle = option.Libelle ?? option.libelle ?? option.label;
    const Code = option.Code ?? option.code;
    const CaractereSpecial =
      option.CaractereSpecial ?? option.estCaractereSpecial ?? option.specialCharacter ?? false;
    if (
      typeof Libelle !== 'string' ||
      !Libelle ||
      typeof Code !== 'string' ||
      !Code ||
      typeof CaractereSpecial !== 'boolean'
    ) {
      return [];
    }
    return [{ Id, Libelle, Code, CaractereSpecial }];
  });

const DEFAULT_APPOINTMENT_DISPLAY: AppointmentDisplayConfig = {
  primaryFields: ['LibellePlanningRessource', 'Type'],
  secondaryFields: [
    'DebutPlanningEvenement',
    'FinPlanningEvenement',
    'AnnotationPlanningEvenement',
    'IdEmploye',
    'EtapeValidation',
    'Etiquette',
  ],
};

const createDefaultAppointmentDisplays = (): AppointmentDisplayConfigByType => ({
  Chantier: DEFAULT_APPOINTMENT_DISPLAY,
  SocialRubriquePaie: DEFAULT_APPOINTMENT_DISPLAY,
  PlanningRubriquePersonnalise: DEFAULT_APPOINTMENT_DISPLAY,
});

const getRuntimeAppointmentDisplayConfig = (
  config: AppointmentDisplayConfig
): AppointmentDisplayConfig =>
  config.primaryFields.length > 0 || config.secondaryFields.length > 0
    ? config
    : DEFAULT_APPOINTMENT_DISPLAY;

const getRuntimeAppointmentDisplays = (
  configs: Partial<AppointmentDisplayConfigByType>
): Partial<AppointmentDisplayConfigByType> => {
  const displays: Partial<AppointmentDisplayConfigByType> = {};
  APPOINTMENT_DISPLAY_TYPES.forEach(({ value: type }) => {
    const config = configs[type];
    if (config) displays[type] = getRuntimeAppointmentDisplayConfig(config);
  });
  return displays;
};

const toAppointmentFieldPlacements = (
  rows: string[][],
  positionMax: number
): AppointmentFieldPlacement[] =>
  rows.flatMap((row, rowIndex) =>
    row.slice(0, positionMax).map((CodeChamp, position) => ({
      CodeChamp,
      Ligne: rowIndex + 1,
      Position: position + 1,
    }))
  );

const toPcAppointmentFieldPlacements = (
  rows: string[][],
  imageFieldCode: string | undefined,
  secondaryImageSplitIndex?: number
): AppointmentFieldPlacement[] => {
  const primaryFields = rows[0] ?? [];
  const secondaryFields = rows[1] ?? [];
  const imageIndex = imageFieldCode ? primaryFields.indexOf(imageFieldCode) : -1;
  const splitIndex =
    imageIndex < 0
      ? 0
      : Math.max(
          0,
          Math.min(
            secondaryImageSplitIndex ?? Math.min(imageIndex, secondaryFields.length),
            imageIndex,
            secondaryFields.length
          )
        );

  return [
    ...toAppointmentFieldPlacements([primaryFields], 3),
    ...secondaryFields.map((CodeChamp, index) => ({
      CodeChamp,
      Ligne: 2,
      Position:
        imageIndex < 0 || index < splitIndex
          ? index + 1
          : imageIndex + 2 + index - splitIndex,
    })),
  ];
};

// --- Helpers localStorage sécurisés ---
const getStoredValue = <T,>(key: string, defaultValue: T): T => {
  if (typeof window === 'undefined' || !window.localStorage) return defaultValue;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return defaultValue;
    return JSON.parse(raw) as T;
  } catch {
    const raw = window.localStorage.getItem(key);
    if (raw === 'true') return true as unknown as T;
    if (raw === 'false') return false as unknown as T;
    return (raw as unknown as T) ?? defaultValue;
  }
};

const setStoredValue = <T,>(key: string, value: T): void => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Erreur lors de l'écriture dans localStorage (${key}) :`, error);
  }
};

// --- Normalisation de la configuration d'affichage ---
const normalizeAppointmentDisplayConfig = (config: any): AppointmentDisplayConfig => {
  const readField = (field: any) => {
    if (typeof field === 'string') return { code: field, special: false, libelle: undefined };
    if (!field || typeof field !== 'object') return null;
    const code = field.CodeChamp ?? field.code ?? field.Code ?? field.field;
    if (typeof code !== 'string' || !code) return null;
    return {
      code,
      special: field.CaractereSpecial === true || field.estCaractereSpecial === true,
      libelle: field?.libelle ?? field.Libelle ?? field.label,
    };
  };

  const readFieldList = (value: any): Array<{ code: string; special: boolean; libelle?: string }> => {
    if (!Array.isArray(value)) return [];
    return value
      .flatMap((field) => (Array.isArray(field) ? readFieldList(field) : [readField(field)]))
      .filter((field): field is { code: string; special: boolean; libelle?: string } => field !== null);
  };

  const readColumn = (column: 'primaryFields' | 'secondaryFields') => {
    const rawColumn = config?.[column];
    const value =
      rawColumn && typeof rawColumn === 'object' && !Array.isArray(rawColumn)
        ? rawColumn.lignes
        : rawColumn;
    return readFieldList(value).map(({ code }) => code);
  };

  const readRows = (column: 'primaryFields' | 'secondaryFields') => {
    const rawColumn = config?.[column];
    const rawRows =
      rawColumn && typeof rawColumn === 'object' && !Array.isArray(rawColumn)
        ? rawColumn.lignes
        : rawColumn;
    const value = Array.isArray(rawRows) ? rawRows : [];
    if (!value.length) return [];
    if (Array.isArray(value[0])) {
      return value.map((row: any[]) => readFieldList(row).map(({ code }) => code));
    }
    if (typeof value[0] !== 'object') return value.map((field: string) => [field]);

    const rows = new Map<number, Array<{ field: string; position: number }>>();
    value.forEach((field: any) => {
      const parsed = readField(field);
      if (!parsed) return;
      const line = Number(field.Ligne ?? field.line);
      const position = Number(field.Position ?? field.position);
      const rowIndex = Number.isFinite(line) && line > 0 ? line : 1;
      const row = rows.get(rowIndex) || [];
      row.push({ field: parsed.code, position: Number.isFinite(position) ? position : row.length + 1 });
      rows.set(rowIndex, row);
    });

    return [...rows.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, row]) => row.sort((a, b) => a.position - b.position).map(({ field }) => field));
  };

  const allFields = [
    ...readFieldList(
      config?.primaryFields && typeof config.primaryFields === 'object'
        ? config.primaryFields.lignes
        : config?.primaryFields
    ),
    ...readFieldList(
      config?.secondaryFields && typeof config.secondaryFields === 'object'
        ? config.secondaryFields.lignes
        : config?.secondaryFields
    ),
  ];
  const fieldLabels = Object.fromEntries(
    allFields
      .filter(({ libelle }) => typeof libelle === 'string' && libelle.trim())
      .map(({ code, libelle }) => [code, libelle!.trim()])
  );
  const configuredFieldLabels =
    config?.fieldLabels && typeof config.fieldLabels === 'object' && !Array.isArray(config.fieldLabels)
      ? Object.entries(config.fieldLabels).reduce<Record<string, string>>((labels, [code, label]) => {
          if (typeof label === 'string' && label.trim()) labels[code] = label.trim();
          return labels;
        }, {})
      : {};
  const configuredSpecialFields = Array.isArray(config?.specialFields)
    ? config.specialFields.filter((field: unknown): field is string => typeof field === 'string')
    : [];

  return {
    primaryFields: readColumn('primaryFields'),
    secondaryFields: readColumn('secondaryFields'),
    primaryFieldRows: readRows('primaryFields'),
    secondaryFieldRows: readRows('secondaryFields'),
    secondaryImageSplitIndex:
      Number.isInteger(config?.secondaryImageSplitIndex) && config.secondaryImageSplitIndex >= 0
        ? config.secondaryImageSplitIndex
        : undefined,
    specialFields: [
      ...new Set([
        ...configuredSpecialFields,
        ...allFields.filter(({ special }) => special).map(({ code }) => code),
      ]),
    ],
    fieldLabels: { ...configuredFieldLabels, ...fieldLabels },
  };
};

const normalizePcAppointmentDisplaySettings = (
  value: unknown
): PcAppointmentDisplaySettings | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const settings = value as Record<string, unknown>;
  if (!Array.isArray(settings.fields) || !Array.isArray(settings.config)) return null;

  const fields = normalizeAppointmentFieldOptions(settings.fields);
  if (fields.length !== settings.fields.length) return null;

  const config = settings.config.flatMap((placement): AppointmentFieldPlacement[] => {
    if (!placement || typeof placement !== 'object' || Array.isArray(placement)) return [];
    const item = placement as Record<string, unknown>;
    if (
      typeof item.CodeChamp !== 'string' ||
      !item.CodeChamp ||
      typeof item.Ligne !== 'number' ||
      !Number.isInteger(item.Ligne) ||
      item.Ligne < 1 ||
      item.Ligne > 2 ||
      typeof item.Position !== 'number' ||
      !Number.isInteger(item.Position) ||
      item.Position < 1
    ) {
      return [];
    }

    return [{ CodeChamp: item.CodeChamp, Ligne: item.Ligne, Position: item.Position }];
  });
  if (config.length !== settings.config.length) return null;

  return { fields, config };
};

const normalizePcAppointmentDisplayConfig = (
  placements: AppointmentFieldPlacement[],
  imageFieldCode?: string
): AppointmentDisplayConfig => {
  const config = normalizeAppointmentDisplayConfig({
    primaryFields: placements.filter((placement) => placement.Ligne === 1),
    secondaryFields: placements.filter((placement) => placement.Ligne === 2),
  });
  const imagePlacement = placements.find(
    (placement) => placement.CodeChamp === imageFieldCode && placement.Ligne === 1
  );
  const secondaryFields = placements
    .filter((placement) => placement.Ligne === 2)
    .sort((a, b) => a.Position - b.Position);

  return {
    ...config,
    secondaryImageSplitIndex: imagePlacement
      ? secondaryFields.filter((placement) => placement.Position < imagePlacement.Position).length
      : undefined,
  };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const normalizePlanningEventConfig = (
  value: unknown,
  typeSupport: TypeSupport,
  imageFieldCode?: string
): AppointmentDisplayConfig | null => {
  if (!isRecord(value)) return null;

  if (typeSupport === 'MOBILE') {
    const primaryFields = value.primaryFields;
    const secondaryFields = value.secondaryFields;
    if (
      !isRecord(primaryFields) ||
      !Array.isArray(primaryFields.lignes) ||
      !isRecord(secondaryFields) ||
      !Array.isArray(secondaryFields.lignes)
    ) {
      return null;
    }

    return normalizeAppointmentDisplayConfig(value);
  }

  const pcFields = value.pcFields;
  if (!isRecord(pcFields) || !Array.isArray(pcFields.lignes)) return null;
  const getFieldPosition = (field: unknown, fallback: number) => {
    if (!isRecord(field)) return fallback;
    const position = Number(field.Position ?? field.position);
    return Number.isInteger(position) && position > 0 ? position : fallback;
  };
  const getFieldCode = (field: unknown) => {
    if (typeof field === 'string') return field;
    if (!isRecord(field)) return undefined;
    const code = field.CodeChamp ?? field.code ?? field.Code;
    return typeof code === 'string' ? code : undefined;
  };
  const sortedRows = pcFields.lignes
    .slice(0, 2)
    .map((row) =>
      Array.isArray(row)
        ? row
            .map((field, index) => ({ field, index }))
            .sort(
              (a, b) =>
                getFieldPosition(a.field, a.index + 1) -
                getFieldPosition(b.field, b.index + 1)
            )
            .map(({ field }) => field)
        : row
    );
  const rawPrimaryFields = Array.isArray(sortedRows[0]) ? sortedRows[0] : [];
  const rawSecondaryFields = Array.isArray(sortedRows[1]) ? sortedRows[1] : [];
  const config = normalizeAppointmentDisplayConfig({
    primaryFields: { lignes: [rawPrimaryFields] },
    secondaryFields: { lignes: [rawSecondaryFields] },
  });
  const primaryFields = config.primaryFieldRows?.[0] ?? config.primaryFields;
  const secondaryFields = config.secondaryFieldRows?.[0] ?? config.secondaryFields;
  const imageIndex = imageFieldCode ? primaryFields.indexOf(imageFieldCode) : -1;
  const rawImageField = imageFieldCode
    ? rawPrimaryFields.find((field) => getFieldCode(field) === imageFieldCode)
    : undefined;
  const imagePosition =
    imageIndex === -1 || rawImageField === undefined
      ? undefined
      : getFieldPosition(rawImageField, imageIndex + 1);
  const hasSecondaryPositions = rawSecondaryFields.some(
    (field, index) => getFieldPosition(field, index + 1) !== index + 1
  );
  const splitIndex =
    imagePosition !== undefined && hasSecondaryPositions
      ? rawSecondaryFields.filter(
          (field, index) => getFieldPosition(field, index + 1) < imagePosition
        ).length
      : Math.min(imageIndex, secondaryFields.length);
  return {
    ...config,
    secondaryImageSplitIndex:
      imageIndex === -1
        ? undefined
        : Math.min(splitIndex, imageIndex, secondaryFields.length),
  };
};

const createEmptyPlanningEventConfig = (
  typeSupport: TypeSupport,
  limits: unknown
): AppointmentDisplayConfig => {
  const limitSettings = isRecord(limits) ? limits : {};
  const readLimit = (
    key: string,
    property: 'ligneMax' | 'positionMax',
    fallback: number
  ) => {
    const zoneLimits = limitSettings[key];
    if (!isRecord(zoneLimits)) return fallback;
    const value = zoneLimits[property];
    return typeof value === 'number' && value > 0 ? value : fallback;
  };

  if (typeSupport === 'MOBILE') {
    return normalizeAppointmentDisplayConfig({
      primaryFields: {
        lignes: [],
        ligneMax: readLimit('Mobile_primary', 'ligneMax', 5),
        positionMax: readLimit('Mobile_primary', 'positionMax', 3),
      },
      secondaryFields: {
        lignes: [],
        ligneMax: readLimit('Mobile_secondary', 'ligneMax', 5),
        positionMax: readLimit('Mobile_secondary', 'positionMax', 2),
      },
    });
  }

  return normalizePlanningEventConfig(
    {
      pcFields: {
        lignes: [],
        ligneMax: readLimit('PC', 'ligneMax', 2),
        positionMax: readLimit('PC', 'positionMax', 3),
      },
    },
    'PC'
  ) ?? DEFAULT_APPOINTMENT_DISPLAY;
};

const normalizePlanningDisplayResponse = (
  value: unknown,
  typeSupport: TypeSupport,
  requestedType?: AppointmentDisplayType
): { fields: AppointmentFieldOption[]; configs: Partial<AppointmentDisplayConfigByType> } | null => {
  if (!isRecord(value)) return null;
  const response = value as Partial<PlanningAffichageApiResponse> & Record<string, unknown>;
  if (response.typeSupport && response.typeSupport !== typeSupport) return null;

  const rawFields = response.availableFields ?? response.fields;
  if (!Array.isArray(rawFields)) return null;
  const fields = normalizeAppointmentFieldOptions(rawFields);
  if (fields.length !== rawFields.length) return null;
  const imageFieldCode = getAppointmentImageFieldCode(fields);

  const configs: Partial<AppointmentDisplayConfigByType> = {};
  const rawConfigs = response.configs;
  const isConfigDictionary =
    isRecord(rawConfigs) &&
    !('primaryFields' in rawConfigs) &&
    !('pcFields' in rawConfigs) &&
    Object.keys(rawConfigs).every((key) =>
      APPOINTMENT_DISPLAY_TYPES.some(({ value: eventType }) => eventType === key.trim())
    );

  if (requestedType) {
    const matchingConfig = isRecord(rawConfigs)
      ? Object.entries(rawConfigs).find(([key]) => key.trim() === requestedType)?.[1]
      : undefined;
    const selectedConfig = matchingConfig !== undefined
      ? matchingConfig
      : rawConfigs;
    const directConfig = response.config ?? response.displayConfig ?? response;
    let normalized =
      normalizePlanningEventConfig(selectedConfig, typeSupport, imageFieldCode) ??
      (typeSupport === 'MOBILE' &&
      isRecord(directConfig) &&
      directConfig.primaryFields !== undefined &&
      directConfig.secondaryFields !== undefined
        ? normalizeAppointmentDisplayConfig(directConfig)
        : null);
    if (!normalized &&
      typeSupport === 'PC' &&
      Array.isArray(response.config) &&
      Array.isArray(response.fields)
    ) {
      const legacySettings = normalizePcAppointmentDisplaySettings(response);
      if (legacySettings) {
        normalized = normalizePcAppointmentDisplayConfig(
          legacySettings.config,
          getAppointmentImageFieldCode(legacySettings.fields)
        );
      }
    }
    if (!normalized && (isConfigDictionary || response.configs === undefined)) {
      normalized = createEmptyPlanningEventConfig(typeSupport, response.limits);
    }
    if (normalized) configs[requestedType] = normalized;
  } else if (isConfigDictionary && isRecord(rawConfigs)) {
    APPOINTMENT_DISPLAY_TYPES.forEach(({ value: eventType }) => {
      const matchingConfig = Object.entries(rawConfigs).find(
        ([key]) => key.trim() === eventType
      );
      if (!matchingConfig) return;
      const normalized = normalizePlanningEventConfig(
        matchingConfig[1],
        typeSupport,
        imageFieldCode
      );
      if (normalized) configs[eventType] = normalized;
    });
  }

  if (Object.keys(configs).length === 0) return null;
  return { fields, configs };
};

// --- Types du Context ---
type CalendarViewContextValue = {
  // Préférences & paramètres
  isDisplayWeekend: boolean;
  setIsDisplayWeekend: (v: boolean) => Promise<boolean>;
  includeWeekend: boolean;
  setIncludeWeekend: (v: boolean) => void;
  isExpanded: boolean;
  setIsExpanded: (v: boolean) => void;
  isFullDay: boolean;
  setIsFullDay: (v: boolean) => Promise<boolean>;
  respectNonWorkingDays: boolean;
  setRespectNonWorkingDays: (v: boolean) => void;
  tagPlacement: 'hover' | 'fixed';
  setTagPlacement: (v: 'hover' | 'fixed') => Promise<boolean>;
  overlapDisplayMode: 'button' | 'count';
  setOverlapDisplayMode: (v: 'button' | 'count') => Promise<boolean>;
  getParametres: () => Promise<void>;
  setParametre: (idParametre: string, valeurParametre: string | number | boolean) => Promise<boolean>;

  // Affichage Mobile
  mobileAppointmentDisplay: AppointmentDisplayConfig;
  mobileAppointmentDisplays: AppointmentDisplayConfigByType;
  eventAppointmentDisplay: AppointmentDisplayConfig | null;
  eventAppointmentDisplays: AppointmentDisplayConfigByType;
  appointmentFieldOptions: AppointmentFieldOption[];
  appointmentSettingsLoading: boolean;
  pcChantierDefaultColors: PcChantierDefaultColors | null;
  loadPcChantierDefaultColors: () => Promise<{ success: boolean; message?: string }>;
  savePcChantierDefaultColors: (
    colors: PcChantierDefaultColors
  ) => Promise<{ success: boolean; message?: string }>;
  loadMobileAppointmentSettings: (type: AppointmentDisplayType) => Promise<{ success: boolean; message?: string }>;
  loadPcAppointmentDisplaySettings: (type?: AppointmentDisplayType) => Promise<{ success: boolean; message?: string }>;
  handleSaveMobileAppointmentDisplay: (
    config: AppointmentDisplayConfig,
    type: AppointmentDisplayType
  ) => Promise<{ success: boolean; message?: string }>;
  handleSaveEventAppointmentDisplay: (
    config: AppointmentDisplayConfig,
    type: AppointmentDisplayType
  ) => Promise<{ success: boolean; message?: string }>;

  // Vues & Navigation
  viewType: ViewType;
  setViewType: (v: ViewType) => void;
  isViewDropdownOpen: boolean;
  setIsViewDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  viewDropdownRef: React.RefObject<HTMLDivElement | null>;

  // Modales & États UI
  isMobile: boolean;
  isControlPanelModalOpen: boolean;
  setIsControlPanelModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isFilterModalOpen: boolean;
  setIsFilterModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isSearchOverlayOpen: boolean;
  setIsSearchOverlayOpen: React.Dispatch<React.SetStateAction<boolean>>;
  activeFilters: ActiveFilters;
  setActiveFilters: React.Dispatch<React.SetStateAction<ActiveFilters>>;
  modalInfo: { message: string; color: string } | null;
  setModalInfo: React.Dispatch<React.SetStateAction<{ message: string; color: string } | null>>;
  isNotificationsPanelOpen: boolean;
  setIsNotificationsPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  searchInput: string;
  setSearchInput: React.Dispatch<React.SetStateAction<string>>;
  dimensionSearchInput: string;
  setDimensionsSearchInput: React.Dispatch<React.SetStateAction<string>>;

  // Position calendrier
  selectedDate: number;
  setSelectedDate: React.Dispatch<React.SetStateAction<number>>;
  handleCalendarPositionChange: (position: { date?: number; idPersonnel?: number }) => void;
  lastPositionLoaded: boolean;

  // Config Calendar
  calendarConfigHook: ReturnType<typeof useCalendarConfig>;
  currentCalendarConfig: CalendarConfig | null;
  onCalendarConfigChange: (config: CalendarConfig) => void;
  availableConfigs: CalendarConfig[];
  setAvailableConfigs: React.Dispatch<React.SetStateAction<CalendarConfig[]>>;
  loadConfigs: () => Promise<{success: boolean; data: CalendarConfig[] }>;

  // Constantes calculées
  constants: {
    intervals: typeof DAY_INTERVALS | typeof HALF_DAY_INTERVALS;
  };
};

const CalendarViewContext = createContext<CalendarViewContextValue | null>(null);

type CalendarViewProviderProps = {
  idPlanning: number;
  isMobile: boolean;
  children: ReactNode;
};

export const CalendarViewProvider: React.FC<CalendarViewProviderProps> = ({
  idPlanning,
  isMobile,
  children,
}) => {
  const { hasPermission, currentVueId, setCurrentVueId, user } = useAuth();

  // --- États des préférences persistantes ---
  const [isDisplayWeekend, setIsDisplayWeekendState] = useState<boolean>(() =>
    getStoredValue('isDisplayWeekend', false)
  );
  const [includeWeekend, setIncludeWeekendState] = useState<boolean>(true);
  const [isExpanded, setIsExpandedState] = useState<boolean>(() => getStoredValue('isExpanded', false));
  const [isFullDay, setIsFullDayState] = useState<boolean>(() => getStoredValue('isFullDay', false));
  const [respectNonWorkingDays, setRespectNonWorkingDaysState] = useState<boolean>(true);
  const [tagPlacement, setTagPlacementState] = useState<'hover' | 'fixed'>(() =>
    getStoredValue<'hover' | 'fixed'>('tagPlacement', 'hover')
  );
  const [overlapDisplayMode, setOverlapDisplayModeState] = useState<'button' | 'count'>(() =>
    getStoredValue<'button' | 'count'>('overlapDisplayMode', 'button')
  );

  const [viewType, setViewTypeState] = useState<ViewType>(() => {
    const savedView = getStoredValue<ViewType>('viewType', 'calendar');
    if ((!hasPermission(232, 2) && (savedView === 'chantier-table'))
        || (!hasPermission(231, 2) && (savedView === 'paie-table'))
        || (!hasPermission(233, 2) && (savedView === 'manual-event-table'))
        || (!hasPermission(234, 2) && (savedView === 'employee-table'))
    ) {
      return 'calendar';
    }
    return savedView;
  });

  // --- Helper localStorage seul (pour les états purement locaux) ---
  const updatePersistedState = useCallback(
    <T,>(key: string, setter: React.Dispatch<React.SetStateAction<T>>, value: T) => {
      setter(value);
      setStoredValue(key, value);
    },
    []
  );

  // --- Helper Base de données + State + localStorage (avec rollback en cas d'échec) ---
  const saveDbParameter = useCallback(
    async <T,>(
      idParametre: string,
      dbValue: string | number | boolean,
      storageKey: string,
      setter: React.Dispatch<React.SetStateAction<T>>,
      newValue: T,
      previousValue: T
    ): Promise<boolean> => {
      // Mise à jour optimiste immédiate
      setter(newValue);
      setStoredValue(storageKey, newValue);

      try {
        const response = await parametreService.setPlanningParametre(idParametre, dbValue);
        if (response && response.success === false) {
          console.error(`Erreur lors de l'enregistrement du paramètre ${idParametre} :`, response.message);
          // Rollback si le serveur refuse
          setter(previousValue);
          setStoredValue(storageKey, previousValue);
          return false;
        }
        return true;
      } catch (error) {
        console.error(`Erreur réseau lors de l'enregistrement du paramètre ${idParametre} :`, error);
        // Rollback en cas d'erreur réseau
        setter(previousValue);
        setStoredValue(storageKey, previousValue);
        return false;
      }
    },
    []
  );

  // --- Setters connectés à la base de données ---
  const setIsDisplayWeekend = useCallback(
    (v: boolean) =>
      saveDbParameter('Planning.AffichageWeekEnd', v, 'isDisplayWeekend', setIsDisplayWeekendState, v, isDisplayWeekend),
    [saveDbParameter, isDisplayWeekend]
  );

  const setIsFullDay = useCallback(
    (v: boolean) =>
      saveDbParameter('Planning.AffichageDemiJournée', v, 'isFullDay', setIsFullDayState, v, isFullDay),
    [saveDbParameter, isFullDay]
  );

  const setTagPlacement = useCallback(
    (v: 'hover' | 'fixed') =>
      saveDbParameter('Planning.PositionEtiquette', v, 'tagPlacement', setTagPlacementState, v, tagPlacement),
    [saveDbParameter, tagPlacement]
  );

  const setOverlapDisplayMode = useCallback(
    (v: 'button' | 'count') =>
      saveDbParameter(
        'Planning.AffichageMultiEvenement',
        v,
        'overlapDisplayMode',
        setOverlapDisplayModeState,
        v,
        overlapDisplayMode
      ),
    [saveDbParameter, overlapDisplayMode]
  );

  // --- Fonction générique exposée pour modifier n'importe quel paramètre en base ---
  const setParametre = useCallback(
    async (idParametre: string, valeurParametre: string | number | boolean): Promise<boolean> => {
      switch (idParametre) {
        case 'Planning.AffichageWeekEnd':
          return setIsDisplayWeekend(
            valeurParametre === 1 || valeurParametre === true || valeurParametre === '1' || valeurParametre === 'true'
          );
        case 'Planning.AffichageDemiJournée':
          return setIsFullDay(
            valeurParametre === 1 || valeurParametre === true || valeurParametre === '1' || valeurParametre === 'true'
          );
        case 'Planning.PositionEtiquette':
          return setTagPlacement(valeurParametre as 'hover' | 'fixed');
        case 'Planning.AffichageMultiEvenement':
          return setOverlapDisplayMode(valeurParametre as 'button' | 'count');
        default: {
          try {
            const response = await parametreService.setPlanningParametre(idParametre, valeurParametre);
            return response?.success !== false;
          } catch (error) {
            console.error(`Erreur lors de la modification du paramètre ${idParametre} :`, error);
            return false;
          }
        }
      }
    },
    [setIsDisplayWeekend, setIsFullDay, setTagPlacement, setOverlapDisplayMode]
  );

  // --- Setters purement locaux ---
  const setIncludeWeekend = useCallback(
    (v: boolean) => updatePersistedState('includeWeekend', setIncludeWeekendState, v),
    [updatePersistedState]
  );
  const setIsExpanded = useCallback(
    (v: boolean) => updatePersistedState('isExpanded', setIsExpandedState, v),
    [updatePersistedState]
  );
  const setRespectNonWorkingDays = useCallback(
    (v: boolean) => updatePersistedState('respectNonWorkingDays', setRespectNonWorkingDaysState, v),
    [updatePersistedState]
  );

  const setViewType = useCallback(
    (v: ViewType) => {
      if ((!hasPermission(232, 2) && (v === 'chantier-table'))
        || (!hasPermission(231, 2) && (v === 'paie-table'))
        || (!hasPermission(233, 2) && (v === 'manual-event-table'))
        || (!hasPermission(234, 2) && (v === 'employee-table'))
      ) {
        updatePersistedState('viewType', setViewTypeState, 'calendar' as ViewType);
        return;
      }
      updatePersistedState('viewType', setViewTypeState, v);
    },
    [hasPermission, updatePersistedState]
  );

  // --- Synchronisation initiale des paramètres depuis la base ---
  const getParametres = useCallback(async () => {
    const listeIdParametres = [
      'Planning.AffichageWeekEnd',
      'Planning.AffichageDemiJournée',
      'Planning.PositionEtiquette',
      'Planning.AffichageMultiEvenement',
    ];
    try {
      const response = await parametreService.getPlanningParameters(listeIdParametres);
      if (response?.success && Array.isArray(response.data)) {
        for (const param of response.data) {
          if (param?.idParametre && param?.valeurParametre !== undefined && param?.valeurParametre !== null) {
            switch (param.idParametre) {
              case 'Planning.AffichageWeekEnd':
                updatePersistedState(
                  'isDisplayWeekend',
                  setIsDisplayWeekendState,
                  param.valeurParametre === 1 ||
                    param.valeurParametre === true ||
                    param.valeurParametre === '1' ||
                    param.valeurParametre === 'true'
                );
                break;
              case 'Planning.AffichageDemiJournée':
                updatePersistedState(
                  'isFullDay',
                  setIsFullDayState,
                  param.valeurParametre === 1 ||
                    param.valeurParametre === true ||
                    param.valeurParametre === '1' ||
                    param.valeurParametre === 'true'
                );
                break;
              case 'Planning.PositionEtiquette':
                updatePersistedState(
                  'tagPlacement',
                  setTagPlacementState,
                  param.valeurParametre as 'hover' | 'fixed'
                );
                break;
              case 'Planning.AffichageMultiEvenement':
                updatePersistedState(
                  'overlapDisplayMode',
                  setOverlapDisplayModeState,
                  param.valeurParametre as 'count' | 'button'
                );
                break;
              default:
                console.log(`Paramètre non géré ${param.idParametre} : ${param.valeurParametre}`);
            }
          }
        }
      }
    } catch (error) {
      console.error('Erreur lors de la récupération des paramètres du planning :', error);
    }
  }, [updatePersistedState]);

  // --- Configuration Mobile ---
  const mobileDisplayLoadedRef = useRef(false);
  const [mobileAppointmentDisplay, setMobileAppointmentDisplayState] =
    useState<AppointmentDisplayConfig>(DEFAULT_APPOINTMENT_DISPLAY);
  const [mobileAppointmentDisplays, setMobileAppointmentDisplays] =
    useState<AppointmentDisplayConfigByType>(createDefaultAppointmentDisplays);
  const [eventAppointmentDisplay, setEventAppointmentDisplayState] =
    useState<AppointmentDisplayConfig | null>(() =>
      getStoredValue<AppointmentDisplayConfig | null>('eventAppointmentDisplay', null)
    );
  const [eventAppointmentDisplays, setEventAppointmentDisplays] =
    useState<AppointmentDisplayConfigByType>(createDefaultAppointmentDisplays);
  const [pcChantierDefaultColors, setPcChantierDefaultColors] =
    useState<PcChantierDefaultColors | null>(null);
  const [appointmentFieldOptions, setAppointmentFieldOptions] = useState<AppointmentFieldOption[]>([]);
  const [appointmentSettingsLoading, setAppointmentSettingsLoading] = useState(false);

  const loadPcChantierDefaultColors = useCallback(async (): Promise<{ success: boolean; message?: string }> => {
    try {
      const result = await displaySettingsService.getDisplaySettings();
      const settings = result?.data;
      if (
        result?.success === false ||
        !settings ||
        typeof settings.CouleurFondParDefaut !== 'string' ||
        typeof settings.CouleurBordureParDefaut !== 'string' ||
        typeof settings.CouleurTexteParDefaut !== 'string'
      ) {
        return {
          success: false,
          message: result?.message || "Impossible de charger les couleurs par défaut des chantiers.",
        };
      }

      setPcChantierDefaultColors({
        CouleurFondParDefaut: settings.CouleurFondParDefaut,
        CouleurBordureParDefaut: settings.CouleurBordureParDefaut,
        CouleurTexteParDefaut: settings.CouleurTexteParDefaut,
      });
      return { success: true };
    } catch (error) {
      console.error("Erreur lors du chargement des couleurs par défaut des chantiers :", error);
      return {
        success: false,
        message: "Erreur lors du chargement des couleurs par défaut des chantiers.",
      };
    }
  }, []);

  const savePcChantierDefaultColors = useCallback(
    async (colors: PcChantierDefaultColors): Promise<{ success: boolean; message?: string }> => {
      try {
        const result = await displaySettingsService.updateDisplaySettings(colors);
        if (result?.success === false) {
          return {
            success: false,
            message: result?.message || "Impossible d'enregistrer les couleurs par défaut des chantiers.",
          };
        }

        setPcChantierDefaultColors(colors);
        return { success: true };
      } catch (error) {
        console.error("Erreur lors de l'enregistrement des couleurs par défaut des chantiers :", error);
        return {
          success: false,
          message: error instanceof Error
            ? error.message
            : "Erreur lors de l'enregistrement des couleurs par défaut des chantiers.",
        };
      }
    },
    []
  );

  const handleSaveEventAppointmentDisplay = useCallback(
    async (
      config: AppointmentDisplayConfig,
      type: AppointmentDisplayType
    ): Promise<{ success: boolean; message?: string }> => {
      const previousValue = eventAppointmentDisplays[type];
      const savedConfig = {
        ...config,
        specialFields: appointmentFieldOptions
          .filter((option) => option.CaractereSpecial)
          .map((option) => option.Code),
        fieldLabels: Object.fromEntries(
          appointmentFieldOptions.map((option) => [option.Code, option.Libelle])
        ),
      };
      setEventAppointmentDisplayState(savedConfig);
      setEventAppointmentDisplays((previous) => ({
        ...previous,
        [type]: getRuntimeAppointmentDisplayConfig(savedConfig),
      }));
      setStoredValue('eventAppointmentDisplay', savedConfig);
      try {
        const pcRows = [
          config.primaryFieldRows?.[0] ?? config.primaryFields,
          config.secondaryFieldRows?.[0] ?? config.secondaryFields,
        ];
        const imageFieldCode = getAppointmentImageFieldCode(appointmentFieldOptions);
        const response = await calendarConfigService.savePcAppointmentDisplayConfig({
          typeEvenement: type,
          pcFields: toPcAppointmentFieldPlacements(
            pcRows,
            imageFieldCode,
            config.secondaryImageSplitIndex
          ),
        });
        if (response?.success === false) {
          setEventAppointmentDisplayState(previousValue);
          setEventAppointmentDisplays((previous) => ({ ...previous, [type]: previousValue }));
          setStoredValue('eventAppointmentDisplay', previousValue);
          return {
            success: false,
            message: response.message || "Impossible d'enregistrer l'affichage des événements sur PC.",
          };
        }
        return { success: true };
      } catch (error) {
        console.error("Erreur lors de l'enregistrement de l'affichage des événements PC :", error);
        setEventAppointmentDisplayState(previousValue);
        setEventAppointmentDisplays((previous) => ({ ...previous, [type]: previousValue }));
        setStoredValue('eventAppointmentDisplay', previousValue);
        return {
          success: false,
          message: "Impossible d'enregistrer l'affichage des événements sur PC.",
        };
      }
    },
    [eventAppointmentDisplays, appointmentFieldOptions]
  );

  // --- États UI Volatiles ---
  const [isControlPanelModalOpen, setIsControlPanelModalOpen] = useState(false);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isSearchOverlayOpen, setIsSearchOverlayOpen] = useState(false);
  const [activeFilters, setActiveFilters] = useState<ActiveFilters>({ empty: [] });
  const [modalInfo, setModalInfo] = useState<{ message: string; color: string } | null>(null);
  const [isNotificationsPanelOpen, setIsNotificationsPanelOpen] = useState(false);
  const [searchInput, setSearchInput] = useState<string>('');
  const [dimensionSearchInput, setDimensionsSearchInput] = useState<string>('');

  // --- Dropdown des vues ---
  const [isViewDropdownOpen, setIsViewDropdownOpen] = useState(false);
  const viewDropdownRef = useRef<HTMLDivElement>(null);

  // --- Position Calendrier ---
  const lastPositionStorageKey = `calendar-last-position-${user?.IdPersonnel ?? 'anonymous'}-${idPlanning}`;
  const [selectedDate, setSelectedDate] = useState<number>(() => {
    const today = new Date().setHours(0, 0, 0, 0);
    if (isMobile || typeof window === 'undefined') return today;

    const storedPosition = window.localStorage.getItem(lastPositionStorageKey);
    let storedDate: number | null = null;

    if (storedPosition) {
      try {
        storedDate = Number(JSON.parse(storedPosition).date);
      } catch {
        storedDate = null;
      }
    } else {
      storedDate = Number(window.localStorage.getItem(`calendar-selected-date-${user?.IdPersonnel ?? 'anonymous'}`));
    }

    if (!storedDate || !Number.isFinite(storedDate) || storedDate <= 0) return today;

    const parsedDate = new Date(storedDate);
    return Number.isNaN(parsedDate.getTime()) ? today : parsedDate.setHours(0, 0, 0, 0);
  });

  useEffect(() => {
    if (!Number.isFinite(selectedDate) || selectedDate <= 0) return;
    setStoredValue(lastPositionStorageKey, {
      date: selectedDate,
      idPersonnel: user?.IdPersonnel ?? null,
    });
  }, [user?.IdPersonnel, selectedDate, lastPositionStorageKey]);

  const positionLoadedRef = useRef(false);
  const canSetLastPositionRef = useRef(false);
  const [lastPositionLoaded, setLastPositionLoaded] = useState(false);
  const pendingPositionRef = useRef<number | null>(null);
  const positionSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const saveLastPosition = useCallback(
    (position: { date: number; idPersonnel: number }) => {
      console.log('saveLastPosition called with:', position);
      if (isMobile || !canSetLastPositionRef.current) return;

      console.log('Saving last position for user:', position);
      pendingPositionRef.current = position.date;
      if (positionSaveTimeoutRef.current) clearTimeout(positionSaveTimeoutRef.current);

      positionSaveTimeoutRef.current = setTimeout(() => {
        const pendingPosition = pendingPositionRef.current;
        if (!pendingPosition) return;
        void calendarConfigService
          .setLastPositionForUser(pendingPosition)
          .then((response) => {
            if (response?.success === false) {
              console.error('Erreur lors de l’enregistrement de la dernière position du calendrier :', response.message);
            }
          })
          .catch((error) => {
            console.error('Erreur lors de l’enregistrement de la dernière position du calendrier :', error);
          });
      }, 1000);
    },
    [isMobile]
  );

  useEffect(() => {
    if (!idPlanning || idPlanning <= 0 || !user?.IdPersonnel) return;

    let cancelled = false;
    positionLoadedRef.current = false;
    canSetLastPositionRef.current = false;
    setLastPositionLoaded(false);

    const loadLastPosition = async () => {
      if (isMobile) {
        setSelectedDate(new Date().setHours(0, 0, 0, 0));
        positionLoadedRef.current = true;
        setLastPositionLoaded(true);
        return;
      }

      
      try {
        const response = await calendarConfigService.getLastPositionForUser();
        if (cancelled) return;

        canSetLastPositionRef.current = response?.data?.canSetLastPosition === true;

        if (response?.success && response.data == null) {
          setSelectedDate(new Date().setHours(0, 0, 0, 0));
          return;
        }

        const position = response?.data;
        const date = Number(
          position?.date ??
            position?.Date ??
            position?.DatePosition ??
            position?.dernierePosition ??
            position?.DernierePosition
        );
        const employeeId = Number(position?.idPersonnel ?? position?.IdPersonnel ?? position?.IdEmploye);

        if (response?.success && Number.isFinite(date) && date > 0) {
          setSelectedDate(new Date(date).setHours(0, 0, 0, 0));
          
        }
      } catch (error) {
        console.error('Erreur lors de la récupération de la dernière position du calendrier :', error);
      } finally {
        if (!cancelled) {
          positionLoadedRef.current = true;
          setLastPositionLoaded(true);
        }
      }
    };

    void loadLastPosition();
    return () => {
      cancelled = true;
      if (positionSaveTimeoutRef.current) clearTimeout(positionSaveTimeoutRef.current);
    };
  }, [idPlanning, isMobile, lastPositionStorageKey, user?.IdPersonnel]);

  const handleCalendarPositionChange = useCallback(
    (position: { date?: number; idPersonnel?: number }) => {
      const date = position.date ?? selectedDate;
      const idPersonnel = position.idPersonnel ?? user?.IdPersonnel ?? null;
      if (
        !positionLoadedRef.current ||
        !Number.isFinite(date) ||
        idPersonnel === null ||
        !Number.isFinite(idPersonnel) ||
        idPersonnel <= 0
      ) {
        return;
      }
      setSelectedDate(date);
      saveLastPosition({ date, idPersonnel });
    },
    [saveLastPosition, selectedDate]
  );

  useEffect(() => {
    if (!positionLoadedRef.current || !Number.isFinite(selectedDate) || !user?.IdPersonnel) return;
    saveLastPosition({ date: selectedDate, idPersonnel: user.IdPersonnel });
  }, [saveLastPosition, selectedDate, user?.IdPersonnel]);

  useEffect(
    () => () => {
      if (positionSaveTimeoutRef.current) clearTimeout(positionSaveTimeoutRef.current);
    },
    []
  );

  // --- Hook de configuration existant ---
  const [currentCalendarConfig, setCurrentCalendarConfig] = useState<CalendarConfig | null>(null);
  const calendarConfigHook = useCalendarConfig({ user: user as User, idPlanning, setCurrentCalendarConfig });

  useEffect(() => {
    if (viewType !== 'calendar' || currentVueId === null || currentVueId <= 0 || isMobile) return;
    if (currentCalendarConfig?.IdPlanningVue === currentVueId) return;

    void calendarConfigHook.loadConfigs();
  }, [currentCalendarConfig?.IdPlanningVue, currentVueId, isMobile, viewType, calendarConfigHook.loadConfigs]);

  useEffect(() => {
    if (
      !isControlPanelModalOpen ||
      typeof window === 'undefined' ||
      window.sessionStorage.getItem('activeSettingsCategory') !== 'calendarConfigurations'
    ) {
      return;
    }

    void calendarConfigHook.loadConfigs();
  }, [isControlPanelModalOpen, calendarConfigHook.loadConfigs]);

  // --- Chargement & sauvegarde mobile ---
  useEffect(() => {
    let cancelled = false;

    const loadMobileAppointmentDisplay = async () => {
      if (!isMobile || !user?.IdPersonnel) return;
      const result = await calendarConfigService.getMobileAppointmentDisplayConfig();
      if (cancelled) return;

      const responseData = result?.data ?? result;
      const settings = normalizePlanningDisplayResponse(responseData, 'MOBILE');
      if (result?.success !== false && settings) {
        setAppointmentFieldOptions(settings.fields);
        setMobileAppointmentDisplays((previous) => ({
          ...previous,
          ...getRuntimeAppointmentDisplays(settings.configs),
        }));
        setMobileAppointmentDisplayState(settings.configs.Chantier ?? DEFAULT_APPOINTMENT_DISPLAY);
      } else if (result?.success && isRecord(responseData)) {
        const config = responseData.config ?? responseData.displayConfig ?? responseData;
        if (
          isRecord(config) &&
          config.primaryFields !== undefined &&
          config.secondaryFields !== undefined
        ) {
          setMobileAppointmentDisplayState(normalizeAppointmentDisplayConfig(config));
          setMobileAppointmentDisplays((previous) => ({
            ...previous,
            Chantier: getRuntimeAppointmentDisplayConfig(normalizeAppointmentDisplayConfig(config)),
          }));
        } else {
          setMobileAppointmentDisplayState(DEFAULT_APPOINTMENT_DISPLAY);
        }
      } else {
        setMobileAppointmentDisplayState(DEFAULT_APPOINTMENT_DISPLAY);
      }
      mobileDisplayLoadedRef.current = true;
    };

    void loadMobileAppointmentDisplay();
    return () => {
      cancelled = true;
    };
  }, [user?.IdPersonnel, currentCalendarConfig?.IdPlanningVue, isMobile]);

  const loadMobileAppointmentSettings = useCallback(async (type: AppointmentDisplayType): Promise<{ success: boolean; message?: string }> => {
    if (!user?.IdPersonnel) {
      return {
        success: false,
        message: 'Impossible de charger les paramètres des rendez-vous mobiles : utilisateur non défini.',
      };
    }
    setAppointmentSettingsLoading(true);
    try {
      const result = await calendarConfigService.getMobileAppointmentDisplayConfigSettings(type);
      const responseData = result?.data ?? result;
      const settings = normalizePlanningDisplayResponse(responseData, 'MOBILE', type);
      if (result?.success === false || !settings?.configs[type]) {
        return {
          success: false,
          message: result?.message ||
            `Réponse API invalide ou configuration absente pour le type mobile ${type}.`,
        };
      }

      const displayConfig = settings.configs[type];
      setAppointmentFieldOptions(settings.fields);
      setMobileAppointmentDisplayState(displayConfig);
      setMobileAppointmentDisplays((previous) => ({
        ...previous,
        [type]: getRuntimeAppointmentDisplayConfig(displayConfig),
      }));
      mobileDisplayLoadedRef.current = true;
      return { success: true };
    } catch (error) {
      console.error("Erreur lors du chargement des paramètres d'affichage mobile :", error);
      return {
        success: false,
        message: "Erreur lors du chargement des paramètres d'affichage mobile.",
      };
    } finally {
      setAppointmentSettingsLoading(false);
    }
  }, [user?.IdPersonnel]);

  const loadPcAppointmentDisplaySettings = useCallback(async (type?: AppointmentDisplayType): Promise<{ success: boolean; message?: string }> => {
    setAppointmentSettingsLoading(true);
    try {
      const result = await calendarConfigService.getPcAppointmentDisplaySettings(type);
      const responseData = result?.data ?? result;
      const settings = normalizePlanningDisplayResponse(responseData, 'PC', type);
      if (result?.success === false || !settings) {
        return {
          success: false,
          message: result?.message || "Réponse invalide lors du chargement des réglages d'affichage PC.",
        };
      }

      setAppointmentFieldOptions(settings.fields);
      setEventAppointmentDisplays((previous) => ({
        ...previous,
        ...getRuntimeAppointmentDisplays(settings.configs),
      }));
      const displayConfig = type
        ? settings.configs[type]
        : settings.configs.Chantier;
      if (displayConfig) {
        setEventAppointmentDisplayState(displayConfig);
        setStoredValue('eventAppointmentDisplay', displayConfig);
      }

      return { success: true };
    } catch (error) {
      console.error("Erreur lors du chargement des réglages d'affichage PC :", error);
      return {
        success: false,
        message: "Erreur lors du chargement des réglages d'affichage PC.",
      };
    } finally {
      setAppointmentSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isMobile) return;
    void loadPcAppointmentDisplaySettings().then((result) => {
      if (!result.success) {
        console.error(
          "Erreur lors du chargement des réglages d'affichage PC :",
          result.message
        );
      }
    }).catch((error) => {
      console.error("Erreur lors du chargement des réglages d'affichage PC :", error);
    });
  }, [isMobile, loadPcAppointmentDisplaySettings]);

  const handleSaveMobileAppointmentDisplay = useCallback(
    async (
      config: AppointmentDisplayConfig,
      type: AppointmentDisplayType
    ): Promise<{ success: boolean; message?: string }> => {
      setMobileAppointmentDisplayState(config);
      setMobileAppointmentDisplays((previous) => ({
        ...previous,
        [type]: getRuntimeAppointmentDisplayConfig(config),
      }));

      if (!mobileDisplayLoadedRef.current || !user?.IdPersonnel) {
        return {
          success: false,
          message:
            'Impossible de sauvegarder la configuration des rendez-vous mobiles : utilisateur non défini ou configuration non chargée.',
        };
      }

      const result = await calendarConfigService.saveMobileAppointmentDisplayConfig({
        idPersonnel: user.IdPersonnel,
        typeEvenement: type,
        primaryFields: toAppointmentFieldPlacements(
          config.primaryFieldRows || config.primaryFields.map((field) => [field]),
          3
        ),
        secondaryFields: toAppointmentFieldPlacements(
          config.secondaryFieldRows || config.secondaryFields.map((field) => [field]),
          2
        ),
      });

      if (!result?.success) {
        return {
          success: false,
          message: result?.message || 'Erreur lors de la sauvegarde de la configuration des rendez-vous mobiles.',
        };
      }

      return { success: true };
    },
    [user?.IdPersonnel]
  );

  const onCalendarConfigChange = useCallback(
    (config: CalendarConfig) => {
      calendarConfigService
        .setLastVueForUser(config.IdPlanningVue || -1)
        .then(() => {
          axiosAgent.defaults.headers.common['X-PlanningVue-Id'] = config.IdPlanningVue;
          setCurrentCalendarConfig(config);
          setCurrentVueId(config.IdPlanningVue || 0);
        })
        .catch((error) => {
          console.error('Error setting last view for user:', error);
        });
    },
    [setCurrentVueId]
  );

  // --- Effets UI ---
  useEffect(() => {
    setSearchInput('');
    setActiveFilters({ empty: [] });
  }, [viewType]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (isViewDropdownOpen && viewDropdownRef.current && !viewDropdownRef.current.contains(event.target as Node)) {
        setIsViewDropdownOpen(false);
      }
    };

    if (isViewDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isViewDropdownOpen]);

  useEffect(() => {
    if (isMobile) {
      updatePersistedState('viewType', setViewTypeState, 'calendar' as ViewType);
    }
  }, [isMobile, updatePersistedState]);

  const value = useMemo<CalendarViewContextValue>(
    () => ({
      isDisplayWeekend,
      setIsDisplayWeekend,
      includeWeekend,
      setIncludeWeekend,
      isExpanded,
      setIsExpanded,
      isFullDay,
      setIsFullDay,
      respectNonWorkingDays,
      setRespectNonWorkingDays,
      tagPlacement,
      setTagPlacement,
      overlapDisplayMode,
      setOverlapDisplayMode,
      getParametres,
      setParametre,

      mobileAppointmentDisplay,
      mobileAppointmentDisplays,
      eventAppointmentDisplay,
      eventAppointmentDisplays,
      pcChantierDefaultColors,
      loadPcChantierDefaultColors,
      savePcChantierDefaultColors,
      appointmentFieldOptions,
      appointmentSettingsLoading,
      loadMobileAppointmentSettings,
      loadPcAppointmentDisplaySettings,
      handleSaveMobileAppointmentDisplay,
      handleSaveEventAppointmentDisplay,

      viewType,
      setViewType,
      isViewDropdownOpen,
      setIsViewDropdownOpen,
      viewDropdownRef,

      isMobile,
      isControlPanelModalOpen,
      setIsControlPanelModalOpen,
      isFilterModalOpen,
      setIsFilterModalOpen,
      isSearchOverlayOpen,
      setIsSearchOverlayOpen,
      activeFilters,
      setActiveFilters,
      selectedDate,
      setSelectedDate,
      handleCalendarPositionChange,
      lastPositionLoaded,
      modalInfo,
      setModalInfo,
      isNotificationsPanelOpen,
      setIsNotificationsPanelOpen,
      searchInput,
      setSearchInput,
      dimensionSearchInput,
      setDimensionsSearchInput,

      calendarConfigHook,
      currentCalendarConfig,
      onCalendarConfigChange,
      availableConfigs: calendarConfigHook.configs,
      setAvailableConfigs: calendarConfigHook.setConfigs,
      loadConfigs: calendarConfigHook.loadConfigs,

      constants: {
        intervals: isFullDay ? DAY_INTERVALS : HALF_DAY_INTERVALS,
      },
    }),
    [
      isDisplayWeekend,
      setIsDisplayWeekend,
      includeWeekend,
      setIncludeWeekend,
      isExpanded,
      setIsExpanded,
      isFullDay,
      setIsFullDay,
      respectNonWorkingDays,
      setRespectNonWorkingDays,
      tagPlacement,
      setTagPlacement,
      overlapDisplayMode,
      setOverlapDisplayMode,
      getParametres,
      setParametre,
      mobileAppointmentDisplay,
      mobileAppointmentDisplays,
      eventAppointmentDisplay,
      eventAppointmentDisplays,
      pcChantierDefaultColors,
      loadPcChantierDefaultColors,
      appointmentFieldOptions,
      appointmentSettingsLoading,
      loadMobileAppointmentSettings,
      loadPcAppointmentDisplaySettings,
      handleSaveMobileAppointmentDisplay,
      handleSaveEventAppointmentDisplay,
      viewType,
      setViewType,
      isViewDropdownOpen,
      isMobile,
      isControlPanelModalOpen,
      isFilterModalOpen,
      isSearchOverlayOpen,
      activeFilters,
      selectedDate,
      handleCalendarPositionChange,
      lastPositionLoaded,
      modalInfo,
      isNotificationsPanelOpen,
      searchInput,
      dimensionSearchInput,
      calendarConfigHook,
      currentCalendarConfig,
      onCalendarConfigChange,
    ]
  );

  return <CalendarViewContext.Provider value={value}>{children}</CalendarViewContext.Provider>;
};

export const useCalendarView = (): CalendarViewContextValue => {
  const context = useContext(CalendarViewContext);
  if (!context) {
    throw new Error('useCalendarView doit être utilisé à l’intérieur d’un CalendarViewProvider');
  }
  return context;
};