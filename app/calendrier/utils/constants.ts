/**
 * @fileoverview Constantes globales de l'application Gandara Scheduler
 * 
 * Ce fichier centralise toutes les constantes utilisées dans l'application
 * pour faciliter la maintenance et assurer la cohérence visuelle.
 * 
 * Contenu :
 * - Dimensions de la grille calendrier
 * - Intervalles horaires configurables
 * - Palettes de couleurs
 * - Marges et espacements
 * 
 * @author Gandara Solutions
 * @version 1.0.0
 */

import { HalfDayInterval } from "../types";

export const HOUR_MS = 3600000;
export const DAY_MS = 86400000;

// ===== DIMENSIONS DE LA GRILLE =====

/** Largeur d'une cellule de jour dans la grille (en pixels) */
export const CELL_WIDTH = 45;

/** Hauteur d'une cellule dans la grille (en pixels) */
export const CELL_HEIGHT = 35;

export const ROW_HEIGHT = CELL_HEIGHT + 15;

/** Marge entre les groupes d'employés (en pixels) */
export const MARGIN_BETWEEN_TEAMS = 8;

/** Padding vertical du header de groupe (en pixels) */
export const EMPLOYEE_GROUP_HEADER_PADDING_Y = 8;


/** Hauteur du contenu du header (texte/icone) */
export const EMPLOYEE_GROUP_HEADER_CONTENT_HEIGHT = 24;

/** Taille bordure (en pixels) pour le container de chaque groupe */
export const EMPLOYEE_GROUP_CONTAINER_BORDER_SIZE = 1;


/**Hauteur cellules jour */
export const TIMELINE_HEADERITEMS_CELL_HEIGHT = 50;

/**Hauteur des cellules mois */
export const TIMELINE_HEADERGROUPS_CELL_HEIGHT = 40;


/**Padding container pour la timeline/tableau des chantiers/rubrique sociale/liste employé */
export const CONTAINER_PADDING = 16;

// ===== INTERVALLES HORAIRES =====

/**
 * Configuration des intervalles demi-journée
 * Permet l'affichage matin/après-midi dans les cellules
 */
export const HALF_DAY_INTERVALS: HalfDayInterval[] = [
  { name: "morning", startHour: 0, endHour: 12},
  { name: "afternoon", startHour: 12, endHour: 24 },
];

/**
 * Configuration pour l'affichage journée complète
 * Mode par défaut pour la vue calendrier
 */
export const DAY_INTERVALS: HalfDayInterval[] = [
  { name: "day", startHour: 0, endHour: 24 },
];

// ===== PALETTE DE COULEURS TAILWIND =====




export const WINDOW_DAYS_BEFORE = 60;
export const WINDOW_DAYS_AFTER = 120;

// ===== CALCULS MÉTIER =====

/** Nombre d'heures par jour de travail (facilement modifiable) */
export const HOURS_PER_DAY = 8;


// ===== AUTRES CONSTANTES =====
export const INITIAL_APPOINTMENTS_LOAD_WEEKS_BEFORE = 3;
export const INITIAL_APPOINTMENTS_LOAD_WEEKS_AFTER = 5;

// ===== RECHERCHE DISTANTE =====
export const SEARCH_MIN_QUERY_LENGTH = 1;
export const SEARCH_DEBOUNCE_MS = 400;
export const SEARCH_DEFAULT_LIMIT = 20;
export const SEARCH_API_TIMEOUT_MS = 5000;
export const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
export const SEARCH_CACHE_MAX_ENTRIES = 50;
export const FAVORITE_ITEMS_LIMIT = 10;



const CLIENT_BY_HOST: Record<string, string> = {
  'palissot.planning.gandarasolution.fr': 'palissot',
  'gandara-scheduler.vercel.app': 'gandara_scheduler',
  'localhost': 'gandara_scheduler',
  '127.0.0.1': 'gandara_scheduler',
};

const getClientTopic = (): string => {
  if (typeof window === 'undefined') {
    return 'palissot';
  }

  return CLIENT_BY_HOST[window.location.hostname] ?? 'gandara_scheduler';
};

export const MERCURE_TOPIC = encodeURIComponent(getClientTopic());