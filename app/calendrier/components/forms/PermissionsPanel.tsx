"use client";
import { useId, useMemo, useState } from 'react';
import type { DroitsRessource } from '../../types';

const RESOURCE_RIGHTS: { key: keyof DroitsRessource; label: string }[] = [
  { key: 'canView', label: 'Consulter' },
  { key: 'canAdd', label: 'Ajouter' },
  { key: 'canEdit', label: 'Modifier' },
  { key: 'canDelete', label: 'Supprimer' },
];

function CircularCheckbox({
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
      {/* Cercle extérieur vide */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full border-[1.5px] border-default transition-colors duration-200 peer-checked:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40 peer-disabled:opacity-40"
      />
      {/* Rond intérieur plein qui grossit depuis le centre en laissant un fin filet */}
      <span
        aria-hidden="true"
        className="pointer-events-none h-3 w-3 scale-0 rounded-full bg-primary transition-transform duration-200 ease-out peer-checked:scale-100 peer-disabled:opacity-40 motion-reduce:transition-none"
      />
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
  onPermissionChange: (
    IdPersonnel: number,
    droit: keyof DroitsRessource,
    enabled: boolean
  ) => void;
  resourceAddable: boolean;
  onResourceAddableChange: (enabled: boolean) => void;
  title?: string;
  subtitle?: string;
  searchPlaceholder?: string;
  className?: string;
}

export function PermissionsPanel({
  usersWithPermission,
  onPermissionChange,
  resourceAddable,
  onResourceAddableChange,
  title = "Gestion des permissions",
  subtitle,
  searchPlaceholder = "Rechercher un utilisateur...",
  className = "",
}: PermissionsPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputId = useId();

  const filteredUsers = useMemo(() => {
    if (!searchQuery) return usersWithPermission;

    const query = searchQuery.toLowerCase();
    return usersWithPermission.filter(
      (user) =>
        user.NomPersonnel?.toLowerCase().includes(query) ||
        user.PrenomPersonnel?.toLowerCase().includes(query) ||
        (user?.Initials && user.Initials.toLowerCase().includes(query))
    );
  }, [usersWithPermission, searchQuery]);

  return (
    <section
      className={`flex h-full flex-col overflow-hidden rounded-xl border border-default bg-card ${className}`}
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
          {filteredUsers.length} utilisateur(s)
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-default bg-secondary px-3.5 py-2.5 text-sm font-medium text-primary transition-colors hover:border-primary/50">
          <CircularCheckbox
            checked={resourceAddable}
            onChange={onResourceAddableChange}
          />
          Ressource ajoutable au planning
        </label>

        <div className="relative">
          <label className="sr-only" htmlFor={searchInputId}>
            Rechercher un utilisateur
          </label>
          <input
            id={searchInputId}
            type="text"
            placeholder={searchPlaceholder}
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            className="w-full rounded-lg border border-default bg-card py-2 pl-9 pr-9 text-sm text-primary placeholder:text-tertiary focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <svg
            aria-hidden="true"
            className="absolute left-3 top-2.5 h-4 w-4 text-tertiary"
            fill="none"
            viewBox="0 0 20 20"
          >
            <path
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="m19 19-4-4m0-7A7 7 0 1 1 1 8a7 7 0 0 1 14 0Z"
            />
          </svg>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Effacer la recherche"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-tertiary transition-colors hover:bg-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <svg
                aria-hidden="true"
                className="h-4 w-4"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          )}
        </div>

        <div className="max-h-[340px] flex-1 overflow-auto rounded-lg border border-default">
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
                    className="w-20 border-b border-default px-2 py-2.5 text-center font-semibold text-primary"
                  >
                    {right.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((user, index) => (
                <tr
                  key={user.IdPersonnel}
                  className={`border-b border-default last:border-b-0 transition-colors hover:bg-primary-500-50 ${
                    index % 2 === 0 ? 'bg-card' : 'bg-secondary'
                  }`}
                >
                  <td className="px-3 py-2 font-medium text-primary">
                    <div className="flex items-center gap-2">
                      {user.Initials && (
                        <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-500 text-[10px] font-bold text-white">
                          {user.Initials}
                        </div>
                      )}
                      <span className="truncate">
                        {user.NomPersonnel} {user.PrenomPersonnel}
                      </span>
                    </div>
                  </td>
                  {RESOURCE_RIGHTS.map((right) => {
                    const disabled = right.key === 'canAdd' && !resourceAddable;
                    return (
                      <td key={right.key} className="px-1 py-1 text-center">
                        <label
                          className={`inline-flex min-h-9 min-w-9 items-center justify-center ${
                            disabled ? 'cursor-not-allowed' : 'cursor-pointer'
                          }`}
                        >
                          <CircularCheckbox
                            checked={Boolean(user.droits?.[right.key])}
                            disabled={disabled}
                            onChange={(enabled) =>
                              onPermissionChange(user.IdPersonnel, right.key, enabled)
                            }
                            ariaLabel={`${right.label} pour ${user.NomPersonnel} ${user.PrenomPersonnel}`}
                          />
                        </label>
                      </td>
                    );
                  })}
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-tertiary">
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
      </div>
    </section>
  );
}

export default PermissionsPanel;
