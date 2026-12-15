/**
 * @fileoverview Composant DataTableFrame - Vue tableau générique et réutilisable
 * 
 * Ce composant générique gère l'affichage de tableaux pour n'importe quel type de données.
 * 
 * Fonctionnalités :
 * - Tri par colonnes
 * - Surlignage en "L" au survol
 * - Calculs automatiques de largeurs basés sur le contenu réel
 *   * Mesure précise de la largeur du texte de chaque cellule
 *   * Largeur fixe de 70px pour les colonnes image
 *   * Largeur maximale de 300px par colonne
 *   * Adaptation automatique à la taille de la fenêtre
 *   * Redistribution proportionnelle de l'espace disponible
 * - Structure organisée par catégories
 * - Rendu personnalisable des cellules
 * - Support des fonctions de calcul dynamiques
 * - Responsive: s'adapte aux changements de taille de fenêtre
 * 
 * @component DataTableFrame
 * @author Gandara Solutions
 * @version 2.1.0 - Generic & Reusable avec calcul automatique des largeurs
 * 
 * @example
 * // Nomenclature des données :
 * // 1. Définir la structure des catégories
 * const categoriesStructure = [
 *   {
 *     key: 'general',
 *     label: 'Informations Générales',
 *     attributes: [
 *       { key: 'id', label: 'ID', type: 'number' },
 *       { key: 'name', label: 'Nom', type: 'string' },
 *       { key: 'image', label: 'Image', type: 'custom', renderer: (value, item) => <img src={value} /> }
 *     ]
 *   },
 *   {
 *     key: 'details',
 *     label: 'Détails',
 *     attributes: [
 *       { key: 'TM', label: 'Temps Marché', subKey: 'attributs' }, // Accède à item.attributs.TM
 *       { key: 'HR', label: 'Heures Réalisées', subKey: 'attributs' }, // Accède à item.attributs.HR
 *       { key: 'status', label: 'Statut' } // Accès direct à item.status (pas de subKey)
 *     ]
 *   }
 * ];
 * 
 * // 2. Définir les données
 * const items = [
 *   { 
 *     id: 1, 
 *     name: 'Item 1', 
 *     image: 'url',
 *     status: 'En cours',
 *     attributs: {  // Propriétés imbriquées accessibles via subKey dans AttributeConfig
 *       TM: '100h',
 *       HR: '75h'
 *     }
 *   }
 * ];
 * 
 * // 3. (Optionnel) Définir les fonctions de calcul dynamiques
 * const computedFields = {
 *   total: (item) => item.price * item.quantity,
 *   percentage: (item) => (item.completed / item.total) * 100
 * };
 * 
 * // 4. (Optionnel) Définir les largeurs de colonnes
 * const columnWidths = {
 *   id: 80,
 *   name: { min: 150, weight: 2 },
 *   image: 100
 * };
 * 
 * // 5. (Optionnel) Définir les renderers personnalisés
 * const customRenderers = {
 *   status: (value, item) => <Badge color={value}>{value}</Badge>,
 *   actions: (value, item) => <Button onClick={() => edit(item)}>Edit</Button>
 * };
 */

"use client";

import React, { useMemo, useState, useCallback, memo, useRef, useEffect } from 'react';
import FlexibleFrame from '../dnd/FlexibleFrame';
import type { ChantierItem, AbsenceItem, AutreItem } from '@/app/calendrier/types';

/**
 * Type générique pour un élément de données
 */
export type GenericDataItem = Record<string, any> & { id: number | string };

/**
 * Type pour les fonctions de calcul dynamiques
 */
export type ComputedField<T = GenericDataItem> = (item: T) => string | number;

/**
 * Type pour les renderers personnalisés
 */
export type CellRenderer<T = GenericDataItem> = (
  value: any,
  item: T,
  attributeKey: string
) => React.ReactNode;

export type PaginatedSearchResponse<T = GenericDataItem> = {
  success: boolean;
  data?:
    | T[]
    | {
        data?: T[];
        rows?: T[];
        items?: T[];
        TotalLignes?: number;
      };
  TotalLignes?: number;
  message?: string;
};

export type PaginatedSearchFunction<T = GenericDataItem> = (
  limit?: number,
  pageNum?: number,
  timeoutMs?: number,
) => Promise<PaginatedSearchResponse<T>>;

export type PaginatedInitialItem = ChantierItem | AbsenceItem | AutreItem;

/**
 * Interface pour la structure des attributs
 */
export interface AttributeConfig {
  /** Clé unique de l'attribut */
  key: string;
  /** Sous-clé pour les attributs imbriqués */
  subKey?: string;
  /** Label affiché dans l'en-tête */
  label: string;
  /** Type de données (pour le tri et l'affichage) */
  type?: 'string' | 'number' | 'date' | 'boolean' | 'custom' | 'hidden-column';
  /** Renderer personnalisé pour cette colonne */
  renderer?: CellRenderer;
  /** Indique si c'est une propriété de base de l'objet */
  isBaseProperty?: boolean;
  /** Indique si la colonne peut être triée */
  sortable?: boolean;
  /** Alignement du texte dans la cellule */
  align?: 'left' | 'center' | 'right';
  /** Clé de la colonne cachée à réafficher (pour type='hidden-column') */
  hiddenColumnKey?: string;
  /** Configuration de la largeur de la colonne */
  width?: number | ColumnWidthConfig;
}

/**
 * Interface pour la structure des catégories
 */
export interface CategoryStructure {
  /** Clé unique de la catégorie */
  key: string;
  /** Label affiché pour le groupe */
  label: string;
  /** Liste des attributs de cette catégorie */
  attributes: AttributeConfig[];
}

/**
 * Configuration des largeurs de colonnes
 */
export interface ColumnWidthConfig {
  /** Largeur fixe en pixels */
  fixed?: number;
  /** Largeur minimale en pixels */
  min?: number;
  /** Largeur maximale en pixels */
  max?: number;
  /** Poids pour la répartition de l'espace disponible */
  weight?: number;
}

/**
 * Props du composant DataTableFrame
 */
