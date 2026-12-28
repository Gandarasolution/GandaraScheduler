import { ChevronDown, Plus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppointmentState, ImageType, Item } from '../../types';
import { ColorHexInput, Loader } from '../ui';
import DeleteModal from '../modals/DeleteModal';

export type AppointmentStatesManagerProps = {
  type: Item['Type'];
  canEdit: boolean;
  inheritedColors?: {
    background: string;
    border: string;
    text: string;
  };
  inheritedImage?: ImageType | null;
  className?: string;
  collapsible?: boolean;
  deferSaveActions?: boolean;
  onFetchEventStates: (type: Item['Type']) => Promise<any>;
  onSaveEventState: (id: number, state: Record<string, unknown>) => Promise<any>;
  onCreateEventState: (
    type: Item['Type'],
    state: Omit<AppointmentState, 'IdPlanningEtat' | 'Image' | 'IdTypeDocument'> & {
      IdImagePlanningEtat?: string | null;
    }
  ) => Promise<any>;
  onDeleteEventState: (id: number) => Promise<any>;
  onCheckEventStateDeleteImpact: (id: number) => Promise<any>;
  onDeactivateEventState: (id: number) => Promise<any>;
  onEventStateUpdated?: (state: AppointmentState) => void;
  onDraftStateChange?: (state: AppointmentState | null) => void;
  onOpenStateImageSelector?: (
    actualImage: ImageType | null,
    onSelect: (image: ImageType) => void
  ) => void;
};

const isRecord = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isOperationFailed = (response: any): boolean => {
  const data = isRecord(response?.data) ? response.data : null;
  const nested = data && isRecord(data.data) ? data.data : null;
  const status = Number(response?.httpStatus ?? response?.status);
  return (
    !response ||
    (Number.isFinite(status) && status >= 400) ||
    response.success === false ||
    Boolean(response.error) ||
    data?.success === false ||
    Boolean(data?.error) ||
    nested?.success === false ||
    Boolean(nested?.error)
  );
};

const normalizeState = (value: unknown): AppointmentState => {
  if (!isRecord(value) || !Number.isFinite(Number(value.IdPlanningEtat))) {
    throw new Error('Format de réponse des états invalide.');
  }
  const rawImage = value.Image ?? value.image;
  const image =
    isRecord(rawImage) && typeof rawImage.image === 'string'
      ? { id: Number(rawImage.id ?? value.IdImagePlanningEtat), image: rawImage.image }
      : null;
  return {
    IdPlanningEtat: value.IdPlanningEtat,
    IdTypeDocument: value.IdTypeDocument,
    EstVerrouillePlanningEtat: value.EstVerrouillePlanningEtat ?? 0,
    EstHachurePlanningEtat: value.EstHachurePlanningEtat ?? 0,
    LibellePlanningEtat: String(value.LibellePlanningEtat ?? ''),
    ActifPlanningEtat: value.ActifPlanningEtat,
    CouleurFondPlanningEtat:
      typeof value.CouleurFondPlanningEtat === 'string' ? value.CouleurFondPlanningEtat : null,
    CouleurBordurePlanningEtat:
      typeof value.CouleurBordurePlanningEtat === 'string'
        ? value.CouleurBordurePlanningEtat
        : null,
    CouleurTextePlanningEtat:
      typeof value.CouleurTextePlanningEtat === 'string' ? value.CouleurTextePlanningEtat : null,
    Image: image,
  };
};

const isStateLocked = (state: AppointmentState | null | undefined): boolean => {
  const value = state?.EstVerrouillePlanningEtat;
  return (
    value === true ||
    Number(value) === 1 ||
    (typeof value === 'string' && value.trim().toLowerCase() === 'true')
  );
};

const EMPTY_NEW_STATE: AppointmentState = {
  IdPlanningEtat: 0,
  IdTypeDocument: 0,
  EstVerrouillePlanningEtat: 0,
  EstHachurePlanningEtat: 0,
  LibellePlanningEtat: '',
  ActifPlanningEtat: 1,
  CouleurFondPlanningEtat: null,
  CouleurBordurePlanningEtat: null,
  CouleurTextePlanningEtat: null,
  Image: null,
};

