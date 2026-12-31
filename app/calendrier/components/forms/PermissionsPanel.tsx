"use client";
import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { DroitsRessource } from '../../types';
import Combobox from '../ui/Combobox';
import { Loader } from '../ui';

const RESOURCE_RIGHTS: { key: keyof DroitsRessource; label: string }[] = [
  { key: 'canView', label: 'Consulter' },
  { key: 'canAdd', label: 'Ajouter' },
  { key: 'canEdit', label: 'Modifier' },
  { key: 'canDelete', label: 'Supprimer' },
];

function StyledCheckbox({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    <span className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        aria-label={ariaLabel}
        className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 rounded-[5px] border-2 shadow-sm transition-all duration-150 peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20 motion-reduce:transition-none ${
          checked
            ? "border-primary bg-primary"
            : "border-default bg-card"
        } ${disabled ? "opacity-50" : ""}`}
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        className={`pointer-events-none absolute z-0 h-3.5 w-3.5 text-primary-500 transition-all duration-150 motion-reduce:transition-none ${
          checked ? "scale-100 opacity-100" : "scale-75 opacity-0"
        } ${disabled ? "opacity-50" : ""}`}
      >
        <path
          d="m5 12 4 4L19 6"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export interface UserWithPermission {
  IdPersonnel: number;
  NomPersonnel: string;
  PrenomPersonnel: string;
  Initials?: string;
  droits?: Partial<DroitsRessource>;
}

export interface PermissionsPanelProps {
  usersWithPermission: UserWithPermission[];
  availableUsers: UserWithPermission[];
  availableUsersError: string | null;
  onAddUser: (IdPersonnel: number) => void;
  onPermissionChange: (
    IdPersonnel: number,
    droit: keyof DroitsRessource,
    enabled: boolean
  ) => void;
  onRemoveUser: (IdPersonnel: number) => void;
  hasUnsavedChanges: boolean;
  isSaving: boolean;
  saveError: string | null;
  onSave: () => void;
  resourceAddable: boolean;
  onResourceAddableChange: (enabled: boolean) => void;
  title?: string;
  subtitle?: string;
  searchPlaceholder?: string;
  className?: string;
}

export function PermissionsPanel({
  usersWithPermission,
  availableUsers,
  availableUsersError,
  onAddUser,
  onPermissionChange,
  onRemoveUser,
  hasUnsavedChanges,
  isSaving,
  saveError,
  onSave,
  resourceAddable,
  onResourceAddableChange,
  title = "Gestion des permissions",
  subtitle,
  searchPlaceholder = "Rechercher un utilisateur...",
  className = "",
}: PermissionsPanelProps) {
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);

  const availableUserOptions = useMemo(
    () =>
      availableUsers
        .filter(
          (user) =>
            !usersWithPermission.some(
              (permissionUser) => Number(permissionUser.IdPersonnel) === user.IdPersonnel
            )
        )
        .map((user) => ({
          value: String(user.IdPersonnel),
          label: `${user.NomPersonnel} ${user.PrenomPersonnel}`.trim(),
        })),
    [availableUsers, usersWithPermission]
  );

  return (
    <section
      className={`flex h-full max-h-[540px] min-h-0 flex-col overflow-hidden rounded-xl border border-default bg-card ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-default px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="18"
            fill="currentColor"
            className="shrink-0 text-primary"
          >
            <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z" />
          </svg>
          <div className="text-left">
            <h3 className="text-sm font-semibold text-primary">{title}</h3>
            {subtitle && <p className="text-xs text-tertiary">{subtitle}</p>}
          </div>
        </div>
        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-tertiary">
          {usersWithPermission.length} utilisateur(s)
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-default bg-secondary px-3.5 py-2.5 text-sm font-medium text-primary transition-colors hover:border-primary/50">
          <StyledCheckbox
            checked={resourceAddable}
            onChange={onResourceAddableChange}
          />
          Ressource ajoutable au planning
        </label>

        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Combobox
              multiple
              options={availableUserOptions}
              value={selectedUserIds}
              onValueChange={setSelectedUserIds}
              placeholder={searchPlaceholder}
              disabled={isSaving}
            />
          </div>
          <button
            type="button"
            disabled={selectedUserIds.length === 0 || isSaving}
            onClick={() => {
              for (const selectedUserId of selectedUserIds) {
                const IdPersonnel = Number(selectedUserId);
                if (Number.isFinite(IdPersonnel)) onAddUser(IdPersonnel);
              }
              setSelectedUserIds([]);
            }}
            className="shrink-0 rounded-lg bg-primary-500 px-3 py-2.5 text-sm font-medium text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
          >
            Ajouter
          </button>
        </div>
        {!availableUsersError && availableUserOptions.length === 0 && (
          <p className="text-xs text-tertiary">
            Aucun utilisateur disponible à ajouter.
          </p>
        )}
        {availableUsersError && (
          <p role="alert" className="text-sm text-red-600">
            {availableUsersError}
          </p>
        )}

        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-default">
          <table className="w-full min-w-[32rem] text-xs">
            <thead className="sticky top-0 z-10 bg-secondary">
              <tr>
                <th
                  scope="col"
                  className="border-b border-default px-3 py-2.5 text-left font-semibold text-primary"
                >
                  Utilisateur
                </th>
                {RESOURCE_RIGHTS.map((right) => (
                  <th
                    key={right.key}
                    scope="col"
                    className={`w-20 border-b border-default px-2 py-2.5 text-center font-semibold ${
                      right.key === 'canAdd' && !resourceAddable
                        ? 'bg-gray-100 text-gray-400 opacity-40'
                        : 'text-primary'
                    }`}
                  >
                    {right.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {usersWithPermission.map((user, index) => (
                <tr
                  key={user.IdPersonnel}
                  className={`border-b border-default last:border-b-0 transition-colors hover:bg-primary-500-50 ${
                    index % 2 === 0 ? 'bg-card' : 'bg-secondary'
                  }`}
                >
                  <td className="px-3 py-2 font-medium text-primary">
                    <div className="flex items-center gap-2">
                      <span className="truncate">
                        {user.NomPersonnel} {user.PrenomPersonnel}
                      </span>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => onRemoveUser(user.IdPersonnel)}
                        aria-label={`Retirer les droits de ${user.NomPersonnel} ${user.PrenomPersonnel}`}
                        title="Retirer cet utilisateur de la liste des droits"
                        className="ml-auto cursor-pointer shrink-0 rounded p-1 text-tertiary transition-colors hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50 group"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4 group-hover:text-red-600" />
                      </button>
                    </div>
                  </td>
                  {RESOURCE_RIGHTS.map((right) => (
                    <td
                      key={right.key}
                      className={`px-1 py-1 text-center ${
                        right.key === 'canAdd' && !resourceAddable
                          ? 'bg-gray-100 opacity-40'
                          : ''
                      }`}
                    >
                      <label
                        className={`inline-flex min-h-9 min-w-9 items-center justify-center ${
                          right.key === 'canAdd' && !resourceAddable
                            ? 'cursor-not-allowed'
                            : 'cursor-pointer'
                        }`}
                      >
                        <StyledCheckbox
                          checked={Boolean(user.droits?.[right.key])}
                          disabled={isSaving || (right.key === 'canAdd' && !resourceAddable)}
                          onChange={(enabled) =>
                            onPermissionChange(user.IdPersonnel, right.key, enabled)
                          }
                          ariaLabel={`${right.label} pour ${user.NomPersonnel} ${user.PrenomPersonnel}`}
                        />
                      </label>
                    </td>
                  ))}
                </tr>
              ))}
              {usersWithPermission.length === 0 && (
                <tr>
                  <td colSpan={RESOURCE_RIGHTS.length + 1} className="py-8 text-center text-tertiary">
                    <div className="flex flex-col items-center gap-2">
                      <svg
                        aria-hidden="true"
                        className="h-8 w-8 text-tertiary"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                          clipRule="evenodd"
                        />
                      </svg>
                      <span className="text-sm">Aucun utilisateur trouvé</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {saveError && (
          <p role="alert" className="text-sm text-red-600">
            {saveError}
          </p>
        )}
        <button
          type="button"
          onClick={onSave}
          disabled={!hasUnsavedChanges || isSaving}
          className="cursor-pointer w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary-500 px-4 py-2.5 text-sm font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSaving ? (
            <>
              <Loader size="sm" className="text-white!" />
              <span>Enregistrement...</span>
            </>
          ) : (
            'Enregistrer les permissions'
          )}
        </button>
      </div>
    </section>
  );
}

export default PermissionsPanel;