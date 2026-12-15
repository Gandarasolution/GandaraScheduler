/**
 * @fileoverview Types et interfaces TypeScript pour l'application Gandara Scheduler
 * Ce fichier contient toutes les définitions de types utilisées dans l'application
 * de gestion d'agenda timeline.
 * 
 * @author Gandara Solutions
 * @version 1.0.0
 */

/**
 * Interface représentant un pôle d'activité
 * Correspond à la table Gandara_PoleActivite
 * @interface PoleActivite
 */
export interface PoleActivite {
  /** Identifiant unique du pôle (IdPoleActivite) */
  Id: number;
  /** Libellé du pôle d'activité (LibellePoleActivite) */
  Nom: string;
}

/**
 * Interface représentant une équipe
 * Correspond à la table Gandara_Equipe
 * @interface Equipe
 */
export interface Equipe {
  /** Identifiant unique de l'équipe (IdEquipe) */
  Id: number;
  /** Libellé de l'équipe (LibelleEquipe) */
  Nom: string;  
  isLocked?: {
    /** Indique si l'équipe est verrouillée (non modifiable) */
    status: boolean;
    /** Date et heure du dernier verrouillage/déverrouillage */
    expiresAt: number;
    updatedById?: number | null;
    updatedByNom?: string | null;
  }
}


/** @deprecated Utiliser PoleActivite à la place */
export type poleActivite = PoleActivite;



/**
 * Interface représentant un intervalle de demi-journée
 * @interface HalfDayInterval
 */
export interface HalfDayInterval {
  /** Nom de l'intervalle (matin, après-midi ou journée complète) */
  name: 'morning' | 'afternoon' | 'day';
  /** Heure de début de l'intervalle */
  startHour: number;
  /** Heure de fin de l'intervalle */
  endHour: number;
}

/**
 * Interface représentant un calendrier
 * @interface Calendar
 */
export interface Calendar {
  /** Identifiant unique du calendrier */
  id: number;
  /** Nom du calendrier */
  name: string;
  /** Couleur associée au calendrier (optionnel) */
  color?: string;
}

/**
 * Définition d'une étiquette
 */

export interface Tag {
  IdPlanningEtiquette: number;
  LibelleLongPlanningEtiquette: string;
  LibelleCourtPlanningEtiquette?: string; // Version courte pour les petits rendez-vous (2 jours ou moins)
}


export interface TagsManagerProps {
  /** Liste des étiquettes disponibles */
  tags: Tag[];
  /** Étiquette sélectionnée (optionnel) */
  selectedTag?: Tag;
  /** Callback pour sélection d'étiquette */
  onSelectTag?: (tag: Tag | undefined) => void;
  /** Callback pour ajout d'étiquette */
  onAddTag: (tag: Tag) => void;
  /** Callback pour suppression d'étiquette */
  onRemoveTag: (tagId: number) => void;
  /** Fonction pour vérifier si une étiquette es utilisée */
  isTagUsed?: (tagId: number) => { used: boolean; count: number };
  /** Mode d'affichage: 'compact' (liste seule) ou 'extended' (avec sélecteur) */
  variant?: 'compact' | 'extended';
  /** Titre de la section (pour mode extended) */
  title?: string;
  /** Placeholder pour la recherche/sélection */
  placeholder?: string;
}

export interface TagsManagerState {
  showCreation: boolean;
  newTag: Tag;
  duplicateError: boolean;
  longVersionError: boolean;
  deleteModal: {
    isOpen: boolean;
    tagId: number | null;
    tagName: string;
    affectedCount: number;
  };
}

export interface DroitsRessource {
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canView: boolean;
}

export interface BaseItemCategory{
  id: number;
  name: string;
}

interface BaseItem {
  IdPlanningRessource: number;
  LibellePlanningRessource: string;
  CouleurFondPlanningRessource: string;
  CouleurBordurePlanningRessource: string;
  CouleurTextePlanningRessource: string;
  CodePlanningRessource: string;
  Image: ImageType | null;
  defaultDescription?: string;
  Etiquettes?: Tag[];
  EstPlanifiablePlanningRessource?: boolean;
  droits: DroitsRessource;
}

export interface ChantierItem extends BaseItem {
  Type: "Chantier";
  Identifiant: number;
  PoleActivite: string;
  Etat: string;
  AdresseChantier: string;
  ChargeAffaire: string;
  ChefChantier: string;
  NumeroChargeAffaire: string;
  NumeroChefChantier: string;
  DateOS: string;
  DateFin: string;
  TM: number;
  HR: number;
  SH: number;
  DPF: number;
  RPF: number;
  AP: number;
  SP: number;
}

// Interface commune pour les attributs partagés entre Absence et Autre
export interface CommonPaieAttributs extends BaseItem {
  Verrou: boolean;
  Actif: boolean;
  Category: BaseItemCategory["name"];
}

export interface AbsenceItem extends CommonPaieAttributs {
  Type: "Paie";
}