export interface DataTableFrameProps<T extends GenericDataItem = GenericDataItem> {
  /** Classes CSS additionnelles */
  className?: string;
  /** Styles inline */
  style?: React.CSSProperties;
  /** Structure des catégories et colonnes */
  categoriesStructure: CategoryStructure[];
  /** Données à afficher */
  items?: T[] | null;
  /** Élément à afficher pendant le chargement des données */
  loadingElement?: React.ReactNode;
  /** Indique si des lignes sont en cours de chargement */
  isRowsLoading?: boolean;
  /** Largeur du conteneur (auto-détectée si non fournie) */
  containerWidth?: number;
  /** Renderers personnalisés pour des colonnes spécifiques */
  customRenderers?: Record<string, CellRenderer<T>>;
  /** Active/désactive le surlignage en L au survol */
  enableHighlight?: boolean;
  /** Affiche les en-têtes de groupes */
  showGroupHeaders?: boolean;
  /** Classe CSS pour les en-têtes */
  headerClassName?: string;
  /** Taille de la police */
  FontSize?: number;
  /** Hauteur des cellules */
  heightCell?: number;
  /** Padding par cellule */
  cellPadding?: number;
  /** Affiche l'en-tête du tableau */
  withHeader?: boolean;
  /** Contenu personnalisé pour l'en-tête */
  customHeader?: React.ReactNode;
  /** Affiche la possibilité de cacher une colonne */
  showColumnVisibilityToggle?: boolean;
  /** Callback lors du clic droit sur une ligne */
  onRightClick?: (item: T, e: React.MouseEvent) => void;
  /** Callback lors du clic sur une ligne */
  onRowClick?: (item: T) => void;
  /** Callback lors du double-clic sur une cellule */
  onCellDoubleClick?: (item: T, attributeKey: string, value: any) => void;
  /** Tri initial */
  defaultSort?: {
    key: string;
    direction: 'asc' | 'desc';
  };
  /** Active la pagination */
  enablePagination?: boolean;
  /** Fonction de recherche distante utilisée par la pagination */
  paginatedSearchFunction?: PaginatedSearchFunction<T>;
  /** Clé pour forcer le rafraîchissement des données (si pagination) */
  refreshKey?: number;
  /** Événement temps réel pour mettre à jour le tableau sans appel API */
  realtimeUpdate?: { action: string; data: any } | null;
}

/**
 * Composant DataTableFrame - Tableau générique et réutilisable
 */
export interface DataTableFrameProps<T extends GenericDataItem = GenericDataItem> {
  className?: string;
  style?: React.CSSProperties;
  categoriesStructure: CategoryStructure[];
  items?: T[] | null;
  loadingElement?: React.ReactNode;
  isRowsLoading?: boolean;
  containerWidth?: number;
  customRenderers?: Record<string, CellRenderer<T>>;
  enableHighlight?: boolean;
  showGroupHeaders?: boolean;
  headerClassName?: string;
  FontSize?: number;
  heightCell?: number;
  cellPadding?: number;
  withHeader?: boolean;
  customHeader?: React.ReactNode;
  showColumnVisibilityToggle?: boolean;
  onRightClick?: (item: T, e: React.MouseEvent) => void;
  onRowClick?: (item: T) => void;
  onCellDoubleClick?: (item: T, attributeKey: string, value: any) => void;
  defaultSort?: {
    key: string;
    direction: 'asc' | 'desc';
  };
  enablePagination?: boolean;
  paginatedSearchFunction?: PaginatedSearchFunction<T>;
  refreshKey?: number;
  realtimeUpdate?: { action: string; data: any } | null;
}