const ROW_CLASS = 'grid grid-cols-[minmax(0,1fr)_130px] items-center gap-3';
const LABEL_CLASS = 'text-xs font-medium text-secondary';
const CONTROL_CLASS =
  'h-10 w-full min-w-0 rounded-lg border border-default bg-white px-3 text-sm text-primary disabled:opacity-60';

const AppointmentStatesManager: React.FC<AppointmentStatesManagerProps> = ({
  type,
  canEdit,
  inheritedColors,
  inheritedImage,
  className,
  collapsible = false,
  deferSaveActions = false,
  onFetchEventStates,
  onSaveEventState,
  onCreateEventState,
  onDeleteEventState,
  onCheckEventStateDeleteImpact,
  onDeactivateEventState,
  onEventStateUpdated,
  onDraftStateChange,
  onOpenStateImageSelector,
}) => {
  const [states, setStates] = useState<AppointmentState[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [draft, setDraft] = useState<AppointmentState | null>(null);
  const [isImageCustom, setIsImageCustom] = useState(false);
  const [newStateDraft, setNewStateDraft] = useState<AppointmentState>(EMPTY_NEW_STATE);
  const [isNewImageCustom, setIsNewImageCustom] = useState(false);
  const [newName, setNewName] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreatingState, setIsCreatingState] = useState(false);
  const [isUpdatingState, setIsUpdatingState] = useState(false);
  const [isCheckingStateUsage, setIsCheckingStateUsage] = useState(false);
  const [isProcessingStateDeletion, setIsProcessingStateDeletion] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statePendingDeletion, setStatePendingDeletion] = useState<AppointmentState | null>(null);
  const [isPendingStateUsed, setIsPendingStateUsed] = useState(false);
  const [stateDeleteMessage, setStateDeleteMessage] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(true);
  const isSaving =
    isCreatingState || isUpdatingState || isCheckingStateUsage || isProcessingStateDeletion;

  const selectedState = useMemo(
    () => states.find((state) => String(state.IdPlanningEtat) === selectedId) ?? null,
    [selectedId, states]
  );
  const isSelectedStateLocked = isStateLocked(selectedState);
  const isDraftDirty = Boolean(
    draft && selectedState && JSON.stringify(draft) !== JSON.stringify(selectedState)
  );
  const isNewDraftDirty =
    isAdding &&
    (Boolean(newName.trim()) ||
      JSON.stringify(newStateDraft) !== JSON.stringify(EMPTY_NEW_STATE));
  const hasChanges = isDraftDirty || isNewDraftDirty;
  const displayedNewImage = isNewImageCustom ? newStateDraft.Image : inheritedImage;
  const displayedDraftImage = isImageCustom ? draft?.Image : inheritedImage;

  const loadStates = useCallback(async (preferredStateName?: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await onFetchEventStates(type);
      const rawStates: unknown[] | null = Array.isArray(response)
        ? response
        : Array.isArray(response?.data)
          ? response.data
          : null;
      if (!rawStates || isOperationFailed(response)) {
        throw new Error(response?.message || 'Erreur lors de la récupération des états.');
      }
      const loaded = rawStates.map(normalizeState);
      const preferredState = preferredStateName
        ? loaded.find(
            (state) =>
              state.LibellePlanningEtat.trim().toLowerCase() === preferredStateName.toLowerCase()
          )
        : undefined;
      setStates(loaded);
      setSelectedId((previous) =>
        preferredState
          ? String(preferredState.IdPlanningEtat)
          : loaded.some((state) => String(state.IdPlanningEtat) === previous)
          ? previous
          : String(loaded[0]?.IdPlanningEtat ?? '')
      );
    } catch (loadError) {
      console.error('Failed to load appointment states', loadError);
      setError((loadError as Error).message || 'Erreur lors de la récupération des états.');
    } finally {
      setIsLoading(false);
    }
  }, [onFetchEventStates, type]);

  useEffect(() => {
    void loadStates();
  }, [loadStates]);

  useEffect(() => {
    setDraft(selectedState ? { ...selectedState } : null);
    setIsImageCustom(Boolean(selectedState?.Image));
    setIsAdding(false);
  }, [selectedState]);

  useEffect(() => {
    onDraftStateChange?.(
      isAdding ? { ...newStateDraft, LibellePlanningEtat: newName } : draft
    );
  }, [draft, isAdding, newName, newStateDraft, onDraftStateChange]);

  const updateDraft = <K extends keyof AppointmentState>(
    key: K,
    value: AppointmentState[K]
  ) => {
    if (key === 'LibellePlanningEtat' && isSelectedStateLocked) return;
    setDraft((previous) => (previous ? { ...previous, [key]: value } : previous));
  };

  const updateNewDraft = <K extends keyof AppointmentState>(
    key: K,
    value: AppointmentState[K]
  ) => {
    setNewStateDraft((previous) => ({ ...previous, [key]: value }));
  };

  const handleNewImageSelect = (image: ImageType) => {
    setIsNewImageCustom(true);
    updateNewDraft('Image', image);
  };

  const handleDraftImageSelect = (image: ImageType) => {
    setIsImageCustom(true);
    updateDraft('Image', image);
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!canEdit || !name) return;
    if (states.some((state) => state.LibellePlanningEtat.trim().toLowerCase() === name.toLowerCase())) {
      setError('Un état portant ce nom existe déjà.');
      return;
    }
    setIsCreatingState(true);
    setError(null);
    try {
      const response = await onCreateEventState(type, {
        EstVerrouillePlanningEtat: newStateDraft.EstVerrouillePlanningEtat,
        EstHachurePlanningEtat: Number(newStateDraft.EstHachurePlanningEtat) === 1 ? 1 : 0,
        LibellePlanningEtat: name,
        ActifPlanningEtat: newStateDraft.ActifPlanningEtat ?? 1,
        CouleurFondPlanningEtat: newStateDraft.CouleurFondPlanningEtat,
        CouleurBordurePlanningEtat: newStateDraft.CouleurBordurePlanningEtat,
        CouleurTextePlanningEtat: newStateDraft.CouleurTextePlanningEtat,
        IdImagePlanningEtat: newStateDraft.Image ? String(newStateDraft.Image.id) : null,
      });
      if (isOperationFailed(response)) {
        throw new Error(response?.message || "Erreur lors de la création de l'état.");
      }
      setNewName('');
      setIsAdding(false);
      setIsNewImageCustom(false);
      await loadStates(name);
    } catch (createError) {
      console.error('Failed to create appointment state', createError);
      setError((createError as Error).message || "Erreur lors de la création de l'état.");
    } finally {
      setIsCreatingState(false);
    }
  };

  const handleSave = async () => {
    if (!canEdit || !draft || !selectedState || isSaving) return;
    const stateToSave = {
      ...draft,
      LibellePlanningEtat: isSelectedStateLocked
        ? selectedState.LibellePlanningEtat
        : draft.LibellePlanningEtat.trim(),
    };
    setIsUpdatingState(true);
    setError(null);
    try {
      const response = await onSaveEventState(Number(draft.IdPlanningEtat), {
        IdPlanningEtat: draft.IdPlanningEtat,
        IdTypeDocument: draft.IdTypeDocument,
        EstVerrouillePlanningEtat: draft.EstVerrouillePlanningEtat,
        EstHachurePlanningEtat: Number(draft.EstHachurePlanningEtat) === 1 ? 1 : 0,
        LibellePlanningEtat: stateToSave.LibellePlanningEtat,
        ActifPlanningEtat: draft.ActifPlanningEtat,
        CouleurFondPlanningEtat: draft.CouleurFondPlanningEtat,
        CouleurBordurePlanningEtat: draft.CouleurBordurePlanningEtat,
        CouleurTextePlanningEtat: draft.CouleurTextePlanningEtat,
        IdImagePlanningEtat: draft.Image ? String(draft.Image.id) : null,
      });
      if (isOperationFailed(response)) {
        throw new Error(response?.message || "Erreur lors de l'enregistrement de l'état.");
      }
      setStates((previous) =>
        previous.map((state) =>
          Number(state.IdPlanningEtat) === Number(draft.IdPlanningEtat) ? stateToSave : state
        )
      );
      onEventStateUpdated?.(stateToSave);
    } catch (saveError) {
      console.error('Failed to save appointment state', saveError);
      setError((saveError as Error).message || "Erreur lors de l'enregistrement de l'état.");
    } finally {
      setIsUpdatingState(false);
    }
  };

  const handleCancelDraft = () => {
    if (isSaving) return;

    if (isAdding) {
      setNewName('');
      setNewStateDraft(EMPTY_NEW_STATE);
      setIsNewImageCustom(false);
      setError(null);
      return;
    }

    setDraft(selectedState ? { ...selectedState } : null);
    setIsImageCustom(Boolean(selectedState?.Image));
    setError(null);
  };

  const handleRequestDelete = async () => {
    if (!canEdit || !selectedState || isSaving) return;
    if (isStateLocked(selectedState)) {
      setError('Un état verrouillé ne peut pas être supprimé.');
      return;
    }
    setIsCheckingStateUsage(true);
    setError(null);
    try {
      const impact = await onCheckEventStateDeleteImpact(Number(selectedState.IdPlanningEtat));
      const status = Number(impact?.httpStatus ?? impact?.status);
      if (status === 409) {
        const data = isRecord(impact?.data) ? impact.data : null;
        const nested = data && isRecord(data.data) ? data.data : null;
        const message =
          impact?.message ??
          data?.message ??
          nested?.message ??
          `L’état « ${selectedState.LibellePlanningEtat} » est utilisé.`;
        setStatePendingDeletion(selectedState);
        setIsPendingStateUsed(true);
        setStateDeleteMessage(String(message));
      } else {
        if (isOperationFailed(impact)) {
          throw new Error(impact?.message || "Impossible de vérifier l'utilisation de l'état.");
        }
        setStatePendingDeletion(selectedState);
        setIsPendingStateUsed(false);
        setStateDeleteMessage(null);
      }
    } catch (deleteError) {
      console.error('Failed to check appointment state usage', deleteError);
      setError((deleteError as Error).message || "Impossible de vérifier l'utilisation de l'état.");
    } finally {
      setIsCheckingStateUsage(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!canEdit || !statePendingDeletion || isSaving) return;
    if (isStateLocked(statePendingDeletion)) {
      setError('Un état verrouillé ne peut pas être supprimé.');
      return;
    }
    setIsProcessingStateDeletion(true);
    setError(null);
    try {
      const stateId = Number(statePendingDeletion.IdPlanningEtat);
      const response = isPendingStateUsed
        ? await onDeactivateEventState(stateId)
        : await onDeleteEventState(stateId);
      if (isOperationFailed(response)) {
        throw new Error(
          response?.message ||
            (isPendingStateUsed
              ? "Erreur lors de la désactivation de l'état."
              : "Erreur lors de la suppression de l'état.")
        );
      }
      setStatePendingDeletion(null);
      setStateDeleteMessage(null);
      await loadStates();
    } catch (deleteError) {
      console.error(
        isPendingStateUsed
          ? 'Failed to deactivate appointment state'
          : 'Failed to delete appointment state',
        deleteError
      );
      setError(
        (deleteError as Error).message ||
          (isPendingStateUsed
            ? "Erreur lors de la désactivation de l'état."
            : "Erreur lors de la suppression de l'état.")
      );
    } finally {
      setIsProcessingStateDeletion(false);
    }
  };

  const closeDeleteModal = () => {
    if (isSaving) return;
    setStatePendingDeletion(null);
    setStateDeleteMessage(null);
    setError(null);
  };

  if (isLoading) {
    return <Loader message="Chargement des états…" />;
  }

  return (
    <>
      <section className={`flex flex-col gap-3 text-primary ${className || ''}`}>
        <div className="flex items-center justify-between gap-2">
          {collapsible ? (
            <h3 className="text-sm font-semibold">
              <button
                type="button"
                onClick={() => setIsExpanded((expanded) => !expanded)}
                aria-expanded={isExpanded}
                className="flex items-center gap-2 cursor-pointer"
              >
                Gestion des états
                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                />
              </button>
            </h3>
          ) : (
            <h3 className="text-sm font-semibold">Gestion des états</h3>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                if (deferSaveActions && isAdding) {
                  setIsAdding(false);
                  setNewName('');
                  setNewStateDraft(EMPTY_NEW_STATE);
                  setIsNewImageCustom(false);
                  setError(null);
                  return;
                }
                setNewName('');
                setNewStateDraft(EMPTY_NEW_STATE);
                setIsNewImageCustom(false);
                setIsAdding(true);
              }}
              aria-label={deferSaveActions && isAdding ? "Annuler l'ajout" : 'Ajouter un état'}
              title={deferSaveActions && isAdding ? "Annuler l'ajout" : 'Ajouter un état'}
              className="inline-flex items-center justify-center rounded-lg bg-primary-500 px-3 py-1.5 text-sm text-white hover:bg-primary-500-600 cursor-pointer"
            >
              {deferSaveActions && isAdding ? (
                <X size={16} aria-hidden="true" />
              ) : (
                <Plus size={16} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
        <div hidden={collapsible && !isExpanded}>
          {error && <p role="alert" className="text-sm text-red-600 mb-2">{error}</p>}
          <>
            {isAdding ? (
              <div className="flex flex-col gap-3 rounded-lg border border-light p-3">
                <div className={ROW_CLASS}>
                  <div className="flex gap-2">
                    <input
                      id="new-state-name"
                      autoFocus
                      value={newName}
                      onChange={(event) => setNewName(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          void handleCreate();
                        }
                      }}
                      maxLength={100}
                      placeholder="Libellé du nouvel état"
                      className={CONTROL_CLASS}
                    />
                    {!deferSaveActions && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleCreate()}
                          disabled={isSaving || !newName.trim()}
                          aria-label="Créer l’état"
                          className="shrink-0 rounded-lg bg-primary-500 px-3 py-2 text-sm text-white disabled:opacity-50"
                        >
                          {isCreatingState ? (
                            <Loader size="sm" className="text-white! cursor-pointer" />
                          ) : (
                            'Créer'
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsAdding(false)}
                          className="shrink-0 text-sm cursor-pointer"
                        >
                          Annuler
                        </button>
                      </>
                    )}
                  </div>
                  <label htmlFor="new-state-name" className={LABEL_CLASS}>
                    Libellé
                  </label>
                </div>

                {([
                  ['CouleurFondPlanningEtat', 'Couleur de fond', '#1E40AF', 'background'],
                  ['CouleurBordurePlanningEtat', 'Couleur de bordure', '#1E40AF', 'border'],
                  ['CouleurTextePlanningEtat', 'Couleur de texte', '#FFFFFF', 'text'],
                ] as const).map(([field, label, fallback, inheritedColorKey]) => (
                  <div key={field} className={ROW_CLASS}>
                    <div className="flex items-center gap-2 min-w-0">
                      <select
                        id={`new-state-${field}-mode`}
                        value={newStateDraft[field] === null ? 'inherit' : 'custom'}
                        onChange={(event) =>
                          updateNewDraft(
                            field,
                            event.target.value === 'inherit'
                              ? null
                              : newStateDraft[field] || fallback
                          )
                        }
                        disabled={!canEdit}
                        className={`${CONTROL_CLASS} cursor-pointer`}
                      >
                        <option value="inherit">Hérité de la ressource</option>
                        <option value="custom">Couleur personnalisée</option>
                      </select>
                      <div className="shrink-0">
                        <ColorHexInput
                          id={`new-state-${field}`}
                          value={newStateDraft[field] ?? undefined}
                          fallbackColor={inheritedColors?.[inheritedColorKey] || fallback}
                          canEdit={canEdit}
                          onChange={(value) => updateNewDraft(field, value)}
                        />
                      </div>
                    </div>
                    <label htmlFor={`new-state-${field}-mode`} className={LABEL_CLASS}>
                      {label}
                    </label>
                  </div>
                ))}

                <div className={ROW_CLASS}>
                  <div className="flex items-center gap-2 min-w-0">
                    <select
                      id="new-state-image-mode"
                      value={isNewImageCustom ? 'custom' : 'inherit'}
                      onChange={(event) => {
                        if (event.target.value === 'inherit') {
                          setIsNewImageCustom(false);
                          updateNewDraft('Image', null);
                        } else {
                          setIsNewImageCustom(true);
                        }
                      }}
                      disabled={!canEdit}
                      className={`${CONTROL_CLASS} cursor-pointer`}
                    >
                      <option value="inherit">Hériter de la ressource</option>
                      <option value="custom">Image personnalisée</option>
                    </select>
                    <div
                      className={`relative shrink-0 group ${canEdit ? 'cursor-pointer' : ''}`}
                      onClick={() => {
                        if (canEdit)
                          onOpenStateImageSelector?.(
                            displayedNewImage ?? null,
                            handleNewImageSelect
                          );
                      }}
                    >
                      {displayedNewImage?.image ? (
                        <img
                          src={displayedNewImage.image}
                          alt=""
                          className="h-10 w-10 rounded border object-cover"
                        />
                      ) : (
                        <div className="h-10 w-10 rounded border border-default bg-gray-200 flex items-center justify-center text-gray-400">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth={2}
                            stroke="currentColor"
                            className="w-5 h-5"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </div>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenStateImageSelector?.(
                              displayedNewImage ?? null,
                              handleNewImageSelect
                            );
                          }}
                          className="absolute -top-1 -right-1 w-4 h-4 bg-primary-500 text-white rounded-full flex items-center justify-center text-[10px] hover:bg-primary-500 transition-all duration-200 opacity-0 group-hover:opacity-100 shadow-sm cursor-pointer"
                          title="Modifier l'image"
                        >
                          <svg width="8" height="8" viewBox="0 0 16 16" fill="currentColor">
                            <path d="M12.146.146a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1 0 .708L10.5 8.207l-3-3L12.146.146zM11.207 9L8 5.793 1.146 12.646a.5.5 0 0 0-.146.354v2.5a.5.5 0 0 0 .5.5h2.5a.5.5 0 0 0 .354-.146L11.207 9zM4 15.5a.5.5 0 0 1-.5-.5v-2.293l8.5-8.5L14.293 6.5 5.793 15H4z" />
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>
                  <label htmlFor="new-state-image-mode" className={LABEL_CLASS}>
                    Image
                  </label>
                </div>

                <div className={ROW_CLASS}>
                  <label className="flex h-10 items-center gap-2 px-3 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={
                        newStateDraft.EstHachurePlanningEtat === true ||
                        Number(newStateDraft.EstHachurePlanningEtat) === 1
                      }
                      onChange={(event) =>
                        updateNewDraft('EstHachurePlanningEtat', event.target.checked ? 1 : 0)
                      }
                      disabled={!canEdit}
                    />
                    Hachurer l’événement
                  </label>
                  <span className={LABEL_CLASS}>Options</span>
                </div>
              </div>
            ) : states.length === 0 ? (
              <p className="text-sm ">Aucun état disponible.</p>
            ) : (
              <>
                <div className="flex gap-2 mb-3">
                  <select
                    aria-label="État à gérer"
                    value={selectedId}
                    onChange={(event) => setSelectedId(event.target.value)}
                    className={`${CONTROL_CLASS} flex-1 cursor-pointer`}
                  >
                    {states.map((state) => (
                      <option key={state.IdPlanningEtat} value={state.IdPlanningEtat}>
                        {state.LibellePlanningEtat || `État ${state.IdPlanningEtat}`}
                      </option>
                    ))}
                  </select>
                  {canEdit && !isSelectedStateLocked && (
                    <button
                      type="button"
                      onClick={() => void handleRequestDelete()}
                      disabled={isSaving}
                      aria-label="Supprimer l’état"
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                      title="Supprimer ou désactiver cet état"
                    >
                      {isCheckingStateUsage ? (
                        <Loader size="sm" className="text-red-600!" />
                      ) : (
                        <Trash2 size={16} aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>

                {draft && (
                  <div className="flex flex-col gap-3 rounded-lg border border-light p-3">
                    <div className={ROW_CLASS}>
                      {isSelectedStateLocked ? (
                        <span className="h-10 px-3 flex items-center text-sm font-semibold text-primary">
                          {draft.LibellePlanningEtat}
                        </span>
                      ) : (
                        <input
                          id="managed-state-name"
                          value={draft.LibellePlanningEtat}
                          maxLength={100}
                          onChange={(event) => updateDraft('LibellePlanningEtat', event.target.value)}
                          disabled={!canEdit}
                          className={CONTROL_CLASS}
                        />
                      )}
                      <label htmlFor="managed-state-name" className={LABEL_CLASS}>
                        Libellé
                      </label>
                    </div>

                    {([
                      ['CouleurFondPlanningEtat', 'Couleur de fond', '#1E40AF', 'background'],
                      ['CouleurBordurePlanningEtat', 'Couleur de bordure', '#1E40AF', 'border'],
                      ['CouleurTextePlanningEtat', 'Couleur de texte', '#FFFFFF', 'text'],
                    ] as const).map(([field, label, fallback, inheritedColorKey]) => (
                      <div key={field} className={ROW_CLASS}>
                        <div className="flex items-center gap-2 min-w-0">
                          <select
                            id={`managed-state-${field}-mode`}
                            value={draft[field] === null ? 'inherit' : 'custom'}
                            onChange={(event) =>
                              updateDraft(
                                field,
                                event.target.value === 'inherit' ? null : draft[field] || fallback
                              )
                            }
                            disabled={!canEdit}
                            className={`${CONTROL_CLASS} cursor-pointer`}
                          >
                            <option value="inherit">Hérité de la ressource</option>
                            <option value="custom">Couleur personnalisée</option>
                          </select>
                          <div className="shrink-0">
                            <ColorHexInput
                              id={`managed-state-${field}`}
                              value={draft[field] ?? undefined}
                              fallbackColor={inheritedColors?.[inheritedColorKey] || fallback}
                              canEdit={canEdit}
                              onChange={(value) => updateDraft(field, value)}
                            />
                          </div>
                        </div>
                        <label htmlFor={`managed-state-${field}-mode`} className={LABEL_CLASS}>
                          {label}
                        </label>
                      </div>
                    ))}

                    <div className={ROW_CLASS}>
                      <div className="flex items-center gap-2 min-w-0">
                        <select
                          id="managed-state-image-mode"
                          value={isImageCustom ? 'custom' : 'inherit'}
                          onChange={(event) => {
                            if (event.target.value === 'inherit') {
                              setIsImageCustom(false);
                              updateDraft('Image', null);
                            } else {
                              setIsImageCustom(true);
                            }
                          }}
                          disabled={!canEdit}
                          className={`${CONTROL_CLASS} cursor-pointer`}
                        >
                          <option value="inherit">Hériter de la ressource</option>
                          <option value="custom">Image personnalisée</option>
                        </select>

                        <div
                          className={`relative shrink-0 group ${canEdit ? 'cursor-pointer' : ''}`}
                          onClick={() => {
                            if (canEdit)
                              onOpenStateImageSelector?.(
                                displayedDraftImage ?? null,
                                handleDraftImageSelect
                              );
                          }}
                        >
                          {displayedDraftImage?.image ? (
                            <img
                              src={displayedDraftImage.image}
                              alt=""
                              className="h-10 w-10 rounded border object-cover"
                            />
                          ) : (
                            <div className="h-10 w-10 rounded border border-default bg-gray-200 flex items-center justify-center text-gray-400">
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                fill="none"
                                viewBox="0 0 24 24"
                                strokeWidth={2}
                                stroke="currentColor"
                                className="w-5 h-5"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </div>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenStateImageSelector?.(
                                  displayedDraftImage ?? null,
                                  handleDraftImageSelect
                                );
                              }}
                              className="absolute -top-1 -right-1 w-4 h-4 bg-primary-500 text-white rounded-full flex items-center justify-center text-[10px] hover:bg-primary-500 transition-all duration-200 opacity-0 group-hover:opacity-100 shadow-sm cursor-pointer"
                              title="Modifier l'image"
                            >
                              <svg width="8" height="8" viewBox="0 0 16 16" fill="currentColor">
                                <path d="M12.146.146a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1 0 .708L10.5 8.207l-3-3L12.146.146zM11.207 9L8 5.793 1.146 12.646a.5.5 0 0 0-.146.354v2.5a.5.5 0 0 0 .5.5h2.5a.5.5 0 0 0 .354-.146L11.207 9zM4 15.5a.5.5 0 0 1-.5-.5v-2.293l8.5-8.5L14.293 6.5 5.793 15H4z" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </div>
                      <label htmlFor="managed-state-image-mode" className={LABEL_CLASS}>
                        Icône
                      </label>
                    </div>

                    <div className={ROW_CLASS}>
                      <label className="flex h-10 items-center gap-2 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          checked={
                            draft.EstHachurePlanningEtat === true ||
                            Number(draft.EstHachurePlanningEtat) === 1
                          }
                          onChange={(event) =>
                            updateDraft('EstHachurePlanningEtat', event.target.checked ? 1 : 0)
                          }
                          disabled={!canEdit}
                        />
                        Hachurer l’événement
                      </label>
                      <span className={LABEL_CLASS}>Options</span>
                    </div>

                    {canEdit && !deferSaveActions && (
                      <button
                        type="button"
                        onClick={() => void handleSave()}
                        disabled={isSaving || !draft.LibellePlanningEtat.trim()}
                        aria-label="Enregistrer l’état"
                        className="self-start rounded-lg bg-primary-500 px-3 py-2 text-sm text-white disabled:opacity-50 cursor-pointer"
                      >
                        {isUpdatingState ? (
                          <Loader size="sm" className="text-white!" />
                        ) : (
                          'Enregistrer l’état'
                        )}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </>
        </div>
        <div className="mt-auto grid grid-cols-2 gap-3 border-t border-light pt-4">
          <button
            type="button"
            onClick={() => void (isAdding ? handleCreate() : handleSave())}
            disabled={
              !canEdit ||
              !hasChanges ||
              isSaving ||
              (isAdding ? !newName.trim() : !draft?.LibellePlanningEtat.trim())
            }
            className="cursor-pointer min-h-12 rounded-lg bg-primary-500 px-4 py-3 text-sm font-medium text-white hover:bg-primary-600 disabled:opacity-50"
          >
            {isSaving ? <Loader size="sm" className="text-white!" /> : 'Enregistrer'}
          </button>
          <button
            type="button"
            onClick={handleCancelDraft}
            disabled={!canEdit || !hasChanges || isSaving}
            className="cursor-pointer min-h-12 rounded-lg border border-default bg-white px-4 py-3 text-sm font-medium text-primary hover:bg-gray-50 disabled:opacity-50"
          >
            Annuler
          </button>
        </div>
      </section>
      <DeleteModal
        isOpen={Boolean(statePendingDeletion)}
        onClose={closeDeleteModal}
        title={isPendingStateUsed ? 'État utilisé' : 'Supprimer un état'}
        scenario={{
          title: isPendingStateUsed ? 'Cet état est utilisé' : 'Confirmer la suppression',
          description: (
            <div className="space-y-2">
              <p>
                {stateDeleteMessage ||
                  `Confirmez-vous la suppression de l’état « ${statePendingDeletion?.LibellePlanningEtat} » ?`}
              </p>
              {isPendingStateUsed && (
                <p>Cet état ne sera pas supprimé ; il sera désactivé.</p>
              )}
              {error && <p role="alert" className="text-red-600">{error}</p>}
            </div>
          ),
          iconColor: isPendingStateUsed ? 'orange' : 'red',
          iconType: isPendingStateUsed ? 'warning' : 'trash',
          actions: [
            {
              label: isProcessingStateDeletion
                ? ''
                : isPendingStateUsed
                  ? 'Désactiver'
                  : 'Supprimer',
              ariaLabel: isPendingStateUsed ? 'Désactiver cet état' : 'Supprimer cet état',
              onClick: () => void handleConfirmDelete(),
              variant: isPendingStateUsed ? 'secondary' : 'primary',
              isLoading: isProcessingStateDeletion,
              disabled: isSaving,
            },
            {
              label: 'Annuler',
              onClick: closeDeleteModal,
              variant: 'cancel',
              disabled: isSaving,
            },
          ],
        }}
      />
    </>
  );
};

export default AppointmentStatesManager;