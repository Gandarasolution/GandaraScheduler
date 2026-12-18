import { memo, useEffect, useState } from "react";
import Modal from "./Modal";
import { FilterCategory, FilterConfig, ActiveFilters, FilterOption } from "../../utils/searchAndFilterUtils";
import { Combobox } from "../ui/Combobox";
import ressourceService from "@/app/service/ressource.service";

const filterOptionsCache: Record<string, { timestamp: number; data: Record<string, FilterOption[]> }> = {};
const CACHE_DURATION_MS = 60 * 60 * 1000;

const isFilterOption = (option: unknown): option is FilterOption =>
  typeof option === 'object' &&
  option !== null &&
  'value' in option &&
  typeof option.value === 'string' &&
  'label' in option &&
  typeof option.label === 'string';

const normalizeFilterOptions = (options: unknown): FilterOption[] =>
  Array.isArray(options)
    ? options.flatMap((option): FilterOption[] => {
        if (typeof option === 'string') return [{ value: option, label: option }];
        return isFilterOption(option) ? [option] : [];
      })
    : [];

type FilterModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (filters: ActiveFilters) => boolean | void | Promise<boolean | void>;
  onApply: (filters: ActiveFilters) => void;
  keyOfFilter: { [key: string]: { label: string; type: 'checkbox' | 'select' | 'radio' | 'search' | 'combobox' | 'badge'; badgeColors?: Record<string, string> } };
  title?: string;
  viewType?: string;
};