export interface AutreItem extends CommonPaieAttributs {
  Type: "Rubrique Perso";
}


export type SocialItem = AbsenceItem | AutreItem;
export type Item = ChantierItem | SocialItem;

export type ImageType = {
  id: number;
  image: string;
};

export interface AppointmentState {
  IdPlanningEtat: number | string;
  IdTypeDocument: number | string;
  EstVerrouillePlanningEtat: number | string | boolean;
  IdImagePlanningEtat: number | string | null;
  EstHachurePlanningEtat: number | string | boolean;
  LibellePlanningEtat: string;
  CouleurFondPlanningEtat: string | null;
  CouleurBordurePlanningEtat: string | null;
  CouleurTextePlanningEtat: string | null;
  image?: ImageType | null;
}

/**
 * Interface représentant un rendez-vous/événement dans le calendrier
 * Simplifié pour ne contenir que les attributs spécifiques à chaque instance
 * @interface Appointment
 */
export interface Appointment {
  /** Identifiant unique du rendez-vous */
  IdPlanningEvenement: number;
  /** Description spécifique du rendez-vous */
  AnnotationPlanningEvenement: string;
  /** Date et heure de début du rendez-vous */
  DebutPlanningEvenement: number;
  /** Date et heure de fin du rendez-vous */
  FinPlanningEvenement: number;
  /** ID de l'employé assigné au rendez-vous */
  IdEmploye: User["IdPersonnel"];
  /** ID de l'événement auquel ce RDV est lié */
  IdPlanningRessource: Item["IdPlanningRessource"];
  /** Étiquette sélectionnée pour ce rendez-vous (optionnel) */
  Etiquette?: Tag;
  EtapeValidation?: string; // Étape de validation du rendez-vous (ex: "En attente", "Validé", etc.)
  /** Indice de priorité pour le chevauchement (nombre plus élevé = au-dessus de la pile) */
  PlanningEvenementPriorite?: number;

  isLocked: boolean; // Indique si le rendez-vous est verrouillé (non modifiable)

  /** Identifiant de l'état associé au rendez-vous */
  IdPlanningEtat?: number | null;
  /** Indique si l'affichage du rendez-vous doit être hachuré */
  EstHachurePlanningEtat?: boolean;
  /** Indique si l'état verrouille le rendez-vous */
  EstVerrouillePlanningEtat?: boolean;
  /** Surcharge de couleur de bordure issue de l'état */
  CouleurBordurePlanningEtat?: string | null;
  /** Surcharge de couleur de fond issue de l'état */
  CouleurFondPlanningEtat?: string | null;
  /** Surcharge de couleur de texte issue de l'état */
  CouleurTextePlanningEtat?: string | null;
  /** Image effective du rendez-vous (état ou ressource par défaut) */
  Image?: {
    id: number | string;
    image: string;
  } | null;
}


export interface AppointmentDisplayConfig {
  primaryFields: string[];
  secondaryFields: string[];
  primaryFieldRows?: string[][];
  secondaryFieldRows?: string[][];
  secondaryImageSplitIndex?: number;
  specialFields?: string[];
  /** Libellés renvoyés avec la configuration, indexés par code de champ. */
  fieldLabels?: Record<string, string>;
}

export type AppointmentDisplayConfigByType = Record<TypeEvenement, AppointmentDisplayConfig>;

export const APPOINTMENT_DISPLAY_TYPES = [
  { value: 'Chantier', label: 'Chantier' },
  { value: 'SocialRubriquePaie', label: 'Rubrique sociale' },
  { value: 'PlanningRubriquePersonnalise', label: 'Rubrique personnalisée' },
] as const;

export type AppointmentDisplayType = (typeof APPOINTMENT_DISPLAY_TYPES)[number]['value'];
export type TypeEvenement = AppointmentDisplayType;
export type TypeSupport = 'MOBILE' | 'PC';

export interface PlanningChamp {
  code: string;
  estCaractereSpecial: boolean;
  libelle: string;
}

export interface PlanningZoneConfig {
  ligneMax: number;
  positionMax: number;
  lignes: PlanningChamp[][];
}

export interface PlanningEventConfigMobile {
  primaryFields: PlanningZoneConfig;
  secondaryFields: PlanningZoneConfig;
}

export interface PlanningEventConfigPC {
  pcFields: PlanningZoneConfig;
}

export interface PlanningAffichageApiResponse {
  typeSupport: TypeSupport;
  availableFields: PlanningChamp[];
  limits: {
    Mobile_primary?: { ligneMax: number; positionMax: number };
    Mobile_secondary?: { ligneMax: number; positionMax: number };
    PC?: { ligneMax: number; positionMax: number };
  };
  configs:
    | PlanningEventConfigMobile
    | PlanningEventConfigPC
    | Partial<Record<TypeEvenement, PlanningEventConfigMobile | PlanningEventConfigPC>>;
}

