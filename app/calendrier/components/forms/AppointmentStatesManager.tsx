import { ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppointmentState, ImageType, Item } from '../../types';
import { ColorHexInput, Loader } from '../ui';
import DeleteModal from '../modals/DeleteModal';

export type AppointmentStatesManagerProps = {
  type: Item['Type'];
  canEdit: boolean;
  className?: string;
  collapsible?: boolean;
  onFetchEventStates: (type: Item['Type']) => Promise<any>;
  onSaveEventState: (id: number, state: Record<string, unknown>) => Promise<any>;
  onCreateEventState: (
    state: Omit<AppointmentState, 'IdPlanningEtat' | 'Image'> & {
      Type: Item['Type'];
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

const AppointmentStatesManager: React.FC<AppointmentStatesManagerProps> = ({
  type,
  canEdit,
  className,
  collapsible = false,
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
    setDraft((previous) => (previous ? { ...previous, [key]: value } : previous));
  };

  const updateNewDraft = <K extends keyof AppointmentState>(
    key: K,
    value: AppointmentState[K]
  ) => {
    setNewStateDraft((previous) => ({ ...previous, [key]: value }));
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!canEdit || !name) return;
    if (states.some((state) => state.LibellePlanningEtat.trim().toLowerCase() === name.toLowerCase())) {
      setError('Un état portant ce nom existe déjà.');
      return;
    }
    const documentType = states[0]?.IdTypeDocument;
    if (documentType === undefined || documentType === null) {
      setError("Impossible de déterminer le type de document de l'état.");
      return;
    }
    setIsCreatingState(true);
    setError(null);
    try {
      const response = await onCreateEventState({
        IdTypeDocument: documentType,
        EstVerrouillePlanningEtat: newStateDraft.EstVerrouillePlanningEtat,
        EstHachurePlanningEtat: Number(newStateDraft.EstHachurePlanningEtat) === 1 ? 1 : 0,
        LibellePlanningEtat: name,
        ActifPlanningEtat: newStateDraft.ActifPlanningEtat ?? 1,
        CouleurFondPlanningEtat: newStateDraft.CouleurFondPlanningEtat,
        CouleurBordurePlanningEtat: newStateDraft.CouleurBordurePlanningEtat,
        CouleurTextePlanningEtat: newStateDraft.CouleurTextePlanningEtat,
        Type: type,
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
    setIsUpdatingState(true);
    setError(null);
    try {
      const response = await onSaveEventState(Number(draft.IdPlanningEtat), {
        IdPlanningEtat: draft.IdPlanningEtat,
        IdTypeDocument: draft.IdTypeDocument,
        EstVerrouillePlanningEtat: draft.EstVerrouillePlanningEtat,
        EstHachurePlanningEtat: Number(draft.EstHachurePlanningEtat) === 1 ? 1 : 0,
        LibellePlanningEtat: draft.LibellePlanningEtat.trim(),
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
          Number(state.IdPlanningEtat) === Number(draft.IdPlanningEtat) ? draft : state
        )
      );
      onEventStateUpdated?.(draft);
    } catch (saveError) {
      console.error('Failed to save appointment state', saveError);
      setError((saveError as Error).message || "Erreur lors de l'enregistrement de l'état.");
    } finally {
      setIsUpdatingState(false);
    }
  };

  const handleRequestDelete = async () => {
    if (!canEdit || !selectedState || isSaving) return;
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

  const stateImage = draft?.Image ?? null;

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
              setNewName('');
              setNewStateDraft({
                ...EMPTY_NEW_STATE,
                IdTypeDocument: states[0]?.IdTypeDocument ?? 0,
              });
              setIsNewImageCustom(false);
              setIsAdding(true);
            }}
            className="rounded-lg bg-primary-500 px-3 py-1.5 text-sm text-white hover:bg-primary-500-600 cursor-pointer"
          >
            Ajouter
          </button>
        )}
      </div>
      <div hidden={collapsible && !isExpanded}>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <>
          {isAdding ? (
            <div className="flex flex-col gap-3 rounded-lg border border-light p-3">
              <div className="flex gap-2">
                <input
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
                  aria-label="Libellé du nouvel état"
                  placeholder="Libellé du nouvel état"
                  className="min-w-0 flex-1 rounded-lg border border-default bg-white p-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => void handleCreate()}
                  disabled={isSaving || !newName.trim()}
                  aria-label="Créer l’état"
                  className="rounded-lg bg-primary-500 px-3 py-2 text-sm text-white disabled:opacity-50"
                >
                  {isCreatingState ? (
                    <Loader size="sm" className="text-white! cursor-pointer" />
                  ) : (
                    'Créer'
                  )}
                </button>
                <button type="button" onClick={() => setIsAdding(false)} className="text-sm cursor-pointer">
                  Annuler
                </button>
              </div>
              {([
                ['CouleurFondPlanningEtat', 'Couleur de fond', '#1E40AF'],
                ['CouleurBordurePlanningEtat', 'Couleur de bordure', '#1E40AF'],
                ['CouleurTextePlanningEtat', 'Couleur de texte', '#FFFFFF'],
              ] as const).map(([field, label, fallback]) => (
                <div key={field} className="flex flex-col gap-2">
                  <label
                    htmlFor={`new-state-${field}-mode`}
                    className="text-xs font-medium text-secondary"
                  >
                    {label}
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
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
                      className="rounded-lg border border-default bg-white p-2 text-xs disabled:opacity-60"
                    >
                      <option value="inherit">Hérité de la ressource</option>
                      <option value="custom">Couleur personnalisée</option>
                    </select>
                    {newStateDraft[field] !== null && (
                      <ColorHexInput
                        id={`new-state-${field}`}
                        label="Couleur"
                        value={newStateDraft[field]}
                        fallbackColor={fallback}
                        canEdit={canEdit}
                        onChange={(value) => updateNewDraft(field, value)}
                      />
                    )}
                  </div>
                </div>
              ))}
              <label className="flex items-center gap-2 text-sm">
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
              <div className="flex flex-col gap-2">
                <label htmlFor="new-state-image-mode" className="text-xs font-medium text-secondary">
                  Image
                </label>
                <div className="flex flex-wrap items-center gap-3">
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
                    className="rounded-lg border border-default bg-white p-2 text-xs disabled:opacity-60"
                  >
                    <option value="inherit">Hériter de la ressource</option>
                    <option value="custom">Image personnalisée</option>
                  </select>
                  {isNewImageCustom && (
                    <>
                      {newStateDraft.Image?.image && (
                        <img
                          src={newStateDraft.Image.image}
                          alt=""
                          className="h-10 w-10 rounded border object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onOpenStateImageSelector?.(newStateDraft.Image ?? null, (image) =>
                            updateNewDraft('Image', image)
                          )
                        }
                        disabled={!canEdit || !onOpenStateImageSelector}
                        className="rounded-lg border border-default px-3 py-2 text-xs disabled:opacity-50"
                      >
                        {newStateDraft.Image ? 'Modifier l’image' : 'Choisir une image'}
                      </button>
                    </>
                  )}
                  {!isNewImageCustom && (
                    <span className="text-xs text-secondary">Image héritée de la ressource</span>
                  )}
                </div>
              </div>
            </div>
          ) : states.length === 0 ? (
            <p className="text-sm text-secondary">Aucun état disponible.</p>
          ) : (
            <>
              <div className="flex gap-2 mb-3">
                <select
                  aria-label="État à gérer"
                  value={selectedId}
                  onChange={(event) => setSelectedId(event.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-default bg-white p-2 text-sm"
                >
                  {states.map((state) => (
                    <option key={state.IdPlanningEtat} value={state.IdPlanningEtat}>
                      {state.LibellePlanningEtat || `État ${state.IdPlanningEtat}`}
                    </option>
                  ))}
                </select>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => void handleRequestDelete()}
                    disabled={isSaving}
                    aria-label="Supprimer l’état"
                    className="rounded-lg border border-red-200 px-3 text-red-600 disabled:opacity-50 cursor-pointer"
                    title="Supprimer ou désactiver cet état"
                  >
                    {isCheckingStateUsage ? (
                      <Loader size="sm" className="text-red-600!" />
                    ) : (
                      'Supprimer'
                    )}
                  </button>
                )}
              </div>
              {draft && (
                <div className="flex flex-col gap-3 rounded-lg border border-light p-3">
                  <label className="flex flex-col gap-1 text-xs font-medium text-secondary">
                    Libellé
                    <input
                      value={draft.LibellePlanningEtat}
                      maxLength={100}
                      onChange={(event) => updateDraft('LibellePlanningEtat', event.target.value)}
                      disabled={!canEdit}
                      className="rounded-lg border border-default bg-white p-2 text-sm text-primary"
                    />
                  </label>
                  {([
                    ['CouleurFondPlanningEtat', 'Couleur de fond', '#1E40AF'],
                    ['CouleurBordurePlanningEtat', 'Couleur de bordure', '#1E40AF'],
                    ['CouleurTextePlanningEtat', 'Couleur de texte', '#FFFFFF'],
                  ] as const).map(([field, label, fallback]) => (
                    <div key={field} className="flex flex-col gap-2">
                      <label
                        htmlFor={`managed-state-${field}-mode`}
                        className="text-xs font-medium text-secondary"
                      >
                        {label}
                      </label>
                      <div className="flex flex-wrap items-center gap-3">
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
                          className="rounded-lg border border-default bg-white p-2 text-xs disabled:opacity-60 cursor-pointer"
                        >
                          <option value="inherit">Hérité de la ressource</option>
                          <option value="custom">Couleur personnalisée</option>
                        </select>
                        {draft[field] !== null && (
                          <ColorHexInput
                            id={`managed-state-${field}`}
                            label="Couleur"
                            value={draft[field]}
                            fallbackColor={fallback}
                            canEdit={canEdit}
                            onChange={(value) => updateDraft(field, value)}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                  
                  <div className="flex gap-3 flex-col">
                    <label htmlFor="managed-state-image-mode" className="text-xs font-medium text-secondary">
                      Image
                    </label>
                    <div className="flex items-center gap-3">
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
                        className="rounded-lg border border-default bg-white p-2 text-xs disabled:opacity-60 cursor-pointer"
                      >
                        <option value="inherit">Hériter de la ressource</option>
                        <option value="custom">Image personnalisée</option>
                      </select>
                      {stateImage?.image && (
                        <img src={stateImage.image} alt="" className="h-10 w-10 rounded border object-cover" />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onOpenStateImageSelector?.(stateImage, (image) => updateDraft('Image', image))
                        }
                        disabled={!canEdit || !onOpenStateImageSelector || !isImageCustom}
                        className={`cursor-pointer rounded-lg border border-default px-3 py-2 text-xs disabled:opacity-50 ${
                          isImageCustom ? '' : 'hidden'
                        }`}
                      >
                        {stateImage ? 'Modifier l’image' : 'Choisir une image'}
                      </button>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-sm">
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

                  {canEdit && (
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