const FilterModal: React.FC<FilterModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  onApply,
  keyOfFilter,
  title,
  viewType
}) => {
  const createLocalFilterConfig = (): FilterConfig =>
    Object.entries(keyOfFilter).reduce((config, [key, filter]) => {
      config[key] = {
        ...filter,
        options: []
      };
      return config;
    }, {} as FilterConfig);

  const [localFilterConfig, setLocalFilterConfig] = useState<FilterConfig>(createLocalFilterConfig);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeFilters, setActiveFilters] = useState<ActiveFilters>({});

  const toggleFilter = (categoryKey: string, value: string) => {
    setActiveFilters(prev => {
      const currentList = prev[categoryKey] || [];
      const isSelected = currentList.includes(value);

      // 1. Calcul de la nouvelle liste pour la clé cliquée
      const updatedList = isSelected
        ? currentList.filter(item => item !== value)
        : [...currentList, value];

      const next = {
        ...prev,
        [categoryKey]: updatedList,
      };

      // 2. Nettoyage global : conserve uniquement les clés ayant au moins 1 élément
      return Object.fromEntries(
        Object.entries(next).filter(([, val]) => Array.isArray(val) && val.length > 0)
      );
    });
  };

  useEffect(() => {
    console.log("Active Filters Updated:", activeFilters);
  }, [activeFilters]);

  
  const setSelectFilter = (categoryKey: string, value: string) => {
    setActiveFilters(prev => ({
      ...prev,
      [categoryKey]: [value]
    }));
  };

  const getBadgeClass = (option: FilterOption, category: FilterCategory) => {
    if (category.badgeColors && category.badgeColors[option.label]) {
      return category.badgeColors[option.label];
    }
    return 'bg-gray-100 text-gray-800';
  };

  const renderFilterInput = (categoryKey: string, category: FilterCategory) => {
    switch (category.type) {
      case 'checkbox':
        return (
          <div className={category.options.length > 4 ? "space-y-1" : "grid grid-cols-2 gap-2"}>
            {category.options.map(option => (
              <label key={option.value} className="flex items-center gap-2 cursor-pointer hover:bg-secondary p-2 rounded">
                <input
                  type="checkbox"
                  checked={activeFilters[categoryKey]?.includes(option.value) ?? false}
                  onChange={() => toggleFilter(categoryKey, option.value)}
                  className="rounded"
                />
                <span className="text-sm">{option.label}</span>
              </label>
            ))}
          </div>
        );

      case 'badge':
        return (
          <div className="flex flex-wrap gap-4">
            {category.options.map(option => {
              const isSelected = activeFilters[categoryKey]?.includes(option.value) ?? false;
              const badgeClass = getBadgeClass(option, category);
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => toggleFilter(categoryKey, option.value)}
                  className={`
                    inline-flex items-center px-3 py-1.5 rounded-3xl text-xs font-medium
                    transition-all duration-200
                    ${badgeClass}
                    ${isSelected 
                      ? 'ring-1 ring-primary ring-offset-2 scale-105' 
                      : 'opacity-70 hover:opacity-100 hover:scale-105'
                    }
                  `}
                >
                  {option.label}
                  {isSelected && (
                    <svg className="ml-1 h-3 w-3" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        );

      case 'select':        
        return (
          <select
            value={activeFilters[categoryKey]?.[0] || ''}
            onChange={(e) => setSelectFilter(categoryKey, e.target.value)}
            className="w-full p-2 border border-light rounded focus:outline-none focus:border-primary"
          >
            <option value="">Tous</option>
            {category.options.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        );

      case 'radio':
        return (
          <div className="space-y-1">
            {category.options.map(option => (
              <label key={option.value} className="flex items-center gap-2 cursor-pointer hover:bg-secondary p-2 rounded">
                <input
                  type="radio"
                  name={categoryKey}
                  checked={activeFilters[categoryKey]?.includes(option.value) ?? false}
                  onChange={() => setSelectFilter(categoryKey, option.value)}
                  className="rounded-full"
                />
                <span className="text-sm">{option.label}</span>
              </label>
            ))}
          </div>
        );
        case 'combobox':
        return (
          <Combobox
            multiple={true}
            options={category.options}
            value={activeFilters[categoryKey] || []}
            onValueChange={(newValues: string[]) =>
              setActiveFilters((prev: ActiveFilters): ActiveFilters => {
                // 1. Sécurité : s'assurer que prev est toujours un objet {} et non un tableau []
                const next = Array.isArray(prev) ? {} : { ...prev };

                // 2. Si le tableau contient des éléments, on enregistre
                if (Array.isArray(newValues) && newValues.length > 0) {
                  next[categoryKey] = newValues;
                } else {
                  // 3. Sinon, on SUPPRIME la clé pour éviter { chargeAffaire: [] }
                  delete next[categoryKey];
                }

                return next;
              })
            }
            placeholder="Sélectionner..."
          />
        );

      default:
        return null;
    }
  };

  useEffect(() => {
    setLocalFilterConfig(createLocalFilterConfig());
  }, [keyOfFilter]);

  useEffect(() => {
    if (isOpen) {
      const keys = Object.keys(keyOfFilter);
      if (keys.length === 0) return;

      const cacheKey = (viewType || '') + '_' + keys.join(',');
      const now = Date.now();
      const shouldReloadActiveFilters = viewType === 'chantier-table';

      if (!shouldReloadActiveFilters &&
        filterOptionsCache[cacheKey] &&
        now - filterOptionsCache[cacheKey].timestamp < CACHE_DURATION_MS) {
        const cachedData = filterOptionsCache[cacheKey].data;
        setLocalFilterConfig(prev => {
          const updatedConfig = { ...prev };
          for (const key of Object.keys(cachedData)) {
            if (updatedConfig[key]) {
              updatedConfig[key] = {
                ...updatedConfig[key],
                options: normalizeFilterOptions(cachedData[key])
              };
            }
          }
          return updatedConfig;
        });
        return;
      }

      setIsLoading(true);

      ressourceService.getFilterOptionsDynamic(viewType || '', keys)
        .then(response => {
          if (response?.success && response.data) {
            const responseData = response.data;
            const filterOptions = responseData.filters ?? responseData.Filters ?? responseData;
            const loadedActiveFilters = responseData.activeFilter ?? responseData.activeFilters ?? responseData.ActiveFilters ?? {};

            if (!shouldReloadActiveFilters) {
              filterOptionsCache[cacheKey] = {
                timestamp: Date.now(),
                data: Object.fromEntries(
                  Object.entries(filterOptions).map(([key, options]) => [
                    key,
                    normalizeFilterOptions(options)
                  ])
                )
              };
            }

            setLocalFilterConfig(prev => {
              const updatedConfig = { ...prev };
              for (const key of Object.keys(filterOptions)) {
                if (updatedConfig[key] && typeof updatedConfig[key] === 'object' && 'options' in updatedConfig[key]!) {
                  updatedConfig[key] = {
                    ...updatedConfig[key],
                    options: normalizeFilterOptions(filterOptions[key])
                  } as FilterCategory;
                }
              }
              return updatedConfig;
            });

            if (loadedActiveFilters && typeof loadedActiveFilters === 'object') {
              setActiveFilters(loadedActiveFilters);
            }
          }
        })
        .catch(err => console.error("Erreur lors de la récupération des options de filtres :", err))
        .finally(() => setIsLoading(false));
    }
  }, [isOpen, keyOfFilter, viewType]);

  return (
    <Modal 
      isOpen={isOpen}
      onClose={onClose}
      title={title} 
      className="w-[95vw] max-w-6xl"
      classNameContent="px-4"
    >
      {isLoading ? (
        <div className="flex justify-center items-center py-10">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      ) : (
        <>
          {/* Layout en colonnes CSS pour rendre l'espacement vertical indépendant à gauche et à droite */}
          <div className="columns-1 lg:columns-2 gap-x-8 poppins text-primary py-4">
            {Object.entries(localFilterConfig)
              .filter(([key]) => key !== 'activeFilters')
              .map(([key, category]) => {
                if (typeof category !== 'object' || !('label' in category)) return null;
                const filterCategory = category as FilterCategory;
                
                return (
                  <div key={key} className="break-inside-avoid mb-5 space-y-3">
                    <div className="flex items-center justify-between w-full">
                      <h3 className="font-semibold">{filterCategory.label}</h3>
                      <button 
                        onClick={() => {
                          setActiveFilters(prev => ({
                            ...prev,
                            [key]: []
                          }));
                        }}
                        className="mr-3 p-1.5 rounded-lg text-red-400 hover:bg-red-50 transition-colors duration-200 cursor-pointer"
                        title="Réinitialiser ce filtre"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" className="bi bi-trash3-fill" viewBox="0 0 16 16">
                          <path d="M11 1.5v1h3.5a.5.5 0 0 1 0 1h-.538l-.853 10.66A2 2 0 0 1 11.115 16h-6.23a2 2 0 0 1-1.994-1.84L2.038 3.5H1.5a.5.5 0 0 1 0-1H5v-1A1.5 1.5 0 0 1 6.5 0h3A1.5 1.5 0 0 1 11 1.5m-5 0v1h4v-1a.5.5 0 0 0-.5-.5h-3a.5.5 0 0 0-.5.5M4.5 5.029l.5 8.5a.5.5 0 1 0 .998-.06l-.5-8.5a.5.5 0 1 0-.998.06m6.53-.528a.5.5 0 0 0-.528.47l-.5 8.5a.5.5 0 0 0 .998.058l.5-8.5a.5.5 0 0 0-.47-.528M8 4.5a.5.5 0 0 0-.5.5v8.5a.5.5 0 0 0 1 0V5a.5.5 0 0 0-.5-.5"/>
                        </svg>
                      </button>
                    </div>
                    {renderFilterInput(key, filterCategory)}
                  </div>
                );
              })}
          </div>
          <div className="py-4 flex items-center justify-between">
            <button
              onClick={() => {
                setActiveFilters({});
              }}
              className="text-primary-500 rounded-lg cursor-pointer hover:bg-gray-100 px-4 py-2"
            >
              Réinitialiser
            </button>
            <button
            disabled={isSubmitting}
            onClick={async () => {
              setIsSubmitting(true);
              try {
                const submitted = await onSubmit(activeFilters);
                if (submitted !== false) {
                  onClose();
                  onApply(activeFilters);
                }
              } finally {
                setIsSubmitting(false);
              }
            }}
            className="px-4 py-2 cursor-pointer bg-primary-500 text-white rounded hover:bg-primary-500-600 transition rounded-lg disabled:cursor-not-allowed disabled:opacity-60 inline-flex items-center gap-2"
            >
            {isSubmitting && (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            )}
            {isSubmitting ? 'Enregistrement...' : 'Appliquer les filtres'}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
};

export default memo(FilterModal);