const DataTableFrame = <T extends GenericDataItem = GenericDataItem>({
  className = '',
  style,
  categoriesStructure: categoriesStructureSource,
  items,
  loadingElement,
  isRowsLoading = false,
  FontSize = 14,
  cellPadding = 8,
  heightCell = 60,
  containerWidth: customContainerWidth,
  customRenderers = {},
  enableHighlight = true,
  showGroupHeaders = true,
  headerClassName = 'bg-primary-500-50',
  showColumnVisibilityToggle = true,
  withHeader = true,
  customHeader,
  onRowClick,
  onRightClick,
  onCellDoubleClick,
  defaultSort,
  enablePagination = false,
  paginatedSearchFunction,
  refreshKey,
  realtimeUpdate
}: DataTableFrameProps<T>) => {
  const DEFAULT_PAGE_SIZE = 20;
  const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
  
  const [containerWidth, setContainerWidth] = useState<number>(
    customContainerWidth || 1200
  );  
  
  const prevRefreshKeyRef = useRef(refreshKey);
  const prevRealtimeRef = useRef(realtimeUpdate);
  const prevSearchFuncRef = useRef(paginatedSearchFunction);
  const containerRef = useRef<HTMLDivElement>(null);
  const tableWidth = useRef<number>(containerWidth);

  // --- NOUVEAU : Références pour la sauvegarde et restauration du scroll ---
  const savedScrollTopRef = useRef<number>(0);
  const shouldRestoreScrollRef = useRef<boolean>(false);

  // Helper pour trouver l'élément HTML qui possède réellement le scroll vertical
  const getScrollableElement = useCallback((): HTMLElement | null => {
    const root = containerRef.current;
    if (!root) return null;

    if (root.scrollHeight > root.clientHeight) {
      return root;
    }

    // Recherche du premier enfant scrollable dans FlexibleFrame
    const children = root.querySelectorAll<HTMLElement>('*');
    for (let i = 0; i < children.length; i++) {
      const el = children[i];
      const style = window.getComputedStyle(el);
      if (
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight
      ) {
        return el;
      }
    }

    return root;
  }, []);

  // Écoute continue du scroll pour toujours mémoriser la dernière position connue
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement;
      // On ignore les événements pendant le chargement des skeletons (où la hauteur change)
      if (target && typeof target.scrollTop === 'number' && !shouldRestoreScrollRef.current) {
        savedScrollTopRef.current = target.scrollTop;
      }
    };

    // Utilisation de la phase de capture (true) car l'événement 'scroll' ne bubble pas
    root.addEventListener('scroll', handleScroll, true);
    return () => {
      root.removeEventListener('scroll', handleScroll, true);
    };
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;

    if (customContainerWidth) {
      setContainerWidth(customContainerWidth);
      return;
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width } = entry.contentRect;
        setContainerWidth(width);
      }
    });

    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
    };
  }, [customContainerWidth]);

  const [sortConfig, setSortConfig] = useState<{
    key: string | null;
    direction: 'asc' | 'desc';
  }>(defaultSort || {
    key: null,
    direction: 'asc'
  });

  const [itemHoveredId, setItemHoveredId] = useState<string | number | null>(null);
  const [columnHoveredKey, setColumnHoveredKey] = useState<string | null>(null);
  const [categoriesStructure, setCategoriesStructure] = useState<CategoryStructure[]>(categoriesStructureSource);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isPaginationLoading, setIsPaginationLoading] = useState(false);
  const [remotePageItems, setRemotePageItems] = useState<T[] | null>(null);
  const [remoteTotalPages, setRemoteTotalPages] = useState(1);
  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(new Set());

  const toggleColumnVisibility = (columnKey: string) => {
    setHiddenColumns(prev => {
      const newSet = new Set(prev);
      if (newSet.has(columnKey)) {
        newSet.delete(columnKey);
      } else {
        newSet.add(columnKey);
      }
      return newSet;
    });
  };

  useEffect(() => {
    setCategoriesStructure( 
      categoriesStructureSource.map(category => {
        const updatedAttributes: AttributeConfig[] = [];
        
        category.attributes.forEach(attr => {
          const isHidden = hiddenColumns.has(attr.key);
          
          if (isHidden) {
            updatedAttributes.push({
              key: `hidden-${attr.key}`,
              label: attr.label,
              type: 'hidden-column',
              hiddenColumnKey: attr.key,
            });
          } else {
            updatedAttributes.push(attr);
          }
        });
        
        return {
          ...category,
          attributes: updatedAttributes
        };
      })
    )
  }, [hiddenColumns, categoriesStructureSource]);

  const normalizeItemsWithId = useCallback((data: T[]): T[] => {
    return data.map((item, index) => {
      if (item && item.id !== undefined && item.id !== null) {
        return item;
      }

      const source = item as any;
      return {
        ...item,
        id: source?.IdPlanningRessource ?? source?.Id ?? `generated-${index}`,
      } as T;
    });
  }, []);

  const extractPaginatedPayload = useCallback((response?: PaginatedSearchResponse<T>) => {
    const responseData = response?.data;
    let pageData: T[] = [];

    if (Array.isArray(responseData)) {
      pageData = responseData;
    } else if (responseData && typeof responseData === 'object') {
      const responseObject = responseData as Record<string, unknown>;
      const nested = responseObject.data
        ?? responseObject.rows
        ?? responseObject.items
        ?? responseObject.Chantiers
        ?? responseObject.Chantiers
        ?? responseObject.ressources
        ?? responseObject.Ressources
        ?? responseObject.results
        ?? responseObject.Results;
      if (Array.isArray(nested)) {
        pageData = nested;
      } else if (nested && typeof nested === 'object') {
        const nestedObject = nested as Record<string, unknown>;
        const nestedData = nestedObject.data
          ?? nestedObject.rows
          ?? nestedObject.items
          ?? nestedObject.Chantiers
          ?? nestedObject.Chantiers
          ?? nestedObject.ressources
          ?? nestedObject.Ressources
          ?? nestedObject.results
          ?? nestedObject.Results;
        pageData = Array.isArray(nestedData) ? nestedData : [];
      }
    }

    const totalFromDataObject =
      !Array.isArray(responseData) && responseData && typeof responseData === 'object'
        ? Number(
            (responseData as Record<string, unknown>).TotalLignes
              ?? (responseData as Record<string, unknown>).totalLignes
              ?? (responseData as Record<string, unknown>).total
              ?? (responseData as Record<string, unknown>).count
              ?? (responseData as Record<string, unknown>).Total
          )
        : NaN;
    const totalFromRoot = Number(response?.TotalLignes);
    const totalLines = Number.isFinite(totalFromDataObject)
      ? totalFromDataObject
      : Number.isFinite(totalFromRoot)
        ? totalFromRoot
        : pageData.length;

    return {
      pageData,
      totalLines,
    };
  }, []);

  const fetchPage = useCallback(async (targetPage: number, requestedPageSize = pageSize) => {
    if (!enablePagination || !paginatedSearchFunction) {
      return;
    }

    setIsPaginationLoading(true);
    try {
      const callSearch = () => paginatedSearchFunction(requestedPageSize, targetPage, 15000);
      const response = await callSearch();

      if (response?.success === false) {
        setRemotePageItems([]);
        setRemoteTotalPages(1);
        return;
      }
            
      const { pageData, totalLines } = extractPaginatedPayload(response);
      const totalPages = Math.max(1, Math.ceil(totalLines / requestedPageSize));

      setRemotePageItems(normalizeItemsWithId(pageData));
      setRemoteTotalPages(totalPages);
      setCurrentPage(targetPage);
    } catch {
      setRemotePageItems([]);
      setRemoteTotalPages(1);
    } finally {
      setIsPaginationLoading(false);
    }
  }, [enablePagination, paginatedSearchFunction, extractPaginatedPayload, normalizeItemsWithId, pageSize]);

  useEffect(() => {
    if (!enablePagination) {
      setCurrentPage(1);
      setRemotePageItems(null);
      setRemoteTotalPages(1);
      setIsPaginationLoading(false);
      return;
    }

    if (!paginatedSearchFunction) {
      setCurrentPage(1);
      setRemotePageItems(null);
      setRemoteTotalPages(1);
      return;
    }

    const isMercureEvent = prevRealtimeRef.current !== realtimeUpdate;
    const isLocalAction = prevRefreshKeyRef.current !== refreshKey && !isMercureEvent;
    const isViewChanged = prevSearchFuncRef.current !== paginatedSearchFunction;

    prevRefreshKeyRef.current = refreshKey;
    prevRealtimeRef.current = realtimeUpdate;
    prevSearchFuncRef.current = paginatedSearchFunction;
    
    if (remotePageItems === null || isViewChanged) {
      // Nouvelle vue : on remet le scroll à 0
      savedScrollTopRef.current = 0;
      shouldRestoreScrollRef.current = false;

      setIsPaginationLoading(true);
      const timeoutId = setTimeout(() => {
        setRemotePageItems(normalizeItemsWithId(([]) as unknown as T[]));
        fetchPage(1);
      }, 500);

      return () => clearTimeout(timeoutId);
    }

    if (isMercureEvent) {
      return;
    }

    // --- CAS 3 : ACTION LOCALE (Donnée modifiée + rafraîchissement) ---
    if (isLocalAction) {
      // On capture la position exacte avant que les skeletons ne s'affichent
      const scrollEl = getScrollableElement();
      if (scrollEl) {
        savedScrollTopRef.current = scrollEl.scrollTop;
      }
      shouldRestoreScrollRef.current = true;
      fetchPage(currentPage);
    }

  }, [enablePagination, paginatedSearchFunction, fetchPage, normalizeItemsWithId, refreshKey, getScrollableElement]);

  // --- ECOUTEUR TEMPS RÉEL (MERCURE) ---
  useEffect(() => {
    if (!realtimeUpdate || !remotePageItems) return;

    const { action, data } = realtimeUpdate;
    setRemotePageItems(prevItems => {
      if (!prevItems) return prevItems;

      switch (action) {
        case 'RESSOURCE_DELETED':
          return prevItems.filter(item => {
            const itemId = item.IdPlanningRessource ?? item.IdPersonnel ?? item.id;
            return itemId !== data.id;
          });
        
        case 'APPOINTMENT_AND_RESSOURCE_UPDATED':
          return prevItems.map(item => {
            if (Number(item.IdPlanningRessource || item.id) === Number(data.ressources.IdPlanningRessource)) {
              return {
                ...item,
                CouleurFondPlanningRessource: data.ressources.CouleurFondPlanningRessource,
                CouleurBordurePlanningRessource: data.ressources.CouleurBordurePlanningRessource,
                CouleurTextePlanningRessource: data.ressources.CouleurTextePlanningRessource,
                Image: data.ressources.IdPlanningImage,
              }
            }
            return item;
          });

        case 'RESSOURCE_UPDATED':
          return prevItems.map(item => {
            if (Number(item.IdPlanningRessource || item.id) === Number(data.IdPlanningRessource)) {
              return {
                  ...item,
                  CouleurFondPlanningRessource: data.CouleurFondPlanningRessource,
                  CouleurBordurePlanningRessource: data.CouleurBordurePlanningRessource,
                  CouleurTextePlanningRessource: data.CouleurTextePlanningRessource,
                  Image: data.IdPlanningImage,
                  ...(data.LibellePlanningRubriquePersonnalise && { LibellePlanningRessource: data.LibellePlanningRubriquePersonnalise }),
                  ...(data.CodePlanningRubriquePersonalise && { CodePlanningRessource: data.CodePlanningRubriquePersonalise }),
                  ...(data.ActivePlanningRubriquePersonalise !== undefined && { Actif: data.ActivePlanningRubriquePersonalise })
              };
            }
            return item;
          });

        case 'EMPLOYEE_LOCKED': {
          const targetEmployeeId = Number(data?.employeeId ?? data?.IdPersonnel ?? data?.id);

          return prevItems.map(item => {
            const itemId = Number(item.IdPersonnel ?? item.id);
            if (itemId !== targetEmployeeId) return item;

            return {
              ...item,
              isLocked: data.isLocked ?? {
                status: action === 'EMPLOYEE_LOCKED',
                timestamp: Date.now(),
                updatedById: null,
                updatedByNom: null,
              },
            };
          });
        }

        case 'EMPLOYEE_UNLOCKED': {
          const targetEmployeeId = Number(data?.employeeId ?? data?.IdPersonnel ?? data?.id);

          return prevItems.map(item => {
            const itemId = Number(item.IdPersonnel ?? item.id);
            if (itemId !== targetEmployeeId) return item;

            return {
              ...item,
              isLocked: data.isLocked ?? {
                status: action === 'EMPLOYEE_UNLOCKED',
                timestamp: Date.now(),
                updatedById: null,
                updatedByNom: null,
              },
            };
          });
        }

        case 'EMPLOYEE_TEAM_UPDATED':
          return prevItems.map(item => {
            const itemId = item.IdPersonnel ?? item.id;
            const updatedId = data.employeeId ?? data.IdPersonnel ?? data.id;
            
            return itemId === updatedId ? { ...item, Equipe: data.idEquipe } : item;
          });

        default:
          return prevItems;
      }
    });
  }, [realtimeUpdate]);

  // --- NOUVEAU : Gestion du scroll pour le mode non-paginé (via props `items` et `refreshKey`) ---
  const prevItemsRef = useRef(items);
  useEffect(() => {
    if (!enablePagination && prevItemsRef.current !== items) {
      prevItemsRef.current = items;
      if (savedScrollTopRef.current > 0) {
        shouldRestoreScrollRef.current = true;
      }
    }
  }, [items, enablePagination]);

  // --- NOUVEAU : Restauration effective du scroll dès que les lignes sont rendues ---
  const showRowSkeletons = (isPaginationLoading && enablePagination) || isRowsLoading;

  useEffect(() => {
    if (!showRowSkeletons && shouldRestoreScrollRef.current) {
      // On attend le prochain frame d'affichage pour que le DOM des nouvelles lignes soit peint
      const rafId = requestAnimationFrame(() => {
        const scrollEl = getScrollableElement();
        if (scrollEl) {
          scrollEl.scrollTop = savedScrollTopRef.current;
        }
        shouldRestoreScrollRef.current = false;
      });

      return () => cancelAnimationFrame(rafId);
    }
  }, [showRowSkeletons, remotePageItems, items, getScrollableElement]);

  // ... (Le reste du composant est strictement identique)
  const groups = useMemo(() => 
    categoriesStructure.map(category => ({
      label: category.label,
      span: category.attributes.length,
      key: category.key
    }))
  , [categoriesStructure]);

  const attributeLabels = useMemo(() => 
    categoriesStructure.flatMap(category => 
      category.attributes.map(attr => attr.label)
    )
  , [categoriesStructure]);

  const attributeKeys = useMemo(() => 
    categoriesStructure.flatMap(category => 
      category.attributes.map(attr => attr.key)
    )
  , [categoriesStructure]);

  const getAttributeValue = useCallback((item: T, attribute: AttributeConfig): any => {
    const { key, subKey } = attribute;
    if (subKey) {
      const parentObject = item[subKey];
      if (parentObject && typeof parentObject === 'object') {
        return parentObject[key];
      }
      return undefined;
    }
    return item[key];
  }, []);

  const sourceItems = useMemo(() => {
    if (enablePagination && paginatedSearchFunction) {
      return remotePageItems ?? [];
    }
    return items ?? [];
  }, [enablePagination, paginatedSearchFunction, remotePageItems, items]);

  const sortedItems = useMemo(() => {
    if (!sortConfig.key) return sourceItems;
    
    const sorted = [...sourceItems].sort((a, b) => {
      if (!a || !b) return 0;
      
      const attributeConfig = categoriesStructure
        .flatMap(cat => cat.attributes)
        .find(attr => attr.key === sortConfig.key);
      
      if (!attributeConfig) return 0;
      
      const aValue = getAttributeValue(a, attributeConfig);
      const bValue = getAttributeValue(b, attributeConfig);
      
      if (aValue == null && bValue == null) return 0;
      if (aValue == null) return 1;
      if (bValue == null) return -1;
      
      const aStr = String(aValue).toLowerCase();
      const bStr = String(bValue).toLowerCase();
      
      const aNum = parseFloat(aStr);
      const bNum = parseFloat(bStr);
      
      if (!isNaN(aNum) && !isNaN(bNum)) {
        return sortConfig.direction === 'asc' ? aNum - bNum : bNum - aNum;
      }
      
      if (aStr < bStr) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aStr > bStr) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
    
    return sorted;
  }, [sourceItems, sortConfig, getAttributeValue, categoriesStructure]);

  const localTotalPages = useMemo(() => {
    if (!enablePagination || paginatedSearchFunction) {
      return 1;
    }
    return Math.max(1, Math.ceil(sortedItems.length / pageSize));
  }, [enablePagination, paginatedSearchFunction, sortedItems, pageSize]);

  const displayedItems = useMemo(() => {
    if (!enablePagination) {
      return sortedItems;
    }
    if (paginatedSearchFunction) {
      return sortedItems;
    }
    const safePage = Math.min(currentPage, localTotalPages);
    const start = (safePage - 1) * pageSize;
    return sortedItems.slice(start, start + pageSize);
  }, [enablePagination, paginatedSearchFunction, sortedItems, currentPage, localTotalPages, pageSize]);

  useEffect(() => {
    if (!enablePagination || paginatedSearchFunction) {
      return;
    }
    if (currentPage > localTotalPages) {
      setCurrentPage(localTotalPages);
    }
  }, [enablePagination, paginatedSearchFunction, currentPage, localTotalPages]);

  const getItemIndex = useCallback((itemId: string | number): number => {
    return displayedItems.findIndex(item => item && item.id === itemId);
  }, [displayedItems]);

  const isItemBeforeHovered = useCallback((currentItemId: string | number, hoveredItemId: string | number | null): boolean => {
    if (!hoveredItemId || currentItemId === hoveredItemId) return false;
    const currentIndex = getItemIndex(currentItemId);
    const hoveredIndex = getItemIndex(hoveredItemId);
    if (currentIndex === -1 || hoveredIndex === -1) return false;
    return currentIndex < hoveredIndex;
  }, [getItemIndex]);

  const getCellPositionClasses = useCallback((itemId: string | number, columnKey: string, columnIndex: number): string => {
    if (!itemHoveredId || !columnHoveredKey) {
      return 'bg-transparent';
    }
    const hoveredColumnIndex = attributeKeys.findIndex(key => key === columnHoveredKey);
    if (hoveredColumnIndex === -1) return 'bg-transparent';

    const isCurrentRowBeforeHovered = isItemBeforeHovered(itemId, itemHoveredId);
    const isCurrentColumnBeforeHovered = columnIndex < hoveredColumnIndex;
    const isSameRow = itemId === itemHoveredId;
    const isSameColumn = columnKey === columnHoveredKey;

    if (isSameRow && isCurrentColumnBeforeHovered) {
      return 'bg-cell-hover';
    } else if (isSameColumn && isCurrentRowBeforeHovered) {
      return 'bg-cell-hover';
    }
    return 'bg-transparent';
  }, [itemHoveredId, columnHoveredKey, isItemBeforeHovered, attributeKeys]);

  const handleSort = (attributeKey: string) => {
    setSortConfig(prevConfig => {
      if (prevConfig.key === attributeKey) {
        return {
          key: attributeKey,
          direction: prevConfig.direction === 'asc' ? 'desc' : 'asc'
        };
      } else {
        return {
          key: attributeKey,
          direction: 'asc'
        };
      }
    });
  };

  const measureTextWidth = useCallback((text: string, fontSize: number = 14): number => {
    if (typeof window === 'undefined') return 100;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return 100;
    context.font = `${fontSize}px Poppins, sans-serif`;
    const metrics = context.measureText(text);
    return Math.ceil(metrics.width) + cellPadding;
  }, [cellPadding]);

  const calculateColumnWidths = useMemo(() => {
    const MIN_WIDTH = 50;
    const MAX_WIDTH = 450;
    const HIDDEN_COLUMN_WIDTH = 20;
    const PADDING = 10;

    const columnWidths = attributeKeys.map((key) => {
      const attributeConfig = categoriesStructure
        .flatMap((cat) => cat.attributes)
        .find((attr) => attr.key === key);

      if (attributeConfig?.type === 'hidden-column') {
        return { width: HIDDEN_COLUMN_WIDTH, isFixed: true };
      }

      const customConfig = attributeConfig?.width;

      if (typeof customConfig === 'number') {
        return { width: customConfig, isFixed: true };
      }
      if (customConfig && typeof customConfig === 'object' && typeof customConfig.fixed === 'number') {
        return { width: customConfig.fixed, isFixed: true };
      }

      if (!displayedItems.length) {
        return { width: 150, isFixed: false };
      }

      let maxContentWidth = MIN_WIDTH;
      displayedItems.forEach((item) => {
        if (!item) return;
        const value = getAttributeValue(item, attributeConfig || { key, label: '' });
        if (value != null && value !== undefined) {
          const textValue = String(value);
          const contentWidth = measureTextWidth(textValue, FontSize);
          maxContentWidth = Math.max(maxContentWidth, contentWidth);
        }
      });

      let min = MIN_WIDTH;
      let max = MAX_WIDTH;
      if (customConfig && typeof customConfig === 'object') {
        if (customConfig.min) min = customConfig.min;
        if (customConfig.max) max = customConfig.max;
      }

      const idealWidth = Math.min(Math.max(maxContentWidth + PADDING, min), max);
      return { width: idealWidth, isFixed: false };
    });

    const fixedColumns = columnWidths.filter(col => col.isFixed);
    const flexibleColumns = columnWidths.filter(col => !col.isFixed);

    const totalFixedWidth = fixedColumns.reduce((sum, col) => sum + col.width, 0);
    const totalFlexibleWidth = flexibleColumns.reduce((sum, col) => sum + col.width, 0);
    const availableForFlexible = Math.max(0, containerWidth - totalFixedWidth);

    let adjustedWidths: number[];

    if (flexibleColumns.length === 0) {
      adjustedWidths = columnWidths.map(col => col.width);
    } else if (totalFlexibleWidth > availableForFlexible) {
      const missingSpace = totalFlexibleWidth - availableForFlexible;
      const reductionPerColumn = missingSpace / flexibleColumns.length;
      adjustedWidths = columnWidths.map(col => {
        if (col.isFixed) return col.width;
        return Math.max(MIN_WIDTH, Math.floor(col.width - reductionPerColumn));
      });
    } else if (totalFlexibleWidth < availableForFlexible) {
      const extraSpace = availableForFlexible - totalFlexibleWidth;
      const extraPerColumn = extraSpace / flexibleColumns.length;
      adjustedWidths = columnWidths.map(col => {
        if (col.isFixed) return col.width;
        return Math.min(MAX_WIDTH, Math.floor(col.width + extraPerColumn));
      });
    } else {
      adjustedWidths = columnWidths.map(col => col.width);
    }

    tableWidth.current = adjustedWidths.reduce((sum, width) => sum + width, 0);
    return adjustedWidths;
  }, [
    attributeKeys,
    categoriesStructure,
    containerWidth,
    displayedItems,
    getAttributeValue,
    measureTextWidth,
    FontSize,
  ]);

  const gridTemplateColumns = useMemo(() => {
    return calculateColumnWidths.map(width => `${width}px`).join(' ');
  }, [calculateColumnWidths]);

  const renderAttributeValue = (value: any, attributeKey: string, item: T) => {
    if (customRenderers[attributeKey]) {
      return customRenderers[attributeKey](value, item, attributeKey);
    }
    const attributeConfig = categoriesStructure
      .flatMap(cat => cat.attributes)
      .find(attr => attr.key === attributeKey);

    if (attributeConfig?.renderer) {
      return attributeConfig.renderer(value, item, attributeKey);
    }
    if (!value && value !== 0) return <span className="text-gray-400">-</span>;
    
    const align = attributeConfig?.align || 'left';
    const alignClass = align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-start';
    
    return (
      <div className={`flex items-center ${alignClass} w-full h-full`}>
        <span className="poppins">{String(value)}</span>
      </div>
    );
  };

  const getValuesByCategory = useCallback((item: T) => {
    if (!item) {
      console.error('Élément invalide dans getValuesByCategory:', item);
      return [];
    }
    
    return categoriesStructure.map(category => ({
      categoryKey: category.key,
      categoryLabel: category.label,
      values: category.attributes.map(attr => {
        const value = getAttributeValue(item, attr);
        return {
          attributeKey: attr.key,
          attributeLabel: attr.label,
          value: value
        };
      })
    }));
  }, [categoriesStructure, getAttributeValue]);
  
  const effectiveTotalPages = paginatedSearchFunction ? remoteTotalPages : localTotalPages;
  const safeCurrentPage = Math.max(1, Math.min(currentPage, effectiveTotalPages));
  const visiblePageSquares = useMemo(() => {
    const maxVisiblePages = 10;
    if (effectiveTotalPages <= maxVisiblePages) {
      return Array.from({ length: effectiveTotalPages }, (_, index) => index + 1);
    }

    const windowStart = Math.max(
      1,
      Math.min(
        safeCurrentPage - Math.floor(maxVisiblePages / 2),
        effectiveTotalPages - maxVisiblePages + 1
      )
    );

    return Array.from({ length: maxVisiblePages }, (_, index) => windowStart + index);
  }, [effectiveTotalPages, safeCurrentPage]);

  const handlePageSquareClick = (targetPage: number) => {
    if (isPaginationLoading || targetPage === currentPage) {
      return;
    }

    // Lors d'un changement de page manuel, on remet le scroll en haut
    savedScrollTopRef.current = 0;
    shouldRestoreScrollRef.current = true;

    if (paginatedSearchFunction) {
      fetchPage(targetPage);
      return;
    }

    setCurrentPage(targetPage);
  };

  const handlePageSizeChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const nextPageSize = Number(event.target.value);
    if (!PAGE_SIZE_OPTIONS.includes(nextPageSize) || nextPageSize === pageSize) {
      return;
    }

    savedScrollTopRef.current = 0;
    shouldRestoreScrollRef.current = true;
    setPageSize(nextPageSize);
    setCurrentPage(1);

    if (paginatedSearchFunction) {
      fetchPage(1, nextPageSize);
    }
  };

  const skeletonRowCount = Math.min(10, Math.max(4, displayedItems.length || 10));

  return (
    <div 
      className="relative h-full flex flex-col"
      style={style}
    >
      <style>{`
        @keyframes dtfSkeletonSlide {
          0% { transform: translateX(-120%); }
          100% { transform: translateX(320%); }
        }
      `}</style>
      <FlexibleFrame
        mainRef={containerRef}
        className={`data-table-frame flex-1 min-h-0 px-7 ${className}`}
        contentClassName='overflow-x-hidden'
        gridConfig={{
          mode: 'custom',
          template: gridTemplateColumns
        }}
        style={{
          boxSizing: 'border-box'
        }}
        headers={[
          ...(groups && showGroupHeaders ? [{
            items: groups.map(g => ({
              span: g.span,
              key: g.key,
              render: () => (
                <div className="sticky left-0 z-30 pl-4">
                  <div className="flex sticky flex-col items-center">
                    <span className="poppins text-center font-semibold">{g.label}</span>
                  </div>
                </div>
              ),
              className: 'col-span-full text-primary flex items-center justify-start py-2 text-[14px] poppins border-r border-ultra-light bg-header-table border-b max-h-[49px]'
            })),
            show: true,
            minHeight: '40px',
            containerClassName: 'bg-secondary border-ultra-light',
          }] : []),
          ...(withHeader ? [{
            items: customHeader ? 
              attributeLabels.map((label, index) => ({
                span: 1,
                key: `header-${index}`,
                render: () => customHeader,
              })) :
              attributeLabels.map((label, index) => {
                const attributeKey = attributeKeys[index];
                const attributeConfig = categoriesStructure
                  .flatMap(cat => cat.attributes)
                  .find(attr => attr.key === attributeKey);

                return {
                  span: 1,
                  key: `header-${index}`,
                  render: () => {
                    if (attributeConfig?.type === 'hidden-column' && attributeConfig.hiddenColumnKey) {
                      const prevAttributeConfig = index > 0 
                        ? categoriesStructure.flatMap(cat => cat.attributes).find(attr => attr.key === attributeKeys[index - 1])
                        : null;
                      const isPrevHidden = prevAttributeConfig?.type === 'hidden-column';
                      
                      const nextAttributeConfig = index < attributeKeys.length - 1
                        ? categoriesStructure.flatMap(cat => cat.attributes).find(attr => attr.key === attributeKeys[index + 1])
                        : null;
                      const isNextHidden = nextAttributeConfig?.type === 'hidden-column';

                      return (
                        <div
                          className="flex items-center justify-center border-b border-default bg-gradient-to-r from-gray-50 to-gray-100 hover:from-primary-ultra-light hover:to-primary-light transition-all cursor-pointer group"
                          style={{
                            width: `${calculateColumnWidths[index]}px`,
                            height: '56px',
                            minWidth: `${calculateColumnWidths[index]}px`,
                            maxWidth: `${calculateColumnWidths[index]}px`,
                            borderRight: isNextHidden ? '1px dashed #e5e7eb' : '1px solid #e5e7eb',
                            borderLeft: isPrevHidden ? 'none' : '1px solid #e5e7eb',
                          }}
                          onClick={() => toggleColumnVisibility(attributeConfig.hiddenColumnKey!)}
                          title={`Afficher la colonne "${label}"`}
                        >
                          <svg 
                            className="w-3.5 h-3.5 text-gray-400 group-hover:text-primary-600 transition-colors" 
                            fill="none" 
                            stroke="currentColor" 
                            viewBox="0 0 24 24"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                        </div>
                      );
                    }

                    const isActive = sortConfig.key === attributeKey;
                    const direction = isActive ? sortConfig.direction : null;
                    
                    return (
                      <div
                        className="flex flex-col justify-center border-b border-r border-default text-center text-sm text-primary p-2 bg-header-table transition-colors relative group"
                        style={{
                          width: `${calculateColumnWidths[index]}px`,
                          height: '56px',
                          minWidth: `${calculateColumnWidths[index]}px`,
                          maxWidth: `${calculateColumnWidths[index]}px`
                        }}
                      >
                        {showColumnVisibilityToggle && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleColumnVisibility(attributeKey);
                            }}
                            className="absolute top-1 right-1 p-1 rounded transition-colors opacity-0 group-hover:opacity-100 z-10 cursor-pointer"
                            title="Cacher la colonne"
                          >
                            <svg 
                              className="w-3 h-3 text-gray-600" 
                              fill="none" 
                              stroke="currentColor" 
                              viewBox="0 0 24 24"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                            </svg>
                          </button>
                        )}

                        <div 
                          className={`flex flex-col justify-center items-center h-full px-2 ${attributeConfig?.sortable === false ? 'cursor-default' : 'cursor-pointer'}`}
                          onClick={() => attributeConfig?.sortable !== false && handleSort(attributeKey)}
                          title={`Cliquer pour trier par ${label}`}
                        >
                          <div className="flex items-center justify-center gap-1">
                            <span className="leading-3 break-words text-center">
                              {label}
                            </span>
                            {attributeConfig?.sortable !== false && (
                              <div className="flex flex-col items-center ml-1">
                                <svg 
                                  className={`w-2 h-2 transition-colors ${
                                    isActive && direction === 'asc' 
                                      ? 'text-primary-500' 
                                      : 'text-gray-300'
                                  }`}
                                  fill="currentColor" 
                                  viewBox="0 0 8 8"
                                >
                                  <path d="M4 0L0 4h8z" />
                                </svg>
                                <svg 
                                  className={`w-2 h-2 -mt-0.5 transition-colors ${
                                    isActive && direction === 'desc' 
                                      ? 'text-primary-500' 
                                      : 'text-gray-300'
                                  }`}
                                  fill="currentColor" 
                                  viewBox="0 0 8 8"
                                >
                                  <path d="M4 8L8 4H0z" />
                                </svg>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }
                };
              }),
            show: true,
            minHeight: '56px',
            containerClassName: 'bg-secondary border-ultra-light',
          }] : [])
        ]}
      >
         {displayedItems.length === 0 && !showRowSkeletons ? (
          <div className="w-full h-full flex items-center justify-center text-gray-500">
              {'Aucun élément à afficher.'}
          </div>
        ) : showRowSkeletons ? (
          <div className="relative flex flex-col w-full min-w-max overflow-hidden">
            <div className="pointer-events-none absolute left-0 top-0 z-10 h-full w-12 bg-gradient-to-r from-white/90 to-transparent" />
            <div className="pointer-events-none absolute right-0 top-0 z-10 h-full w-12 bg-gradient-to-l from-white/90 to-transparent" />
            {Array.from({ length: skeletonRowCount }).map((_, rowIndex) => (
              <div
                key={`skeleton-row-${rowIndex}`}
                className="relative overflow-hidden border-b border-default bg-gray-200"
                style={{
                  width: `${containerWidth}px`,
                  minHeight: `${heightCell}px`,
                  height: '100%',
                }}
              >
                <div
                  className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/85 to-transparent"
                  style={{ animation: 'dtfSkeletonSlide 1.05s linear infinite' }}
                />
              </div>
            ))}
          </div>
        ) : 
        (
          <div className="flex flex-col w-full min-w-max"> 
            {displayedItems
              .filter(item => !!item)
              .map((item) => {
                const itemByCategories = getValuesByCategory(item);
                const allValues = itemByCategories.flatMap(cat => cat.values);
                
                return (
                  <div 
                    key={`row-${item.id}`} 
                    className={`grid transition-colors border-b border-default ${onRowClick ? 'cursor-pointer' : ''}`}
                    style={{
                      ...style,
                      width: `${tableWidth.current}px`,
                      gridTemplateColumns: gridTemplateColumns 
                    }}
                    onClick={() => onRowClick?.(item)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onRightClick?.(item, e);
                    }}
                  >
                    {allValues.map(({ attributeKey, attributeLabel, value }, valueIndex) => {
                      const columnIndex = attributeKeys.indexOf(attributeKey);
                      const isExactHoveredCell = itemHoveredId === item.id && columnHoveredKey === attributeKey;
                      
                      const attributeConfig = categoriesStructure
                        .flatMap(cat => cat.attributes)
                        .find(attr => attr.key === attributeKey);
                      
                      if (attributeConfig?.type === 'hidden-column') {
                        const nextAttributeConfig = valueIndex < attributeKeys.length - 1
                            ? categoriesStructure.flatMap(cat => cat.attributes).find(attr => attr.key === attributeKeys[valueIndex + 1])
                            : null;
                        const isNextHidden = nextAttributeConfig?.type === 'hidden-column';

                        return (
                          <div
                            key={`${item.id}-${attributeKey}`}
                            className="bg-gradient-to-r from-gray-50 to-gray-100"
                            style={{
                              minHeight: `${heightCell}px`,
                              height: '100%',
                              borderRight: isNextHidden ? '1px dashed #e5e7eb' : '1px solid #e5e7eb',
                            }}
                          />
                        );
                      }

                      const cellClasses = isExactHoveredCell 
                        ? 'bg-cell-hover' 
                        : getCellPositionClasses(item.id, attributeKey, columnIndex);
                                              
                      return (
                        <div
                          key={`${item.id}-${attributeKey}`}
                          className={`border-r border-default text-sm transition-colors text-primary flex items-center ${cellClasses}`}
                          title={`${attributeLabel}: ${value || '-'}`}
                          style={{
                            minHeight: `${heightCell}px`,
                            height: '100%',
                            padding: `${cellPadding}px`,
                            whiteSpace: 'normal',
                            overflowWrap: 'break-word',
                            wordBreak: 'break-word'
                          }}
                          onMouseEnter={() => {
                            setItemHoveredId(item.id);
                            setColumnHoveredKey(attributeKey);
                          }}
                          onMouseLeave={() => {
                            setItemHoveredId(null);
                            setColumnHoveredKey(null);
                          }}
                          onDoubleClick={() => onCellDoubleClick?.(item, attributeKey, value)}
                        >
                          <div className="w-full">
                            {renderAttributeValue(value, attributeKey, item)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })
            }
          </div>
        )}
       
      </FlexibleFrame>
      {enablePagination && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-7 py-3">
          <label className="flex items-center gap-2 text-sm text-primary">
            <span>Nombre de lignes par page</span>
            <select
              value={pageSize}
              onChange={handlePageSizeChange}
              disabled={isPaginationLoading}
              className="rounded-sm border border-default bg-white px-2 py-1 text-sm"
              aria-label="Nombre d'enregistrements par page"
            >
              {PAGE_SIZE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          {effectiveTotalPages > 1 && (
            <div className="flex items-center justify-center gap-1">
              <button
                type="button"
                className="rounded-sm border border-default bg-white px-2 py-1 text-xs text-primary hover:bg-primary-500-ultra-light disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isPaginationLoading || safeCurrentPage === 1}
                onClick={() => handlePageSquareClick(safeCurrentPage - 1)}
                aria-label="Page précédente"
              >
                &lt;
              </button>
              {visiblePageSquares[0] > 1 && (
                <>
                  <button
                    type="button"
                    className="rounded-sm border border-default bg-white px-2 py-1 text-xs text-primary hover:bg-primary-500-ultra-light disabled:opacity-60"
                    disabled={isPaginationLoading}
                    onClick={() => handlePageSquareClick(1)}
                    aria-label="Première page"
                  >
                    1
                  </button>
                  <span className="px-1 text-sm text-primary" aria-hidden="true">…</span>
                </>
              )}
              {visiblePageSquares.map((pageNum) => {
                const isCurrent = pageNum === safeCurrentPage;

                return (
                  <button
                    key={`pagination-square-${pageNum}`}
                    type="button"
                    className={`h-7 min-w-7 rounded-sm border px-1 text-xs font-medium transition-colors ${
                      isCurrent
                        ? 'bg-primary-500 text-white border-primary'
                        : 'bg-white text-primary border-default hover:bg-primary-500-ultra-light'
                    } ${isPaginationLoading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                    disabled={isPaginationLoading}
                    onClick={() => handlePageSquareClick(pageNum)}
                    title={`Aller a la page ${pageNum}`}
                  >
                    {pageNum}
                  </button>
                );
              })}
              {visiblePageSquares[visiblePageSquares.length - 1] < effectiveTotalPages && (
                <>
                  <span className="px-1 text-sm text-primary" aria-hidden="true">…</span>
                  <button
                    type="button"
                    className="rounded-sm border border-default bg-white px-2 py-1 text-xs text-primary hover:bg-primary-500-ultra-light disabled:opacity-60"
                    disabled={isPaginationLoading}
                    onClick={() => handlePageSquareClick(effectiveTotalPages)}
                    aria-label="Dernière page"
                  >
                    {effectiveTotalPages}
                  </button>
                </>
              )}
              <button
                type="button"
                className="rounded-sm border border-default bg-white px-2 py-1 text-xs text-primary hover:bg-primary-500-ultra-light disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isPaginationLoading || safeCurrentPage === effectiveTotalPages}
                onClick={() => handlePageSquareClick(safeCurrentPage + 1)}
                aria-label="Page suivante"
              >
                &gt;
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default memo(DataTableFrame);