export interface AppointmentFieldOption {
  Id: number;
  Libelle: string;
  Code: string;
  CaractereSpecial: boolean;
}

export interface AppointmentFieldPlacement {
  CodeChamp: string;
  Ligne: number;
  Position: number;
}

export interface PcAppointmentDisplaySettings {
  fields: AppointmentFieldOption[];
  config: AppointmentFieldPlacement[];
}



/**
 * Types disponibles pour le système de filtres
 * @type FilterType
 */
type FilterType = 'equals' | 'contains' | 'in' | 'range' | 'date_range';

/**
 * Interface représentant un filtre de recherche
 * @interface Filter
 */
export interface Filter {
  /** Champ à filtrer (ex: 'contrat', 'groupId', 'type') */
  field: string;
  /** Type de filtre à appliquer */
  type: FilterType;
  /** Valeur du filtre */
  value: any;
}

/**
 * Catégories de filtres structurées
 * @interface FilterCategories
 */
// export interface FilterCategories {
//   /** Filtres appliqués au personnel (pole, équipe, contrat, etc.) */
//   personnel: Filter[];
//   /** Filtres appliqués aux événements (chantier, social, etc.) */
//   evenements: {filters: Filter[], selectedRdvTypes: string[]} | []; // Types de RDV sélectionnés (Chantier, Absence, Autre)
// }

/**
 * Niveaux de groupement disponibles
 * @type GroupingLevel
 */
export type GroupingLevel = 'equipe' | 'pole';

/**
 * Configuration des niveaux de groupement
 * @interface GroupingLevels
 */
export interface GroupingLevels {
  /** Premier niveau de groupement */
  ChampsPremierGroupePlanningVue?: GroupingLevel;
  /** Deuxième niveau de groupement */
  ChampsDeuxiemeGroupePlanningVue?: GroupingLevel;
}


export interface CalendarConfig {
  IdPlanningVue: number;
  LibellePlanningVue: string;
  /** Image associée à la vue */
  PlanningVueImage?: ImageType;
  /** Description de la vue */
  DescriptionPlanningVue?: string;
  /** Configuration des niveaux de groupement (équipe et pole) */
  Group?: GroupingLevels;
  /** Filtres structurés par catégories */
  isLocked?: boolean;
}

// Interface pour les éléments de la dimension (ce qui s'affiche en colonne)
export interface DimensionItem {
  id: string | number;
  name: string;
  avatar?: string;
  groupId?: number;
  data?: any; // Données additionnelles spécifiques à la dimension
}



// --- HISTORIQUE POUR CTRL+Z ---
export interface HistoryAction {
  type: 'create' | 'update' | 'delete' | 'move' | 'resize_split';
  timestamp: number;
  appointment?: Appointment;
  previousAppointment?: Appointment; // Pour les updates et moves
  appointments?: Appointment[]; // Pour une sauvegarde complète
  createdAppointments?: Appointment[]; // Pour les RDV créés lors d'un resize split
} 


/**
 * Interface représentant un utilisateur
 * Correspond à la table Gandara_Utilisateur
 * @interface User
 */
export interface User{
  /** Identifiant unique de l'utilisateur (IdPersonnel) */
  IdPersonnel: number;
  /** Nom de l'utilisateur */
  Nom: string;
  /** Prénom de l'utilisateur */
  Prenom: string;
  /** Code de contrat de l'utilisateur (ex: CDI, CDD, etc.) */
  Code?: string;
  /** Référence au pôle d'activité (relation) */
  PoleActivite: PoleActivite['Id'] | null;
  /** Type de l'utilisateur (employé ou intérimaire) */
  Type: 'SALARIE' | 'INTERIM';
  /** Référence à l'équipe (relation) */
  Equipe: Equipe['Id'] | null;
  /** Thème préféré de l'utilisateur */
  theme?: string;
  /** Image de profil de l'utilisateur */
  Image?: string;
  /** Statut actif de l'utilisateur (défaut: true) */
  Actif?: boolean;
  /** Indique si l'utilisateur est verrouillé (non modifiable) */
  isLocked?: {
    /** Statut de verrouillage */
    status: boolean;
    /** Timestamp du dernier verrouillage/déverrouillage (en ms) */
    expiresAt?: number;
    /** ID du personnel ayant verrouillé l'élément */
    updatedById?: number | null;
    /** Nom complet du personnel ayant verrouillé l'élément */
    updatedByNom?: string | null;
  };
}



export interface Notification {
  Id: string;
  Type: 'Succès' | 'Erreur' | 'Avertissement' | 'Information';
  Titre: string;
  Message: string;
  Timestamp: string;
  IsRead: boolean;
}


export interface DayType {
  Id: string;
  Libelle: string;
  CouleurFond: string;
  CouleurTexte: string;
  isBold: boolean;
  isItalic: boolean;
  isLocked: boolean;
  viewDay: boolean;
  IdPlanningVue?: number | null;
  priorite: number;
}