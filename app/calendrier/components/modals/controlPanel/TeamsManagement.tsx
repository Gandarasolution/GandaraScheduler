import {
  ApiOperationResult,
  Equipe,
  TeamManagementCategory,
  TeamManagementEmployee,
  TeamManagementSetting,
  TeamMembersSettings,
  TeamSettings,
} from "@/app/calendrier/types";
import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { SaveAction } from "./ControlPanelModal";
import {
  MasterDetailSplitLayout,
  CollapsibleCreateForm,
  SelectableEntityRow,
  EmptySelectionPlaceholder,
} from "./ui";
import { Combobox, Loader, TrashIcon } from "../..";
import { UserX, Lock, Crown, Users } from "lucide-react";
import { ComboboxOption } from "../../ui/Combobox";
import { useAuth } from "@/app/calendrier/hooks/utils/AuthContext";
import { getErrorMessage } from "@/app/calendrier/utils/errors";

// ============================================================================
// HELPERS RESPONSABLE & VERROUILLAGE
// ============================================================================
const isTeamLeader = (person: TeamManagementEmployee): boolean => {
  return Boolean(person?.isResponsable);
};

const isEmployeeLocked = (person: TeamManagementEmployee): boolean => {
  if (!person?.isLocked) return false;
  if (typeof person.isLocked === "boolean") return person.isLocked;
  return Boolean(person.isLocked.status);
};

const getEmployeeLockedByName = (person: TeamManagementEmployee): string | null => {
  if (!person?.isLocked || typeof person.isLocked !== "object") return null;
  const legacyName = Reflect.get(person.isLocked, "UpdatedByNom");
  return typeof legacyName === "string"
    ? legacyName
    : person.isLocked.updatedByNom ?? null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const getTeamAssignmentId = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  if (typeof value !== "object") return String(value).trim();
  const id =
    Reflect.get(value, "Id") ??
    Reflect.get(value, "id") ??
    Reflect.get(value, "IdEquipe");
  return id === undefined ? null : String(id).trim();
};

const parseTeamManagementEmployee = (value: unknown): TeamManagementEmployee | null => {
  if (!isRecord(value)) return null;
  const id = Number(value.IdPersonnel);
  if (
    !Number.isFinite(id) ||
    typeof value.Nom !== "string" ||
    typeof value.Prenom !== "string" ||
    (value.Type !== "SALARIE" && value.Type !== "INTERIM") ||
    (value.PoleActivite !== null && typeof value.PoleActivite !== "number")
  ) {
    return null;
  }

  const teamAssignment =
    value.Equipe ??
    value.IdEquipe ??
    value.EquipeId ??
    value.idEquipe ??
    value.equipe_id ??
    value.equipe;
  const teamId = getTeamAssignmentId(teamAssignment);
  const normalizedTeamId = teamId && Number.isFinite(Number(teamId)) ? Number(teamId) : null;
  const lockValue = value.isLocked;
  const isLocked =
    typeof lockValue === "boolean"
      ? lockValue
      : isRecord(lockValue) && typeof lockValue.status === "boolean"
        ? {
            status: lockValue.status,
            expiresAt: typeof lockValue.expiresAt === "number" ? lockValue.expiresAt : undefined,
            updatedById: typeof lockValue.updatedById === "number" ? lockValue.updatedById : null,
            updatedByNom: typeof lockValue.updatedByNom === "string" ? lockValue.updatedByNom : null,
          }
        : undefined;

  return {
    IdPersonnel: id,
    Nom: value.Nom,
    Prenom: value.Prenom,
    Type: value.Type,
    PoleActivite: value.PoleActivite,
    Equipe: normalizedTeamId,
    IdEquipe: normalizedTeamId,
    EquipeId: getTeamAssignmentId(value.EquipeId) ?? undefined,
    idEquipe: getTeamAssignmentId(value.idEquipe) ?? undefined,
    equipe_id: getTeamAssignmentId(value.equipe_id) ?? undefined,
    equipe: getTeamAssignmentId(value.equipe) ?? undefined,
    EquipeNom: typeof value.EquipeNom === "string" ? value.EquipeNom : undefined,
    NomEquipe: typeof value.NomEquipe === "string" ? value.NomEquipe : undefined,
    Code: typeof value.Code === "string" ? value.Code : undefined,
    Image: typeof value.Image === "string" ? value.Image : undefined,
    Actif: typeof value.Actif === "boolean" ? value.Actif : undefined,
    isActif: typeof value.isActif === "boolean" ? value.isActif : undefined,
    isResponsable: typeof value.isResponsable === "boolean" ? value.isResponsable : undefined,
    isLocked,
  };
};

const extractTeamMembersArray = (payload: unknown): TeamManagementEmployee[] | null => {
  let members: unknown;
  if (Array.isArray(payload)) {
    members = payload;
  } else if (isRecord(payload)) {
    members = Array.isArray(payload.data)
      ? payload.data
      : Array.isArray(payload.members)
        ? payload.members
        : payload.personnel;
  }
  if (!Array.isArray(members)) return null;

  const parsedMembers = members.map(parseTeamManagementEmployee);
  return parsedMembers.every(
    (member): member is TeamManagementEmployee => member !== null
  )
    ? parsedMembers
    : null;
};

const getRawPersonTeamId = (person: TeamManagementEmployee): string | null => {
  if (!person) return null;
  const rawEquipe =
    person.Equipe ??
    person.IdEquipe ??
    person.EquipeId ??
    person.idEquipe ??
    person.equipe_id ??
    person.equipe;

  if (rawEquipe === null || rawEquipe === undefined) return null;

  const teamId = getTeamAssignmentId(rawEquipe);

  if (
    !teamId ||
    teamId === "" ||
    teamId === "0" ||
    teamId === "null" ||
    teamId === "undefined"
  ) {
    return null;
  }

  return teamId;
};

