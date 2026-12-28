import type { Dispatch, SetStateAction } from "react";
import type { CalendarConfig, DayType, Equipe, User } from "./index";

export interface ApiOperationResult<TData = unknown> {
  success?: boolean;
  data?: TData;
  message?: string;
  error?: boolean | number | string;
  checkRequired?: boolean;
  expiresIn?: number;
}

export interface ControlPanelActionResult<TData = unknown> extends ApiOperationResult<TData> {
  success: boolean;
}

export interface NonWorkingDate {
  Id: number;
  TypeJourCode: string;
}

export interface NonWorkingDateDisplay extends Partial<NonWorkingDate> {
  id?: number;
  TypeJourCode: string;
}

export interface NewDayTypePayload {
  Libelle: string;
  CouleurFond: string;
  CouleurTexte: string;
  isBold: boolean;
  isItalic: boolean;
  IdPlanningVue: number;
}

export interface DayTypeSettings {
  id: string;
  type: "day-type-settings";
  dayTypes: DayType[];
  calendarViews: CalendarConfig[];
  currentViewId: number | null;
  canEdit: boolean;
  canDelete: boolean;
  canAdd: boolean;
  fetchCalendarViews: () => Promise<ApiOperationResult<CalendarConfig[]>>;
  fetchDayTypes: (planningVueId?: number | null) => Promise<ApiOperationResult<DayType[]>>;
  onAddDayType: (newType: NewDayTypePayload) => Promise<ControlPanelActionResult>;
  onUpdateDayType: (updatedType: DayType) => Promise<ControlPanelActionResult>;
  onDeleteDayType: (id: string, numberDayCheck: number) => Promise<ControlPanelActionResult>;
  onCheckDeleteDayType: (
    id: string
  ) => Promise<ControlPanelActionResult & { checkRequired: boolean }>;
  onReorderDayTypes: (
    orderedDayTypes: DayType[],
    idPlanningVue?: number | null
  ) => Promise<ControlPanelActionResult>;
  onLockDayType?: (id: string, locked: boolean, isSystem: boolean) => Promise<void>;
  onSetDayTypeLock?: (params: {
    id: string;
    isLocked: boolean;
    isSystem: boolean;
  }) => Promise<void>;
}

export interface NonWorkingDatesSettings {
  id: string;
  type: "custom-non-working-dates";
  nonWorkingDates: Record<string, NonWorkingDate>;
  canEdit: boolean;
  canDelete: boolean;
  canAdd: boolean;
  setNonWorkingDates: Dispatch<SetStateAction<Record<string, NonWorkingDate>>>;
  addNonWorkingDatesToPlanning?: (
    timestamp: number,
    typeJourCode: string
  ) => Promise<ControlPanelActionResult<number | string>>;
  removeNonWorkingDatesFromPlanning?: (
    id: number | string
  ) => Promise<ControlPanelActionResult>;
  updateNonWorkingDate?: (params: {
    id: number | string;
    date: Date;
    typeJourCode: string;
  }) => Promise<ControlPanelActionResult>;
  getAvailablesYearForNonWorkingDate?: () => Promise<number[] | ApiOperationResult<number[]>>;
  fetchAvailableYears?: () => Promise<number[] | ApiOperationResult<number[]>>;
  fetchNonWorkingDays?: (
    years: number[],
    typeJourCode?: string
  ) => Promise<ApiOperationResult>;
  fetchNonWorkingDates?: (
    years: number[],
    typeJourCode?: string
  ) => Promise<ApiOperationResult>;
  dayTypes?: DayType[];
  dayTypesOptions?: DayType[];
  availableYears?: number[];
}

export interface TeamSettings {
  id: string;
  type: "team-settings";
  canEdit: boolean;
  canDelete: boolean;
  canAdd: boolean;
  initialTeams: Record<number, Equipe>;
  onAddTeam: (team: Pick<Equipe, "Nom">) => Promise<ApiOperationResult>;
  onUpdateTeam: (team: Equipe) => Promise<ApiOperationResult>;
  onDeleteTeam: (id: number, count: number) => Promise<ApiOperationResult>;
  onCheckDeleteTeam: (id: number) => Promise<ApiOperationResult>;
  fetchEquipes: () => Promise<unknown>;
  lockEquipe: (
    id: number,
    nomPersonnel: string
  ) => Promise<ApiOperationResult<{ isLocked?: boolean; expiresIn?: number }>>;
  unlockEquipe: (id: number) => Promise<ApiOperationResult>;
}

export type TeamAssignment =
  | number
  | string
  | null
  | {
      Id?: number | string;
      id?: number | string;
      IdEquipe?: number | string;
      Nom?: string;
      nom?: string;
      Libelle?: string;
    };

export type TeamManagementEmployee = Omit<User, "Equipe" | "IdEquipe" | "isLocked"> & {
  Equipe: TeamAssignment;
  IdEquipe?: TeamAssignment;
  EquipeId?: TeamAssignment;
  idEquipe?: TeamAssignment;
  equipe_id?: TeamAssignment;
  equipe?: TeamAssignment;
  EquipeNom?: string;
  NomEquipe?: string;
  Code?: string;
  Image?: string;
  Actif?: boolean;
  isResponsable?: boolean;
  isActif?: boolean;
  isLocked?: User["isLocked"] | boolean;
};

export interface TeamMembersSettings {
  id: string;
  type: "team-members-settings";
  canAdd: boolean;
  canDelete: boolean;
  globalEmployees: User[];
  lastMercureEvent: { action: string; data: unknown } | null;
  fetAllPersonnel: () => Promise<unknown>;
  fetchTeamMembers: (
    teamId: number
  ) => Promise<ApiOperationResult<TeamManagementEmployee[]>>;
  onAddPersonnelToTeam: (
    teamId: number,
    personnelId: number
  ) => Promise<ApiOperationResult>;
  onRemovePersonnelFromTeam: (
    teamId: number,
    personnelId: number
  ) => Promise<ApiOperationResult>;
  onAddPersonnelDroit: (
    teamId: number,
    personnelIds: number[]
  ) => Promise<ApiOperationResult>;
  onRemovePersonnelDroit: (
    teamId: number,
    personnelIds: number[]
  ) => Promise<ApiOperationResult>;
}

export type DayManagementSetting = DayTypeSettings | NonWorkingDatesSettings;
export type TeamManagementSetting = TeamSettings | TeamMembersSettings;

export interface DayManagementCategory {
  key: "daysManagement";
  items: DayManagementSetting[];
}

export interface TeamManagementCategory {
  key: "teamsManagement";
  items: TeamManagementSetting[];
}