// ============================================================================
// ÉDITEUR DES MEMBRES & RESPONSABLES D'UNE ÉQUIPE (2 COLONNES INDÉPENDANTES)
// ============================================================================
const TeamMembersEditor = ({
  setting,
  selectedTeamId,
  selectedTeam,
  globalEmployees = [],
  lastMercureEvent,
  teams = [],
  canAdd,
  canDelete,
}: {
  setting: TeamMembersSettings;
  selectedTeamId: string | null;
  selectedTeam?: Equipe;
  teams?: Equipe[];
  globalEmployees?: TeamManagementEmployee[];
  lastMercureEvent: { action: string; data: unknown } | null;
  canAdd: boolean;
  canDelete: boolean;
}) => {
  // États ajout / suppression membres (indépendants par IdPersonnel)
  const [isOpen, setIsOpen] = useState(false);
  const [showInactiveMembers, setShowInactiveMembers] = useState(false);
  const [showAssignedPersonnel, setShowAssignedPersonnel] = useState(false);
  const [selectedPersonnelIds, setSelectedPersonnelIds] = useState<string[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [removingIds, setRemovingIds] = useState<Record<number, boolean>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingRemoveMember, setPendingRemoveMember] = useState<TeamManagementEmployee | null>(null);

  // États ajout / suppression responsables (indépendants par IdPersonnel)
  const [isLeadersEditorOpen, setIsLeadersEditorOpen] = useState(false);
  const [selectedLeaderIds, setSelectedLeaderIds] = useState<string[]>([]);
  const [isSavingLeaders, setIsSavingLeaders] = useState(false);
  const [removingLeaderIds, setRemovingLeaderIds] = useState<Record<number, boolean>>({});
  const [pendingRemoveLeader, setPendingRemoveLeader] = useState<TeamManagementEmployee | null>(null);

  // Données globales et liste brute retournée par fetchTeamMembers
  const [allPersonnel, setAllPersonnel] = useState<TeamManagementEmployee[]>([]);
  const [isLoadingAllPersonnel, setIsLoadingAllPersonnel] = useState(false);
  const [members, setMembers] = useState<TeamManagementEmployee[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // États pour la modale dynamique de transfert / verrouillage
  const [pendingTransferIds, setPendingTransferIds] = useState<string[] | null>(null);
  const [transferChoices, setTransferChoices] = useState<Record<string, boolean>>({});

  const settingRef = useRef(setting);
  const allPersonnelRef = useRef<TeamManagementEmployee[]>(allPersonnel);

  useEffect(() => {
    settingRef.current = setting;
  }, [setting]);

  useEffect(() => {
    allPersonnelRef.current = allPersonnel;
  }, [allPersonnel]);

  // Applique la liste exacte renvoyée par l'API ou Mercure (même format que fetchTeamMembers)
  const applyTeamMembersList = useCallback(
    (teamId: number, nextMembersList: TeamManagementEmployee[]) => {
      if (selectedTeamId && Number(selectedTeamId) === teamId) {
        setMembers(nextMembersList);
      }

      const nextMembersMap = new Map<number, TeamManagementEmployee>(
        nextMembersList.map((m) => [Number(m.IdPersonnel), m])
      );

      setAllPersonnel((prev) =>
        prev.map((p) => {
          const empId = Number(p.IdPersonnel);
          const inList = nextMembersMap.get(empId);

          if (inList) {
            const resolvedTeam = inList.Equipe ?? p.Equipe;
            return {
              ...p,
              Equipe: resolvedTeam,
              IdEquipe: resolvedTeam,
              isResponsable: Boolean(inList.isResponsable),
            };
          }

          if (Number(p.Equipe ?? p.IdEquipe) === teamId) {
            return {
              ...p,
              Equipe: null,
              IdEquipe: null,
              isResponsable: false,
            };
          }

          return p;
        })
      );
    },
    [selectedTeamId]
  );

  // Chargement de tout le personnel via fetAllPersonnel
  useEffect(() => {
    if (typeof settingRef.current.fetAllPersonnel !== "function") return;
    let isMounted = true;
    setIsLoadingAllPersonnel(true);

    settingRef.current
      .fetAllPersonnel()
      .then((res: unknown) => {
        if (!isMounted) return;
        const parsedMembers = extractTeamMembersArray(res);
        if (parsedMembers) {
          setAllPersonnel(parsedMembers);
        } else {
          setAllPersonnel([]);
        }
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        console.error("Erreur lors du chargement de tout le personnel :", err);
        setAllPersonnel([]);
      })
      .finally(() => {
        if (isMounted) setIsLoadingAllPersonnel(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // 1. Synchronisation dès que globalEmployees change
  useEffect(() => {
    if (!Array.isArray(globalEmployees) || globalEmployees.length === 0) return;

    const globalMap = new Map<number, TeamManagementEmployee>(
      globalEmployees.map((emp) => [Number(emp.IdPersonnel), emp])
    );

    setAllPersonnel((prev) =>
      prev.map((p) => {
        const updated = globalMap.get(Number(p.IdPersonnel));
        if (!updated) return p;
        return {
          ...p,
          isLocked: updated.isLocked,
          Equipe: updated.Equipe ?? p.Equipe,
          IdEquipe: updated.Equipe ?? p.IdEquipe,
          isResponsable: updated.isResponsable ?? p.isResponsable,
        };
      })
    );

    if (selectedTeamId) {
      const currentTeamIdNum = Number(selectedTeamId);

      setMembers((prev) => {
        const updatedExisting = prev
          .map((m) => {
            const updated = globalMap.get(Number(m.IdPersonnel));
            if (!updated) return m;
            return {
              ...m,
              isLocked: updated.isLocked,
              Equipe: updated.Equipe,
              isResponsable: updated.isResponsable ?? m.isResponsable,
            };
          })
          .filter((m) => {
            const empTeam = m.Equipe;
            const keepAsExternalLeader = isTeamLeader(m);
            return (
              keepAsExternalLeader ||
              empTeam === undefined ||
              empTeam === null ||
              Number(empTeam) === currentTeamIdNum
            );
          });

        const existingIds = new Set(updatedExisting.map((m) => Number(m.IdPersonnel)));
        const newlyAssigned: TeamManagementEmployee[] = [];
        for (const emp of globalEmployees) {
          const empId = Number(emp.IdPersonnel);
          if (Number(emp.Equipe) === currentTeamIdNum && !existingIds.has(empId)) {
            existingIds.add(empId);
            newlyAssigned.push(emp);
          }
        }

        return newlyAssigned.length > 0
          ? [...updatedExisting, ...newlyAssigned]
          : updatedExisting;
      });
    }
  }, [globalEmployees, selectedTeamId]);

  // 2. Écoute directe des événements Mercure
  useEffect(() => {
    if (!lastMercureEvent) return;
    const { action, data } = lastMercureEvent;
    const eventData = isRecord(data) ? data : null;

    if (action === "EMPLOYEE_LOCKED" || action === "EMPLOYEE_UNLOCKED") {
      const empId = Number(eventData?.employeeId);
      const eventLock = eventData?.isLocked;
      const eventLockRecord = isRecord(eventLock) ? eventLock : null;
      const lockState =
        action === "EMPLOYEE_LOCKED"
          ? {
              status: true,
              expiresAt:
                typeof eventLockRecord?.expiresAt === "number"
                  ? eventLockRecord.expiresAt
                  : undefined,
              updatedById:
                typeof eventLockRecord?.updatedById === "number"
                  ? eventLockRecord.updatedById
                  : null,
              updatedByNom:
                typeof eventLockRecord?.updatedByNom === "string"
                  ? eventLockRecord.updatedByNom
                  : typeof eventData?.updatedByNom === "string"
                    ? eventData.updatedByNom
                    : null,
            }
          : false;

      setAllPersonnel((prev) =>
        prev.map((p) =>
          Number(p.IdPersonnel) === empId ? { ...p, isLocked: lockState } : p
        )
      );
      setMembers((prev) =>
        prev.map((m) =>
          Number(m.IdPersonnel) === empId ? { ...m, isLocked: lockState } : m
        )
      );
    }

    if (action === "EMPLOYEE_TEAM_UPDATED" && selectedTeamId) {
      const empId = Number(eventData?.employeeId);
      const newTeamId =
        eventData?.idEquipe !== null && eventData?.idEquipe !== undefined
          ? Number(eventData.idEquipe)
          : null;

      setAllPersonnel((prev) =>
        prev.map((p) =>
          Number(p.IdPersonnel) === empId
            ? ({
                ...p,
                Equipe: newTeamId,
                IdEquipe: newTeamId,
                isResponsable: newTeamId === null ? false : p.isResponsable,
              })
            : p
        )
      );

      if (newTeamId === Number(selectedTeamId)) {
        setMembers((prev) => {
          const existing = prev.find((m) => Number(m.IdPersonnel) === empId);
          if (existing) {
            return prev.map((m) =>
              Number(m.IdPersonnel) === empId
                ? { ...m, Equipe: newTeamId, IdEquipe: newTeamId }
                : m
            );
          }
          const found = allPersonnelRef.current.find(
            (p) => Number(p.IdPersonnel) === empId
          );
          return found
            ? [...prev, { ...found, Equipe: newTeamId, IdEquipe: newTeamId }]
            : prev;
        });
      } else {
        setMembers((prev) =>
          prev
            .map((m) =>
              Number(m.IdPersonnel) === empId
                ? { ...m, Equipe: newTeamId, IdEquipe: newTeamId }
                : m
            )
            .filter((m) => Number(m.IdPersonnel) !== empId || isTeamLeader(m))
        );
      }
    }

    if (action === "TEAM_PERSONNEL_UPDATED") {
      const eventTeamId = Number(eventData?.teamId ?? eventData?.idEquipe ?? eventData?.IdEquipe);
      const updatedList = extractTeamMembersArray(eventData);

      if (eventTeamId && updatedList) {
        applyTeamMembersList(eventTeamId, updatedList);
      }
    }
  }, [lastMercureEvent, selectedTeamId, applyTeamMembersList]);

  const loadMembers = useCallback(async () => {
    if (!selectedTeamId || typeof settingRef.current.fetchTeamMembers !== "function") return;
    setIsLoadingMembers(true);
    setError(null);
    try {
      const res = await settingRef.current.fetchTeamMembers(Number(selectedTeamId));
      const fetchedList = extractTeamMembersArray(res);
      if ((res?.success || Array.isArray(res)) && fetchedList) {
        applyTeamMembersList(Number(selectedTeamId), fetchedList);
      } else {
        setError(res?.message || "Erreur lors du chargement du personnel de l'équipe.");
        setMembers([]);
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Erreur lors du chargement du personnel de l'équipe."));
    } finally {
      setIsLoadingMembers(false);
    }
  }, [selectedTeamId, applyTeamMembersList]);

  useEffect(() => {
    if (!selectedTeamId) return;
    setIsOpen(false);
    setIsLeadersEditorOpen(false);
    setSelectedLeaderIds([]);
    setPendingRemoveLeader(null);
    setPendingRemoveMember(null);
    setRemovingIds({});
    setRemovingLeaderIds({});
    setShowInactiveMembers(false);
    setShowAssignedPersonnel(false);
    setSelectedPersonnelIds([]);
    setPendingTransferIds(null);
    setTransferChoices({});
    setFormError(null);
    loadMembers();
  }, [selectedTeamId, loadMembers]);

  const formatPersonnelName = useCallback(
    (p: TeamManagementEmployee) =>
      [p.Nom, p.Prenom].filter(Boolean).join(" ").trim() || `Personnel #${p.IdPersonnel}`,
    []
  );

  const getPersonCurrentTeam = useCallback(
    (person: TeamManagementEmployee): { id: string; name: string } | null => {
      const teamId = getRawPersonTeamId(person);
      if (!teamId) return null;

      const rawEquipe =
        person.Equipe ??
        person.IdEquipe ??
        person.EquipeId ??
        person.idEquipe ??
        person.equipe_id ??
        person.equipe;

      const embeddedName =
        typeof rawEquipe === "object" && rawEquipe !== null
          ? rawEquipe.Nom ?? rawEquipe.nom ?? rawEquipe.Libelle ?? null
          : null;

      const foundTeam = teams.find((t) => String(t.Id).trim() === teamId);
      const teamName =
        foundTeam?.Nom ||
        embeddedName ||
        person.EquipeNom ||
        person.NomEquipe ||
        `Équipe #${teamId}`;

      return { id: teamId, name: teamName };
    },
    [teams]
  );

  // ============================================================================
  // SÉPARATION DES LISTES : MEMBRES D'ÉQUIPE vs RESPONSABLES D'ÉQUIPE
  // ============================================================================
  const allPersonnelById = useMemo(
    () =>
      new Map<number, TeamManagementEmployee>(
        allPersonnel.map((p) => [Number(p.IdPersonnel), p])
      ),
    [allPersonnel]
  );

  // 1. Liste des membres appartenant réellement à l'équipe sélectionnée
  const teamMembersOnly = useMemo(() => {
    if (!selectedTeamId) return [];
    const currentTeamStr = String(selectedTeamId).trim();

    return members.filter((m) => {
      const memberTeamId = getRawPersonTeamId(m);
      if (memberTeamId !== null) {
        return memberTeamId === currentTeamStr;
      }
      const fromAll = allPersonnelById.get(Number(m.IdPersonnel));
      const fallbackTeamId = fromAll ? getRawPersonTeamId(fromAll) : null;
      if (fallbackTeamId !== null) {
        return fallbackTeamId === currentTeamStr;
      }
      return !isTeamLeader(m);
    });
  }, [members, selectedTeamId, allPersonnelById]);

  // 2. Liste des responsables de l'équipe sélectionnée (qu'ils soient membres ou externes)
  const teamLeadersOnly = useMemo(
    () => members.filter((m) => isTeamLeader(m)),
    [members]
  );

  const inactiveMembersCount = useMemo(
    () =>
      teamMembersOnly.filter((m) => m.Actif === false || m.isActif === false).length,
    [teamMembersOnly]
  );

  const displayedTeamMembers = useMemo(() => {
    return showInactiveMembers
      ? teamMembersOnly
      : teamMembersOnly.filter((m) => m.Actif !== false && m.isActif !== false);
  }, [teamMembersOnly, showInactiveMembers]);

  // Pool des employés éligibles pour être ajoutés en tant que MEMBRES
  const availablePersonnel = useMemo(() => {
    const existingTeamMemberIds = new Set(
      teamMembersOnly.map((m) => Number(m.IdPersonnel))
    );
    return allPersonnel.filter((p) => !existingTeamMemberIds.has(Number(p.IdPersonnel)));
  }, [allPersonnel, teamMembersOnly]);

  const comboboxOptions = useMemo(
    () =>
      availablePersonnel
        .map((person) => {
          const isLocked = isEmployeeLocked(person);
          const lockedByName = getEmployeeLockedByName(person);
          const currentTeam = getPersonCurrentTeam(person);
          const hasTeam =
            currentTeam !== null && currentTeam.id !== String(selectedTeamId).trim();

          const phaseOrder = hasTeam ? 1 : 0;

          let label = `${formatPersonnelName(person)} ( ${person.IdPersonnel} )`;
          if (hasTeam && currentTeam) {
            label += ` — [${currentTeam.name}]`;
          }
          if (isLocked) {
            label += lockedByName
              ? ` (Verrouillé par ${lockedByName})`
              : " (Verrouillé)";
          }

          return {
            value: String(person.IdPersonnel),
            label,
            hasTeam,
            isLocked,
            phaseOrder,
            icon: isLocked ? <Lock className="w-3.5 h-3.5 text-secondary" /> : undefined,
          };
        })
        .sort((a, b) => a.phaseOrder - b.phaseOrder),
    [availablePersonnel, formatPersonnelName, getPersonCurrentTeam, selectedTeamId]
  );

  const isOptionAlreadyInTeam = useCallback(
    (opt: ComboboxOption) => Boolean(opt.hasTeam),
    []
  );

  // Pool complet des employés éligibles comme RESPONSABLES
  const availableLeaderCandidates = useMemo(() => {
    const existingLeaderIds = new Set(
      teamLeadersOnly.map((m) => Number(m.IdPersonnel))
    );

    const map = new Map<number, TeamManagementEmployee>();
    for (const p of allPersonnel) {
      const id = Number(p.IdPersonnel);
      if (!existingLeaderIds.has(id)) {
        map.set(id, p);
      }
    }
    for (const m of members) {
      const id = Number(m.IdPersonnel);
      if (!existingLeaderIds.has(id)) {
        const existing = map.get(id);
        map.set(id, existing ? { ...existing, ...m } : m);
      }
    }
    return Array.from(map.values());
  }, [allPersonnel, members, teamLeadersOnly]);

  const leaderComboboxOptions = useMemo<ComboboxOption[]>(
    () =>
      availableLeaderCandidates
        .map((person) => {
          const isLocked = isEmployeeLocked(person);
          const lockedByName = getEmployeeLockedByName(person);
          const isInactive = person.Actif === false || person.isActif === false;
          const currentTeam = getPersonCurrentTeam(person);
          const isInCurrentTeam =
            currentTeam !== null && currentTeam.id === String(selectedTeamId).trim();

          let label = `${formatPersonnelName(person)} ( ${person.IdPersonnel} )`;
          if (currentTeam && !isInCurrentTeam) {
            label += ` — [${currentTeam.name}]`;
          }
          if (isInactive) {
            label += " — Inactif";
          }
          if (isLocked) {
            label += lockedByName
              ? ` (Verrouillé par ${lockedByName})`
              : " (Verrouillé)";
          }

          const phaseOrder = isInCurrentTeam ? 0 : 1;

          return {
            value: String(person.IdPersonnel),
            label,
            disabled: isLocked,
            isActif: !isInactive,
            phaseOrder,
            icon: isLocked ? <Lock className="w-3.5 h-3.5 text-secondary" /> : undefined,
          };
        })
        .sort((a, b) => a.phaseOrder - b.phaseOrder),
    [availableLeaderCandidates, formatPersonnelName, getPersonCurrentTeam, selectedTeamId]
  );

  // Ajout de nouveaux responsables via (teamId, employeeIds[])
  const handleAddTeamLeaders = async () => {
    if (!selectedTeamId || selectedLeaderIds.length === 0) return;

    const teamIdNum = Number(selectedTeamId);
    const addedLeaderIds = selectedLeaderIds
      .map((id) => Number(id))
      .filter((id) => {
        const person = availableLeaderCandidates.find((p) => Number(p.IdPersonnel) === id);
        return person && !isEmployeeLocked(person);
      });

    if (addedLeaderIds.length === 0) {
      setSelectedLeaderIds([]);
      setIsLeadersEditorOpen(false);
      return;
    }

    setIsSavingLeaders(true);
    setError(null);

    try {
      if (typeof settingRef.current.onAddPersonnelDroit === "function") {
        const resAdd = await settingRef.current.onAddPersonnelDroit(teamIdNum, addedLeaderIds);
        if (resAdd && resAdd.success === false) {
          setError(resAdd.message || "Erreur lors de l'ajout des responsables.");
          return;
        }

        const returnedList = extractTeamMembersArray(resAdd);
        if (returnedList) {
          applyTeamMembersList(teamIdNum, returnedList);
        } else {
          await loadMembers();
        }
      }

      setSelectedLeaderIds([]);
      setIsLeadersEditorOpen(false);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Erreur réseau lors de l'ajout des responsables."));
    } finally {
      setIsSavingLeaders(false);
    }
  };

  // Retrait uniquement du rôle de responsable (état removingLeaderIds indépendant par IdPersonnel)
  const executeRemoveLeaderRole = async (leader: TeamManagementEmployee) => {
    if (!selectedTeamId) return;

    const teamIdNum = Number(selectedTeamId);
    const empId = Number(leader.IdPersonnel);

    setRemovingLeaderIds((prev) => ({ ...prev, [empId]: true }));
    setError(null);

    try {
      if (typeof settingRef.current.onRemovePersonnelDroit === "function") {
        const resRemove = await settingRef.current.onRemovePersonnelDroit(teamIdNum, [empId]);
        if (resRemove && resRemove.success === false) {
          setError(resRemove.message || "Erreur lors du retrait du rôle de responsable.");
          return;
        }

        const returnedList = extractTeamMembersArray(resRemove);
        if (returnedList) {
          applyTeamMembersList(teamIdNum, returnedList);
        } else {
          await loadMembers();
        }
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Erreur réseau lors du retrait du rôle de responsable."));
    } finally {
      setRemovingLeaderIds((prev) => {
        const next = { ...prev };
        delete next[empId];
        return next;
      });
    }
  };

  // Calcul réactif des catégories dans la modale de transfert
  const transferModalData = useMemo(() => {
    if (!pendingTransferIds || !selectedTeamId) return null;

    const alreadyAssignedUnlocked: { person: TeamManagementEmployee; currentTeamName: string }[] = [];
    const lockedEmployees: {
      person: TeamManagementEmployee;
      currentTeamName: string | null;
      lockedByName: string | null;
    }[] = [];
    const freeEmployees: TeamManagementEmployee[] = [];

    for (const idStr of pendingTransferIds) {
      const person = allPersonnel.find((p) => String(p.IdPersonnel) === String(idStr));
      if (!person) continue;

      const currentTeam = getPersonCurrentTeam(person);
      if (currentTeam && currentTeam.id === String(selectedTeamId).trim()) continue;

      if (isEmployeeLocked(person)) {
        lockedEmployees.push({
          person,
          currentTeamName: currentTeam ? currentTeam.name : null,
          lockedByName: getEmployeeLockedByName(person),
        });
      } else if (currentTeam) {
        alreadyAssignedUnlocked.push({
          person,
          currentTeamName: currentTeam.name,
        });
      } else {
        freeEmployees.push(person);
      }
    }

    return {
      alreadyAssignedUnlocked,
      lockedEmployees,
      freeEmployees,
    };
  }, [pendingTransferIds, allPersonnel, selectedTeamId, getPersonCurrentTeam]);

  useEffect(() => {
    if (!transferModalData) return;
    setTransferChoices((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const { person } of transferModalData.alreadyAssignedUnlocked) {
        const key = String(person.IdPersonnel);
        if (next[key] === undefined) {
          next[key] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [transferModalData]);

  const executeAddMembers = async (personnelIdsToAdd: string[]) => {
    if (!canAdd || !selectedTeamId) return;

    setFormError(null);
    setError(null);
    setIsAdding(true);

    try {
      if (setting.onAddPersonnelToTeam) {
        const teamIdNum = Number(selectedTeamId);
        const addedUsers: TeamManagementEmployee[] = [];
        const errors: string[] = [];
        let latestList: TeamManagementEmployee[] | null = null;

        for (const idStr of personnelIdsToAdd) {
          const personnelId = Number(idStr);
          const res = await setting.onAddPersonnelToTeam(teamIdNum, personnelId);
          if (res && res.success) {
            const returnedList = extractTeamMembersArray(res);
            if (returnedList) {
              latestList = returnedList;
            } else {
              const addedPerson = allPersonnel.find(
                (p: TeamManagementEmployee) => Number(p.IdPersonnel) === personnelId
              );
              if (addedPerson) {
                addedUsers.push({
                  ...addedPerson,
                  Equipe: teamIdNum,
                  IdEquipe: teamIdNum,
                });
              }
            }
          } else {
            errors.push(res?.message || `Erreur pour l'employé #${personnelId}`);
          }
        }

        if (latestList) {
          applyTeamMembersList(teamIdNum, latestList);
        } else if (addedUsers.length > 0) {
          const addedMap = new Map<number, TeamManagementEmployee>(
            addedUsers.map((u) => [Number(u.IdPersonnel), u])
          );
          setMembers((prev) => {
            const existingIds = new Set(prev.map((m) => Number(m.IdPersonnel)));
            const updated = prev.map((m) => {
              const add = addedMap.get(Number(m.IdPersonnel));
              return add ? { ...m, Equipe: teamIdNum, IdEquipe: teamIdNum } : m;
            });
            const uniqueNewUsers = addedUsers.filter(
              (u) => !existingIds.has(Number(u.IdPersonnel))
            );
            return uniqueNewUsers.length > 0 ? [...updated, ...uniqueNewUsers] : updated;
          });
          setAllPersonnel((prev) =>
            prev.map((p) =>
              addedMap.has(Number(p.IdPersonnel))
                ? { ...p, Equipe: teamIdNum, IdEquipe: teamIdNum }
                : p
            )
          );
        }

        if (errors.length === 0) {
          setSelectedPersonnelIds([]);
          setIsOpen(false);
        } else {
          setError(errors[0]);
        }
      }
    } catch (e: unknown) {
      setError(getErrorMessage(e, "Erreur réseau lors de l'ajout du personnel."));
    } finally {
      setIsAdding(false);
    }
  };

  const handleAddMembers = async () => {
    if (!canAdd || !selectedTeamId) return;

    if (selectedPersonnelIds.length === 0) {
      setFormError("Veuillez sélectionner au moins un membre du personnel.");
      return;
    }

    const requiresReview = selectedPersonnelIds.some((idStr) => {
      const person = allPersonnel.find((p) => String(p.IdPersonnel) === String(idStr));
      if (!person) return false;
      if (isEmployeeLocked(person)) return true;

      const currentTeam = getPersonCurrentTeam(person);
      return currentTeam !== null && currentTeam.id !== String(selectedTeamId).trim();
    });

    if (requiresReview) {
      const initialChoices: Record<string, boolean> = {};
      for (const idStr of selectedPersonnelIds) {
        initialChoices[idStr] = true;
      }
      setTransferChoices(initialChoices);
      setPendingTransferIds([...selectedPersonnelIds]);
      return;
    }

    await executeAddMembers(selectedPersonnelIds);
  };

  const handleConfirmTransferModal = async () => {
    if (!transferModalData) return;

    const idsToAdd = [
      ...transferModalData.freeEmployees.map((p) => String(p.IdPersonnel)),
      ...transferModalData.alreadyAssignedUnlocked
        .filter(({ person }) => transferChoices[String(person.IdPersonnel)] !== false)
        .map(({ person }) => String(person.IdPersonnel)),
    ];

    setPendingTransferIds(null);
    setTransferChoices({});

    if (idsToAdd.length === 0) {
      return;
    }

    await executeAddMembers(idsToAdd);
  };

  // Retrait d'un membre de l'équipe (état removingIds indépendant par IdPersonnel)
  const executeRemoveMember = async (member: TeamManagementEmployee) => {
    if (!canDelete || !selectedTeamId) return;

    const teamIdNum = Number(selectedTeamId);
    const empId = Number(member.IdPersonnel);

    setRemovingIds((prev) => ({ ...prev, [empId]: true }));
    setError(null);

    try {
      if (setting.onRemovePersonnelFromTeam) {
        const res = await setting.onRemovePersonnelFromTeam(teamIdNum, empId);
        if (res && res.success) {
          const returnedList = extractTeamMembersArray(res);
          if (returnedList) {
            applyTeamMembersList(teamIdNum, returnedList);
          } else {
            setMembers((prev) =>
              prev
                .map((m) =>
                  Number(m.IdPersonnel) === empId
                    ? { ...m, Equipe: null, IdEquipe: null }
                    : m
                )
                .filter((m) => Number(m.IdPersonnel) !== empId || isTeamLeader(m))
            );
            setAllPersonnel((prev) =>
              prev.map((p) =>
                Number(p.IdPersonnel) === empId
                  ? { ...p, Equipe: null, IdEquipe: null }
                  : p
              )
            );
          }
        } else {
          setError(res?.message || "Erreur lors du retrait du personnel.");
        }
      }
    } catch (e: unknown) {
      setError(getErrorMessage(e, "Erreur lors du retrait du personnel."));
    } finally {
      setRemovingIds((prev) => {
        const next = { ...prev };
        delete next[empId];
        return next;
      });
    }
  };

  useEffect(() => {
    if (inactiveMembersCount === 0 && showInactiveMembers) {
      setShowInactiveMembers(false);
    }
  }, [inactiveMembersCount, showInactiveMembers]);

  if (!selectedTeamId) {
    return (
      <EmptySelectionPlaceholder
        icon={
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.8}
              d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
            />
          </svg>
        }
        title="Aucune équipe sélectionnée"
        actionLabel="Voir le personnel"
        targetDescription="une équipe"
      />
    );
  }

  const confirmedCountInModal = transferModalData
    ? transferModalData.freeEmployees.length +
      transferModalData.alreadyAssignedUnlocked.filter(
        ({ person }) => transferChoices[String(person.IdPersonnel)] !== false
      ).length
    : 0;

  // Rendu réutilisable d'une carte personne avec loader individuel indépendant
  const renderPersonRow = (
    person: TeamManagementEmployee,
    options: {
      isBusy: boolean;
      canRemove: boolean;
      removeTitle: string;
      onRemoveClick: () => void;
    }
  ) => {
    const fullName = formatPersonnelName(person);
    const isPersonActive = person.Actif !== false && person.isActif !== false;
    const isPersonLocked = isEmployeeLocked(person);

    return (
      <div
        key={person.IdPersonnel}
        className={`flex items-center justify-between gap-2 bg-primary rounded-lg p-2.5 shadow-sm border transition-all group border-light ${
          isPersonLocked
            ? "opacity-55 grayscale select-none"
            : options.isBusy
            ? "opacity-70"
            : "hover:shadow-md"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
          <div
            className="relative inline-block shrink-0"
            style={{ opacity: !isPersonActive ? 0.5 : 1 }}
          >
            <img
              src={
                person.Image ??
                `https://placehold.co/32x32/cccccc/333333?text=${(person.Nom || "?").charAt(0)}`
              }
              alt={`${person.Nom || ""} ${person.Prenom || ""}`}
              loading="lazy"
              className={`w-7 h-7 rounded-full border shadow ${
                person.Type === "INTERIM" ? "border-interim" : "border-employee"
              } ${!isPersonActive || isPersonLocked ? "grayscale" : ""}`}
            />
            {person.Type === "INTERIM" && (
              <span
                className={`absolute -bottom-1 -right-1 block h-3 w-3 rounded-full border-2 border-white ${
                  !isPersonActive || isPersonLocked ? "bg-gray-400" : "bg-interim"
                }`}
              ></span>
            )}
          </div>

          <span className="text-xs font-medium text-primary truncate">{fullName}</span>

          {!isPersonActive && (
            <span className="text-xs font-medium text-amber-700 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-full">
              Inactif
            </span>
          )}

          {isPersonLocked && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-secondary bg-black/10 border border-light px-2 py-0.5 rounded-full">
              <Lock className="w-2.5 h-2.5" />
              Verrouillé par {getEmployeeLockedByName(person) || "un autre utilisateur"}
            </span>
          )}
        </div>

        {!isPersonLocked && options.canRemove && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              className={`p-1 rounded transition-all ${
                options.isBusy
                  ? "text-red-400 cursor-wait"
                  : "text-red-400 hover:text-red-600 cursor-pointer"
              }`}
              disabled={options.isBusy}
              title={options.isBusy ? "Suppression en cours..." : options.removeTitle}
              onClick={options.onRemoveClick}
            >
              {options.isBusy ? (
                <svg
                  className="animate-spin w-4 h-4 text-red-400"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
              ) : (
                <TrashIcon className="w-4 h-4" />
              )}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3 w-full h-full min-h-0 relative">
      
      {error && <p className="text-[11px] text-red-500 font-medium shrink-0">{error}</p>}

      {/* Modale récapitulative dynamique de transfert */}
      {transferModalData && (
        <div className="absolute inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 rounded-xl">
          <div className="bg-primary p-5 rounded-2xl shadow-xl max-w-md w-full space-y-4 border border-light animate-in fade-in zoom-in-95 duration-150 text-left">
            <div className="flex items-center gap-3 text-amber-600">
              <svg className="w-6 h-6 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <div>
                <h5 className="font-semibold text-sm text-primary">
                  Validation de l&apos;ajout à {selectedTeam ? `« ${selectedTeam.Nom} »` : "l'équipe"}
                </h5>
                <p className="text-[11px] text-secondary">
                  Vérifiez les affectations avant de confirmer.
                </p>
              </div>
            </div>

            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {transferModalData.alreadyAssignedUnlocked.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">
                    Déjà dans une autre équipe ({transferModalData.alreadyAssignedUnlocked.length})
                  </p>
                  <div className="space-y-1.5">
                    {transferModalData.alreadyAssignedUnlocked.map(({ person, currentTeamName }) => {
                      const idKey = String(person.IdPersonnel);
                      const isAccepted = transferChoices[idKey] !== false;

                      return (
                        <div
                          key={person.IdPersonnel}
                          className="flex items-center justify-between gap-2 p-2 rounded-xl border border-light bg-secondary/5"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-primary truncate">
                              {formatPersonnelName(person)}
                            </p>
                            <p className="text-[11px] text-secondary truncate">
                              Équipe actuelle : <strong className="text-primary">« {currentTeamName} »</strong>
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setTransferChoices((prev) => ({ ...prev, [idKey]: true }))
                              }
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                isAccepted
                                  ? "bg-primary-500 text-white border-primary-500 shadow-xs"
                                  : "bg-primary text-secondary border-light hover:text-primary"
                              }`}
                            >
                              Oui
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setTransferChoices((prev) => ({ ...prev, [idKey]: false }))
                              }
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                !isAccepted
                                  ? "bg-red-500 text-white border-red-500 shadow-xs"
                                  : "bg-primary text-secondary border-light hover:text-primary"
                              }`}
                            >
                              Non
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {transferModalData.lockedEmployees.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-secondary flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    Personnel verrouillé — non modifiable ({transferModalData.lockedEmployees.length})
                  </p>
                  <div className="space-y-1.5">
                    {transferModalData.lockedEmployees.map(({ person, currentTeamName, lockedByName }) => (
                      <div
                        key={person.IdPersonnel}
                        className="flex items-center justify-between gap-2 p-2 rounded-xl border border-light bg-black/5 opacity-75"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-primary truncate">
                            {formatPersonnelName(person)}
                          </p>
                          {currentTeamName && (
                            <p className="text-[11px] text-secondary truncate">
                              Équipe actuelle : « {currentTeamName} »
                            </p>
                          )}
                          <p className="text-[11px] text-amber-700 truncate">
                            {lockedByName
                              ? `Verrouillé par ${lockedByName}`
                              : "Actuellement verrouillé"}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-secondary bg-black/10 border border-light px-2 py-0.5 rounded-full shrink-0">
                          <Lock className="w-2.5 h-2.5" />
                          Verrouillé par {lockedByName || "un administrateur"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {transferModalData.freeEmployees.length > 0 && (
                <p className="text-[11px] text-secondary pt-1">
                  + <strong className="text-primary">{transferModalData.freeEmployees.length}</strong>{" "}
                  autre{transferModalData.freeEmployees.length > 1 ? "s" : ""} membre
                  {transferModalData.freeEmployees.length > 1 ? "s" : ""} sans équipe seront ajouté
                  {transferModalData.freeEmployees.length > 1 ? "s" : ""} directement.
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-ultra-light">
              <button
                type="button"
                className="px-3.5 py-1.5 rounded-xl border border-light text-xs font-semibold text-secondary hover:bg-secondary/10 transition-colors cursor-pointer"
                onClick={() => {
                  setPendingTransferIds(null);
                  setTransferChoices({});
                }}
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={confirmedCountInModal === 0}
                className="px-3.5 py-1.5 rounded-xl bg-primary-500 text-white text-xs font-semibold hover:bg-primary-600 shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={handleConfirmTransferModal}
              >
                Valider{confirmedCountInModal > 0 ? ` (${confirmedCountInModal})` : ""}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale de confirmation de retrait du rôle de responsable */}
      {pendingRemoveLeader && (
        <div className="absolute inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 rounded-xl">
          <div className="bg-primary p-5 rounded-2xl shadow-xl max-w-sm w-full space-y-4 border border-light animate-in fade-in zoom-in-95 duration-150 text-left">
            <div className="flex items-center gap-3 text-amber-600">
              <Crown className="w-6 h-6 shrink-0" />
              <h5 className="font-semibold text-sm text-primary poppins">
                Retirer le rôle de responsable ?
              </h5>
            </div>
            <p className="text-xs text-secondary leading-relaxed poppins">
              Êtes-vous sûr de vouloir retirer le statut de responsable à{" "}
              <strong className="text-primary">{formatPersonnelName(pendingRemoveLeader)}</strong> ?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                className="px-3.5 py-1.5 rounded-xl border border-light text-xs font-semibold text-secondary hover:bg-secondary/10 transition-colors cursor-pointer poppins"
                onClick={() => setPendingRemoveLeader(null)}
              >
                Annuler
              </button>
              <button
                type="button"
                className="px-3.5 py-1.5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer poppins"
                onClick={async () => {
                  const target = pendingRemoveLeader;
                  setPendingRemoveLeader(null);
                  await executeRemoveLeaderRole(target);
                }}
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale de confirmation de retrait de l'équipe */}
      {pendingRemoveMember && (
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
              <h5 className="font-semibold text-sm text-primary poppins">Retirer de l&apos;équipe ?</h5>
            </div>
            <p className="text-xs text-secondary leading-relaxed poppins">
              Êtes-vous sûr de vouloir retirer{" "}
              <strong className="text-primary">{formatPersonnelName(pendingRemoveMember)}</strong> de cette équipe ?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                className="px-3.5 py-1.5 rounded-xl border border-light text-xs font-semibold text-secondary hover:bg-secondary/10 transition-colors cursor-pointer poppins"
                onClick={() => setPendingRemoveMember(null)}
              >
                Annuler
              </button>
              <button
                type="button"
                className="px-3.5 py-1.5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer poppins"
                onClick={async () => {
                  const target = pendingRemoveMember;
                  setPendingRemoveMember(null);
                  await executeRemoveMember(target);
                }}
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          DEUX COLONNES CÔTE À CÔTE :
          - En-têtes à hauteur fixe identique (h-7) pour un alignement parfait
            des boutons en position fermée
          - Chaque colonne gère sa hauteur indépendamment : ouvrir le formulaire
            d'un côté n'agrandit pas le bouton ni ne décale l'autre côté
         ==================================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 flex-1 min-h-0">
        {/* ------------------------------------------------------------------
            COLONNE 1 : PERSONNEL DANS L'ÉQUIPE
           ------------------------------------------------------------------ */}
        <div className="flex flex-col gap-2.5 min-h-0 md:border-r md:pr-2 md:border-default">
          <div className="flex items-center justify-between gap-2 h-7 shrink-0">
            <h5 className="text-xs font-semibold text-primary flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-primary-500 shrink-0" />
              <span>Personnel dans l&apos;équipe</span>
              <span className="text-[10px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                {displayedTeamMembers.length}
              </span>
            </h5>

            {inactiveMembersCount > 0 && (
              <button
                type="button"
                onClick={() => setShowInactiveMembers((prev) => !prev)}
                className={`text-[10px] font-medium px-2 py-0.5 rounded-full border transition-all cursor-pointer flex items-center gap-1 shrink-0 ${
                  showInactiveMembers
                    ? "bg-amber-500/15 text-amber-700 border-amber-500/30 shadow-xs"
                    : "bg-primary text-secondary border-light hover:text-primary hover:border-primary/30"
                }`}
                title={
                  showInactiveMembers
                    ? "Masquer le personnel inactif"
                    : "Afficher également le personnel inactif"
                }
              >
                <UserX className="w-3 h-3 shrink-0" />
                <span>Inactifs ({inactiveMembersCount})</span>
              </button>
            )}
          </div>

          {/* Bouton / formulaire d'ajout dans l'équipe */}
          {canAdd &&
            (!isOpen ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setFormError(null);
                  setShowAssignedPersonnel(false);
                  setIsOpen(true);
                }}
                className="w-full h-9 py-2 px-3 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 hover:bg-primary/10 text-primary font-medium text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm shrink-0"
              >
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                Ajouter un personnel
              </button>
            ) : (
              <div className="p-3 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 flex flex-col gap-2.5 shadow-sm shrink-0">
                <div className="flex items-center justify-between pb-1 border-b border-primary/20">
                  <h6 className="text-xs font-semibold text-primary">Ajouter un membre</h6>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPersonnelIds([]);
                      setShowAssignedPersonnel(false);
                      setFormError(null);
                      setIsOpen(false);
                    }}
                    className="text-secondary hover:text-primary transition-colors p-0.5 cursor-pointer"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {isLoadingAllPersonnel ? (
                  <div className="py-2">
                    <Loader size="sm" message="Chargement du personnel..." />
                  </div>
                ) : availablePersonnel.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <Combobox
                      multiple={true}
                      options={comboboxOptions}
                      value={selectedPersonnelIds}
                      onValueChange={(vals: string[]) => {
                        setSelectedPersonnelIds(vals);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Rechercher du personnel..."
                      showInactiveToggle={true}
                      showInactive={showAssignedPersonnel}
                      onToggleInactive={setShowAssignedPersonnel}
                      isOptionHidden={isOptionAlreadyInTeam}
                      showInactiveLabel="Afficher le personnel déjà dans une équipe"
                      hideInactiveLabel="Masquer le personnel déjà dans une équipe"
                    />

                    <button
                      type="button"
                      onClick={handleAddMembers}
                      disabled={isAdding || selectedPersonnelIds.length === 0}
                      className="w-full px-3 py-1.5 cursor-pointer bg-primary-500 text-white rounded-lg font-medium text-xs shadow-md hover:shadow-lg flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      {isAdding ? (
                        <svg className="animate-spin w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24">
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
                        `Valider${selectedPersonnelIds.length > 0 ? ` (${selectedPersonnelIds.length})` : ""}`
                      )}
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-secondary italic">
                    Tous les personnels disponibles font déjà partie de cette équipe.
                  </p>
                )}

                {formError && <p className="text-[11px] text-red-500 font-medium">{formError}</p>}
              </div>
            ))}

          {/* Liste des membres de l'équipe */}
          <div className="bg-primary/60 rounded-xl p-3 min-h-[160px] relative flex-1 border border-light overflow-y-auto">
            {isLoadingMembers ? (
              <div className="py-8">
                <Loader size="md" message="Chargement..." />
              </div>
            ) : (
              <div className="space-y-2">
                {displayedTeamMembers.length > 0 ? (
                  displayedTeamMembers.map((member) =>
                    renderPersonRow(member, {
                      isBusy: Boolean(removingIds[Number(member.IdPersonnel)]),
                      canRemove: canDelete,
                      removeTitle: "Retirer de l'équipe",
                      onRemoveClick: () => setPendingRemoveMember(member),
                    })
                  )
                ) : (
                  <p className="text-xs text-secondary italic text-center py-4">
                    {teamMembersOnly.length > 0 && !showInactiveMembers
                      ? "Aucun personnel actif assigné à cette équipe."
                      : "Aucun personnel assigné à cette équipe."}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ------------------------------------------------------------------
            COLONNE 2 : RESPONSABLES D'ÉQUIPE
           ------------------------------------------------------------------ */}
        <div className="flex flex-col gap-2.5 min-h-0">
          <div className="flex items-center justify-between gap-2 h-7 shrink-0">
            <h5 className="text-xs font-semibold text-primary flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5 text-primary-500 shrink-0" />
              <span>Droit d&apos;accès à l&apos;équipe</span>
              <span className="text-[10px] font-semibold text-inverse bg-primary-500 px-2 py-0.5 rounded-full">
                {teamLeadersOnly.length}
              </span>
            </h5>
          </div>

          {/* Bouton / formulaire d'ajout d'un responsable */}
          {canAdd &&
            (!isLeadersEditorOpen ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSelectedLeaderIds([]);
                  setIsLeadersEditorOpen(true);
                }}
                className="w-full h-9 py-2 px-3 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 hover:bg-primary/10 text-primary font-medium text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm shrink-0"
              >
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                  Donner un accès
              </button>
            ) : (
              <div className="p-3 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 flex flex-col gap-2.5 shadow-sm shrink-0">
                <div className="flex items-center justify-between pb-1 border-b border-primary/20">
                  <h6 className="text-xs font-semibold text-primary flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-primary-500" />
                    Donner un accès
                  </h6>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLeaderIds([]);
                      setIsLeadersEditorOpen(false);
                      setError(null);
                    }}
                    className="text-secondary hover:text-primary transition-colors p-0.5 cursor-pointer"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {isLoadingAllPersonnel ? (
                  <div className="py-2">
                    <Loader size="sm" message="Chargement du personnel..." />
                  </div>
                ) : availableLeaderCandidates.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <Combobox
                      multiple={true}
                      options={leaderComboboxOptions}
                      value={selectedLeaderIds}
                      onValueChange={(vals: string[]) => setSelectedLeaderIds(vals)}
                      placeholder="Rechercher du personnel..."
                      showInactiveToggle={true}
                      showInactiveLabel="Afficher le personnel inactif"
                      hideInactiveLabel="Masquer le personnel inactif"
                    />

                    <button
                      type="button"
                      onClick={handleAddTeamLeaders}
                      disabled={isSavingLeaders || selectedLeaderIds.length === 0}
                      className="w-full px-3 py-1.5 cursor-pointer bg-primary-500 text-white rounded-lg font-medium text-xs shadow-md hover:shadow-lg flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      {isSavingLeaders ? (
                        <svg className="animate-spin w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24">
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
                        `Valider${selectedLeaderIds.length > 0 ? ` (${selectedLeaderIds.length})` : ""}`
                      )}
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-secondary italic">
                    Tous les employés sont déjà responsables de cette équipe.
                  </p>
                )}
              </div>
            ))}

          {/* Liste des responsables d'équipe */}
          <div className="bg-primary/60 rounded-xl p-3 min-h-[160px] relative flex-1 border border-light overflow-y-auto">
            {isLoadingMembers ? (
              <div className="py-8">
                <Loader size="md" message="Chargement..." />
              </div>
            ) : (
              <div className="space-y-2">
                {teamLeadersOnly.length > 0 ? (
                  teamLeadersOnly.map((leader) =>
                    renderPersonRow(leader, {
                      isBusy: Boolean(removingLeaderIds[Number(leader.IdPersonnel)]),
                      canRemove: canDelete,
                      removeTitle: "Retirer le droit d'accès",
                      onRemoveClick: () => setPendingRemoveLeader(leader),
                    })
                  )
                ) : (
                  <p className="text-xs text-secondary italic text-center py-4">
                    Aucun responsable assigné à cette équipe.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const isTeamLockedByOther = (team: Equipe): boolean => {
  if (!team?.isLocked) return false;
  if (typeof team.isLocked === "boolean") return team.isLocked;
  return Boolean(team.isLocked.status);
};

const TeamRow: React.FC<{
  team: Equipe;
  isSelected: boolean;
  onSelect: () => void;
  onUpdate?: (t: Equipe) => Promise<{ success: boolean; message?: string }>;
  onCheckDelete?: (id: number) => Promise<{ checkRequired: boolean; message?: string }>;
  onDelete?: (id: number, count: number) => Promise<void>;
  canEdit: boolean;
  canDelete: boolean;
  setError: (msg: string | null) => void;
  registerSaveAction: (id: string, action: SaveAction | null) => void;
}> = ({
  team,
  isSelected,
  onSelect,
  onUpdate,
  onCheckDelete,
  onDelete,
  canEdit,
  canDelete,
  setError,
  registerSaveAction,
}) => {
  const [nom, setNom] = useState(team.Nom);
  useEffect(() => setNom(team.Nom), [team.Nom]);

  const isLocked = isTeamLockedByOther(team);
  const effectiveCanEdit = canEdit && !isLocked;
  const effectiveCanDelete = canDelete && !isLocked;

  return (
    <div
      className={`transition-all ${
        isLocked ? "opacity-55 grayscale pointer-events-none select-none" : ""
      }`}
    >
      <SelectableEntityRow
        actionId={`team-${team.Id}`}
        isSelected={isSelected}
        isDirty={!isLocked && nom !== team.Nom}
        canEdit={effectiveCanEdit}
        canDelete={effectiveCanDelete}
        selectButtonLabel={isLocked ? "Verrouillée" : "Voir le personnel"}
        deleteModalTitle="Supprimer l'équipe ?"
        confirmCountLabel="Veuillez saisir le nombre de salarié(s) pour confirmer :"
        deleteModalDescription={
          <>
            Êtes-vous sûr de vouloir supprimer l&apos;équipe{" "}
            <strong className="text-primary">{team.Nom}</strong> ? Cette action est irréversible.
          </>
        }
        onSelect={() => {
          if (!isLocked) onSelect();
        }}
        onSave={async () => {
          if (isLocked) return;
          const res = await onUpdate?.({ ...team, Nom: nom.trim() });
          if (res && !res.success) setError(res.message || "Erreur lors de la mise à jour.");
        }}
        onCheckDelete={
          effectiveCanDelete && onCheckDelete ? () => onCheckDelete(team.Id) : undefined
        }
        onDelete={async (count: number) => {
          if (isLocked) return;
          await onDelete?.(team.Id, count);
        }}
        setError={setError}
        registerSaveAction={registerSaveAction}
      >
        <div className="flex flex-col gap-1 flex-1 min-w-[180px]">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs text-secondary font-medium poppins">
              Nom de l&apos;équipe
            </label>
            {isLocked && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-secondary bg-black/10 border border-light px-2 py-0.5 rounded-full">
                <Lock className="w-2.5 h-2.5" />
                En cours de modification
              </span>
            )}
          </div>
          <input
            type="text"
            value={nom}
            onChange={(e) => {
              if (isLocked) return;
              setNom(e.target.value);
              setError(null);
            }}
            disabled={!effectiveCanEdit}
            className="border border-default rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary poppins text-xs bg-primary shadow-sm w-full disabled:cursor-not-allowed"
          />
        </div>
      </SelectableEntityRow>
    </div>
  );
};

export const TeamsManagementCategoryContent: React.FC<{
  categoryObj: TeamManagementCategory;
  setApiError: (err: string | null) => void;
  registerSaveAction: (id: string, action: SaveAction | null) => void;
}> = ({ categoryObj, setApiError, registerSaveAction }) => {
  const { user } = useAuth();
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [lockExpiresAt, setLockExpiresAt] = useState<number | null>(null);
  const [isLoadingTeams, setIsLoadingTeams] = useState(false);
  const [newTeamName, setNewTeamName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const teamsSetting = categoryObj.items.find(
    (item): item is TeamSettings => item.type === "team-settings"
  );
  const membersSetting = categoryObj.items.find(
    (item): item is TeamMembersSettings => item.type === "team-members-settings"
  );

  const teamsSettingRef = useRef(teamsSetting);
  useEffect(() => {
    teamsSettingRef.current = teamsSetting;
  }, [teamsSetting]);

  // Charge les équipes dans le DataLayer si initialTeams est encore vide
  const loadTeamsList = useCallback(async () => {
    const fetchFn = teamsSettingRef.current?.fetchEquipes;
    if (typeof fetchFn !== "function") return;

    setIsLoadingTeams(true);
    setApiError(null);
    try {
      await fetchFn();
    } catch (err: unknown) {
      setApiError(getErrorMessage(err, "Erreur lors du chargement des équipes."));
    } finally {
      setIsLoadingTeams(false);
    }
  }, [setApiError]);

  useEffect(() => {
    loadTeamsList();
  }, [loadTeamsList]);

  // Lecture directe depuis initialTeams (toujours synchronisé avec Mercure)
  const validTeams = useMemo(() => {
    const rawTeams = teamsSetting?.initialTeams;
    if (!rawTeams) return [];
    const list: Equipe[] = Array.isArray(rawTeams) ? rawTeams : Object.values(rawTeams);
    return list.filter((t: Equipe) => t && t.Id !== null && t.Id !== undefined);
  }, [teamsSetting?.initialTeams]);

  const selectedTeam = useMemo(
    () => validTeams.find((t: Equipe) => String(t.Id) === String(selectedTeamId)),
    [validTeams, selectedTeamId]
  );

  // Si l'équipe actuellement sélectionnée se fait verrouiller par quelqu'un d'autre, on la désélectionne
  useEffect(() => {
    if (selectedTeam && isTeamLockedByOther(selectedTeam)) {
      setSelectedTeamId(null);
      setLockExpiresAt(null);
    }
  }, [selectedTeam]);

  const handleCreateTeam = async () => {
    if (!newTeamName.trim()) {
      setFormError("Le nom de l'équipe est obligatoire.");
      return;
    }
    setIsCreating(true);
    setApiError(null);
    try {
      const res = await teamsSetting?.onAddTeam?.({ Nom: newTeamName.trim() });
      if (res?.success) {
        setNewTeamName("");
        setFormError(null);
        await loadTeamsList();
      } else {
        setApiError(res?.message || "Erreur lors de la création de l'équipe.");
      }
    } finally {
      setIsCreating(false);
    }
  };

  // Normalise le timestamp renvoyé par l'API (en millisecondes)
  const normalizeTimestampMs = (rawExpiresIn?: number): number => {
    if (!rawExpiresIn) return Date.now() + 300_000;
    if (rawExpiresIn < 1e12) return rawExpiresIn * 1000;
    return rawExpiresIn;
  };

  const handleSelectTeam = useCallback(
    async (team: Equipe) => {
      if (isTeamLockedByOther(team)) return;
      setApiError(null);

      setSelectedTeamId(String(team.Id));

      if (typeof teamsSetting?.lockEquipe !== "function") {
        return;
      }

      try {
        const res = await teamsSetting.lockEquipe(team.Id, user?.Nom + " " + user?.Prenom);
        const lockData = res?.data;

        if (!res?.success && !lockData?.isLocked) {
          setApiError(
            res?.message || "Cette équipe est actuellement verrouillée par un autre utilisateur."
          );
          return;
        }

        setLockExpiresAt(normalizeTimestampMs(lockData?.expiresIn ?? res?.expiresIn));
      } catch (err: unknown) {
        setApiError(
          getErrorMessage(
            err,
            "Cette équipe est actuellement verrouillée par un autre utilisateur."
          )
        );
      }
    },
    [setApiError, teamsSetting, user?.Nom, user?.Prenom]
  );

  // Renouvellement automatique du verrou 10 secondes avant le timestamp d'expiration
  useEffect(() => {
    if (!selectedTeamId || !lockExpiresAt) return;

    const refreshDelay = Math.max(1000, lockExpiresAt - Date.now() - 10_000);
    const timer = window.setTimeout(async () => {
      try {
        const res = await teamsSettingRef.current?.lockEquipe?.(
          Number(selectedTeamId),
          user?.Nom + " " + user?.Prenom
        );
        const lockData = res?.data;
        if (res?.success || lockData?.isLocked) {
          setLockExpiresAt(normalizeTimestampMs(lockData?.expiresIn ?? res?.expiresIn));
        } else {
          setSelectedTeamId(null);
          setLockExpiresAt(null);
        }
      } catch {
        setSelectedTeamId(null);
        setLockExpiresAt(null);
      }
    }, refreshDelay);

    return () => window.clearTimeout(timer);
  }, [selectedTeamId, lockExpiresAt, user?.Nom, user?.Prenom]);

  // Libération automatique du verrou quand on change d'équipe ou ferme la modale
  useEffect(() => {
    if (!selectedTeamId) return;

    const currentId = Number(selectedTeamId);
    return () => {
      teamsSettingRef.current?.unlockEquipe?.(currentId)?.catch(() => {});
    };
  }, [selectedTeamId]);

  return (
    <MasterDetailSplitLayout
      leftTitle="Équipes"
      leftContent={
        <div className="flex flex-col gap-3 h-full min-h-0">
          {/* Section fixe (non scrollable) */}
          {teamsSetting?.canAdd && (
            <div className="shrink-0">
              <CollapsibleCreateForm
                addButtonLabel="Ajouter une équipe"
                headerTitle="Nouvelle équipe"
                isSubmitting={isCreating}
                error={formError}
                onOpen={() => setApiError(null)}
                onReset={() => {
                  setNewTeamName("");
                  setFormError(null);
                }}
                onSubmit={handleCreateTeam}
              >
                <div className="flex flex-col gap-1 flex-1 min-w-[180px]">
                  <label className="text-xs text-secondary font-medium poppins">
                    Nom de l&apos;équipe
                  </label>
                  <input
                    type="text"
                    value={newTeamName}
                    onChange={(e) => {
                      setNewTeamName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Ex: Équipe Technique, Commercial..."
                    className="border border-default rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary poppins text-xs bg-primary shadow-sm w-full"
                  />
                </div>
              </CollapsibleCreateForm>
            </div>
          )}

          {/* Section scrollable contenant uniquement les équipes */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            {isLoadingTeams ? (
              <div className="py-8">
                <Loader size="md" message="Chargement des équipes..." />
              </div>
            ) : validTeams.length > 0 ? (
              <div className="space-y-3">
                {validTeams.map((team: Equipe) => (
                  <TeamRow
                    key={team.Id}
                    team={team}
                    isSelected={String(team.Id) === String(selectedTeamId)}
                    onSelect={() => handleSelectTeam(team)}
                    onUpdate={teamsSetting ? async (updatedTeam) => {
                      const result = await teamsSetting.onUpdateTeam(updatedTeam);
                      return {
                        success: result.success === true,
                        message: result.message,
                      };
                    } : undefined}
                    onCheckDelete={teamsSetting ? async (id) => {
                      const result = await teamsSetting.onCheckDeleteTeam(id);
                      return {
                        checkRequired: result.checkRequired === true,
                        message: result.message,
                      };
                    } : undefined}
                    onDelete={async (id, count) => {
                      const res = await teamsSetting?.onDeleteTeam(id, count);
                      if (res?.success) {
                        if (String(selectedTeamId) === String(id)) {
                          setSelectedTeamId(null);
                          setLockExpiresAt(null);
                        }
                      } else if (res && !res.success) {
                        setApiError(res.message || "Erreur lors de la suppression de l'équipe.");
                      }
                    }}
                    canEdit={teamsSetting?.canEdit ?? false}
                    canDelete={teamsSetting?.canDelete ?? false}
                    setError={setApiError}
                    registerSaveAction={registerSaveAction}
                  />
                ))}
              </div>
            ) : (
              <p className="text-xs text-secondary italic text-center py-6">
                Aucune équipe enregistrée.
              </p>
            )}
          </div>
        </div>
      }
      rightContent={
        membersSetting && (
          <TeamMembersEditor
            setting={membersSetting}
            selectedTeamId={selectedTeamId}
            selectedTeam={selectedTeam}
            teams={validTeams}
            globalEmployees={membersSetting.globalEmployees}
            lastMercureEvent={membersSetting.lastMercureEvent}
            canAdd={membersSetting.canAdd}
            canDelete={membersSetting.canDelete}
          />
        )
      }
      leftContentClassName="lg:col-span-5!"
      rightContentClassName="lg:col-span-7!"
    />
  );
};