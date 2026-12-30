"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  Filter,
  LayoutGrid,
  Menu,
  MousePointer2,
  Play,
  Plus,
  Printer,
  Search,
  Settings,
  Trash2,
  Undo2,
  Users,
} from "lucide-react";

/* -------------------------------------------------------------------------- */
/*                                    TYPES                                   */
/* -------------------------------------------------------------------------- */

type ManualSubsection = {
  id: string;
  label: string;
};

type ManualSectionConfig = {
  id: string;
  label: string;
  kicker: string;
  title: string;
  children?: ManualSubsection[];
  render: () => ReactNode;
};

type Guide = {
  id: string;
  title: string;
  img: string;
  steps: string[];
  tip?: string;
};

type Chapter = {
  id: string;
  label: string;
  kicker: string;
  guides: Guide[];
};

type Tone = "green" | "blue" | "orange" | "purple";

/* -------------------------------------------------------------------------- */
/*                            COMPOSANTS RÉUTILISABLES                        */
/* -------------------------------------------------------------------------- */

function Step({
  number,
  title,
  children,
  id,
}: {
  number: number;
  title: string;
  children: ReactNode;
  id?: string;
}) {
  return (
    <div id={id} className="mb-6 grid scroll-mt-24 grid-cols-[38px_1fr] gap-3.5 last:mb-0">
      <div className="grid h-[38px] w-[38px] place-items-center rounded-full bg-[#009580] text-[13px] font-extrabold text-white">
        {number}
      </div>
      <div>
        <h3 className="mb-1.5 mt-0.5 text-base font-semibold text-[#2e3a44]">{title}</h3>
        <div className="text-sm leading-relaxed text-[#6c7983]">{children}</div>
      </div>
    </div>
  );
}

const TONE_CLASSES: Record<Tone, string> = {
  green: "bg-[#dff1ed] text-[#009580]",
  blue: "bg-[#e4edf7] text-[#2968aa]",
  orange: "bg-[#f7e6dc] text-[#cd6138]",
  purple: "bg-[#ede8f3] text-[#422a66]",
};

function IconCard({
  icon,
  title,
  text,
  tone = "green",
}: {
  icon: ReactNode;
  title: string;
  text: string;
  tone?: Tone;
}) {
  return (
    <div className="flex min-h-[118px] items-start gap-3.5 rounded-2xl border border-[#edf0f0] bg-[#fbfcfc] p-5">
      <div className={`grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl ${TONE_CLASSES[tone]}`}>
        {icon}
      </div>
      <div>
        <h3 className="mb-1.5 mt-0.5 text-[15px] font-semibold text-[#2e3a44]">{title}</h3>
        <p className="m-0 text-[13px] leading-snug text-[#74818a]">{text}</p>
      </div>
    </div>
  );
}

function Subsection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div id={id} className="my-7 scroll-mt-24 border-t border-[#edf1f1] pb-2 pt-6">
      <h3 className="mb-2 text-xl font-semibold text-[#34434d]">{title}</h3>
      <div className="max-w-[850px] text-[#6c7983] [&_p]:mb-4 [&_p]:leading-relaxed">{children}</div>
    </div>
  );
}

function Screenshot({
  src,
  alt,
  caption,
  wide = false,
  framed = true,
}: {
  src: string;
  alt: string;
  caption: string;
  wide?: boolean;
  framed?: boolean;
}) {
  return (
    <figure
      className={`m-0 overflow-hidden bg-[#eef3f3] shadow-[0_16px_38px_rgba(48,69,77,0.12)] ${
        framed ? "rounded-[18px] border-2 border-[#c8e6e1] p-2" : "rounded-2xl border border-[#dfe7e7]"
      }`}
    >
      <img
        src={src}
        alt={alt}
        className={`block w-full bg-[#eef3f3] object-contain ${wide ? "max-h-[430px]" : "max-h-[520px]"} ${
          framed ? "rounded-[10px] border border-[#dfe7e7]" : ""
        }`}
      />
      <figcaption className="border-t border-[#dfe7e7] bg-white px-3 py-2 text-[11px] font-bold text-[#78858c]">
        {caption}
      </figcaption>
    </figure>
  );
}

function WarningBanner({ children }: { children: ReactNode }) {
  return (
    <div className="mb-6 flex items-center gap-3 rounded-xl bg-[#fff4d9] px-4 py-3.5 text-[#805c16]">
      <Settings size={22} className="shrink-0" />
      <p className="m-0 text-[13px]">{children}</p>
    </div>
  );
}

function RightsLevelCard({
  badge,
  title,
  text,
  badgeClass,
}: {
  badge: string;
  title: string;
  text: string;
  badgeClass: string;
}) {
  return (
    <div className="flex min-h-[132px] items-start gap-3.5 rounded-2xl border border-[#e8eded] bg-[#fafcfc] p-4">
      <span className={`grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl font-extrabold text-white ${badgeClass}`}>
        {badge}
      </span>
      <div>
        <h3 className="mb-1.5 mt-0.5 text-[15px] font-semibold text-[#2e3a44]">{title}</h3>
        <p className="m-0 text-[13px] leading-snug text-[#6c7983]">{text}</p>
      </div>
    </div>
  );
}

function GuideBlock({ guide }: { guide: Guide }): ReactNode {
  return (
    <div id={guide.id} className="mb-10 scroll-mt-24 border-t border-[#edf1f1] pt-6">
      <h3 className="mb-4 text-xl font-semibold text-[#34434d]">{guide.title}</h3>
      <ol className="mb-4 space-y-2">
        {guide.steps.map((step, i) => (
          <li key={step} className="flex gap-3 text-sm leading-relaxed text-[#6c7983]">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#009580] text-[11px] font-bold text-white">
              {i + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
      {guide.tip && (
        <p className="mb-4 rounded-xl bg-[#fff4d9] px-4 py-3 text-[13px] text-[#805c16]">
          {guide.tip}
        </p>
      )}
      <a href={`/manual-assets/video-${guide.img}.png`} target="_blank" rel="noreferrer">
        <img
          src={`/manual-assets/video-${guide.img}.png`}
          alt={guide.title}
          className="w-full rounded-2xl border border-[#dfe7e7]"
        />
      </a>
    </div>
  );
}

function ManualSectionCard({
  index,
  section,
}: {
  index: number;
  section: ManualSectionConfig;
}) {
  return (
    <section
      id={section.id}
      className="mx-auto mb-6 max-w-[1320px] scroll-mt-24 rounded-[18px] bg-white px-5 py-11 md:rounded-3xl md:px-10 md:py-[70px] print:mb-3.5 print:break-inside-avoid print:border print:border-[#e6e9ea] print:px-6 print:py-9 print:shadow-none"
    >
      <div className="mb-9 flex items-center gap-4">
        <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[15px] bg-[#e7f4f2] font-extrabold text-[#009580]">
          {String(index + 1).padStart(2, "0")}
        </span>
        <div>
          <p className="mb-0.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#99a2aa]">
            {section.kicker}
          </p>
          <h2 className="m-0 text-[26px] font-bold tracking-[-0.03em] text-[#2e3a44] md:text-[34px]">
            {section.title}
          </h2>
        </div>
      </div>
      {section.render()}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*                                  DONNÉES                                   */
/* -------------------------------------------------------------------------- */

const CHAPTERS: Chapter[] = [
  {
    id: "video-modifier",
    label: "Modifier un événement",
    kicker: "Pas à pas",
    guides: [
      {
        id: "v-menu",
        title: "Ouvrir un événement",
        img: "menu-evenement",
        steps: [
          "Faites un clic droit sur le bloc de l’événement.",
          "Choisissez « Modifier ». Les actions grisées ne sont pas disponibles à cet instant.",
        ],
      },
      {
        id: "v-fiche",
        title: "Changer les dates et la personne",
        img: "modifier-evenement",
        steps: [
          "Choisissez la date de début et la date de fin, avec « Matin » ou « Après-midi ».",
          "Dans « Affecté », sélectionnez la personne.",
          "Ajoutez si besoin un texte dans « Annotations ».",
          "Cliquez sur « Enregistrer ». « Fermer » quitte la fiche.",
        ],
      },
      {
        id: "v-etiquette",
        title: "Créer une étiquette",
        img: "etiquette",
        steps: [
          "À côté d’« Étiquette associée », cliquez sur « + ».",
          "Saisissez la version longue et la version courte.",
          "Cliquez sur « Ajouter ».",
        ],
      },
      {
        id: "v-etat",
        title: "Définir l’état",
        img: "etats",
        steps: [
          "Ouvrez la liste « État de l’événement ».",
          "Choisissez par exemple « Provisoire », « Confirmer » ou « Imperatif ».",
          "Enregistrez : l’aspect du bloc change selon les réglages de l’état.",
        ],
      },
      {
        id: "v-image",
        title: "Choisir une icône",
        img: "selecteur-images",
        steps: [
          "Dans la fiche, cliquez sur « Icône ».",
          "Sélectionnez une image, ou glissez-en une dans la zone prévue.",
        ],
        tip: "Formats JPG, PNG ou WebP, 480 × 480 px et 200 Ko au maximum.",
      },
    ],
  },
  {
    id: "video-copier",
    label: "Coller et répéter",
    kicker: "Gagner du temps",
    guides: [
      {
        id: "v-coller",
        title: "Coller un événement",
        img: "coller",
        steps: [
          "Faites un clic droit sur un événement et choisissez « Copier ».",
          "Faites un clic droit sur la case de destination, puis « Coller ».",
        ],
      },
      {
        id: "v-repeter",
        title: "Répéter un événement",
        img: "repeter",
        steps: [
          "Clic droit sur l’événement, puis « Répéter ».",
          "Indiquez le rythme : tous les X jours, semaines ou mois.",
          "Choisissez un nombre de répétitions ou une date de fin.",
          "Cliquez sur « Enregistrer ».",
        ],
      },
    ],
  },
  {
    id: "video-listes",
    label: "Chantiers et rubriques",
    kicker: "Les autres espaces",
    guides: [
      {
        id: "v-espaces",
        title: "Changer d’espace",
        img: "espaces",
        steps: [
          "Cliquez sur l’icône à neuf cases en haut à droite.",
          "Choisissez Planning, Liste des chantiers, Rubrique Sociale, Événements manuels, Liste du personnel ou Gestion des équipes.",
        ],
      },
      {
        id: "v-etats-chantier",
        title: "Personnaliser les états d’un chantier",
        img: "etats-chantier",
        steps: [
          "Dans la liste des chantiers, ouvrez la fiche d’un chantier.",
          "Dans « Gestion des états », choisissez un état ou cliquez sur « + ».",
          "Réglez le libellé, les couleurs, l’icône et l’option « Hachurer l’événement ».",
          "Cliquez sur « Enregistrer ».",
        ],
      },
      {
        id: "v-vue",
        title: "Régler une vue de tableau",
        img: "vue-colonnes",
        steps: [
          "Ouvrez la liste des vues en haut à droite, puis le crayon d’une vue.",
          "Choisissez les colonnes et leur ordre.",
          "Ajoutez vos filtres (état, chargé d’affaires, chef de chantier).",
          "Cliquez sur « Enregistrer la vue ».",
        ],
      },
      {
        id: "v-permissions",
        title: "Donner des permissions sur une rubrique",
        img: "permissions",
        steps: [
          "Dans Rubrique Paie, ouvrez la rubrique.",
          "Cochez « Ressource ajoutable au planning » si nécessaire.",
          "Recherchez un employé, puis cliquez sur « Ajouter ».",
          "Cochez Consulter, Ajouter, Modifier ou Supprimer.",
          "Cliquez sur « Enregistrer les permissions ».",
        ],
      },
      {
        id: "v-creer",
        title: "Créer un événement manuel",
        img: "creer-rubrique",
        steps: [
          "Dans Événements manuels, cliquez sur « Ajouter une ressource ».",
          "Renseignez le code et la description, et laissez « Actif » coché.",
          "Choisissez l’icône et les couleurs.",
        ],
      },
    ],
  },
  {
    id: "video-equipes",
    label: "Gérer les équipes",
    kicker: "Administration",
    guides: [
      {
        id: "v-equipes",
        title: "Composer une équipe",
        img: "equipes",
        steps: [
          "Dans le menu à neuf cases, ouvrez « Gestion des équipes ».",
          "Cliquez sur « Ajouter une équipe » ou sur « Voir le personnel » d’une équipe existante.",
          "Cliquez sur « Ajouter un personnel » et recherchez la personne.",
          "Utilisez « Donner un accès » pour désigner qui a accès à l’équipe.",
          "L’icône corbeille retire une personne ou un accès.",
        ],
      },
    ],
  },
];

const VIDEO_SECTIONS: ManualSectionConfig[] = CHAPTERS.map((chapter) => ({
  id: chapter.id,
  label: chapter.label,
  kicker: chapter.kicker,
  title: chapter.label,
  children: chapter.guides.map((g) => ({ id: g.id, label: g.title })),
  render: () => (
    <>
      {chapter.guides.map((g) => (
        <GuideBlock key={g.id} guide={g} />
      ))}
    </>
  ),
}));

const RIGHTS_ROWS = [
  ["220", "Vues des chantiers", "Créer, modifier, filtrer et supprimer une vue", "Niv. 3 pour administrer"],
  ["221", "Gestion des vues du planning", "Créer, dupliquer et modifier les vues du calendrier", "Niv. 3 pour administrer"],
  ["223", "Jours non travaillés", "Consulter et gérer les périodes non travaillées", "Niv. 3 pour modifier"],
  ["224", "Types de jours", "Configurer les types de jours du planning", "Niv. 3 pour modifier"],
  ["227", "États des événements", "Créer, modifier et gérer les états visibles sur les événements", "Niv. 3 pour administrer"],
  ["229", "Accès bureau sur tablette", "Autorise l’affichage bureau lorsque l’appareil est une tablette", "Niv. 3"],
  ["230", "Affichage", "Accès aux réglages mobiles et aux options d’affichage", "Niv. 3 pour modifier"],
  ["231", "Rubriques Sociales", "Consulter ou modifier les rubriques de paie", "Niv. 2 lecture · Niv. 3 gestion"],
  ["232", "Chantiers", "Voir la liste, créer, modifier ou gérer les chantiers", "Niv. 2 accès · Niv. 3 gestion"],
  ["233", "Événements manuels", "Créer et gérer les ressources personnalisées", "Niv. 2 accès · Niv. 3 gestion"],
  ["234", "Personnel", "Accéder à la liste du personnel et utiliser les actions autorisées", "Niv. 2 accès · Niv. 3 gestion"],
  ["235", "Temps journalier", "Modifier le temps journalier des chantiers autorisés", "Niv. 3 pour modifier"],
  ["236", "Affichage des événements sur PC", "Configurer les champs visibles sur les événements", "Niv. 3 pour administrer"],
  ["237", "Droits des rubriques personnalisées", "Gérer les permissions des utilisateurs sur ces rubriques", "Niv. 3 pour administrer"],
  ["172", "Gestion des équipes", "Créer, modifier, supprimer et attribuer des responsables", "Niv. 3 pour administrer"],
  ["214", "Planning mobile", "Détermine le périmètre des plannings visibles sur mobile", "Niv. 21 · 22 · 23"],
] as const;

const SHORTCUTS = [
  ["Ctrl + C", "Copier"],
  ["Ctrl + V", "Coller"],
  ["Ctrl + Z", "Annuler"],
  ["Ctrl + F", "Rechercher"],
  ["Suppr", "Supprimer"],
] as const;

const SECTIONS: ManualSectionConfig[] = [
  {
    id: "connexion",
    label: "Se connecter",
    kicker: "Démarrage",
    title: "Se connecter",
    children: [
      { id: "code-entreprise", label: "Code entreprise" },
      { id: "identifiants", label: "Identifiants" },
    ],
    render: () => (
      <div className="grid gap-9 md:grid-cols-2">
        <div>
          <Step number={1} title="Ouvrez Gandara Planning">
            <p>Dans votre navigateur, saisissez l’adresse fournie par votre administrateur.</p>
          </Step>
          <Step id="code-entreprise" number={2} title="Saisissez le code entreprise">
            <p>
              Au premier accès, indiquez le code entreprise transmis par l’administrateur. Cette
              étape détermine l’environnement auquel vous vous connectez.
            </p>
          </Step>
          <Step id="identifiants" number={3} title="Entrez vos identifiants">
            <p>
              Tapez votre identifiant et votre mot de passe. Vous pouvez afficher le mot de passe
              avec l’icône en forme d’œil avant de sélectionner <strong>Se connecter</strong>.
            </p>
          </Step>
        </div>
        <Screenshot
          src="/manual-assets/login-desktop.png"
          alt="Page réelle de connexion à Gandara Planning"
          caption="Page de connexion réelle"
          framed={false}
        />
      </div>
    ),
  },
  {
    id: "navigation",
    label: "Naviguer dans l'application",
    kicker: "Découverte",
    title: "Naviguer dans l’application",
    children: [
      { id: "espaces", label: "Changer d'espace" },
      { id: "date", label: "Choisir une date" },
    ],
    render: () => (
      <>
        <div className="grid gap-3.5 md:grid-cols-2">
          <IconCard
            icon={<LayoutGrid />}
            title="Changer d’espace"
            text="Utilisez le bouton à neuf cases pour passer du planning aux chantiers, employés ou rubriques."
          />
          <IconCard
            icon={<Settings />}
            title="Ouvrir les paramètres"
            text="L’engrenage donne accès aux fonctions autorisées pour votre profil."
            tone="blue"
          />
          <IconCard
            icon={<CalendarDays />}
            title="Choisir une date"
            text="Dans le planning, utilisez le sélecteur de date ou les flèches de navigation."
            tone="orange"
          />
          <IconCard
            icon={<Users />}
            title="Voir le personnel"
            text="Chaque ligne représente une personne ou un groupe selon votre configuration."
            tone="purple"
          />
        </div>
        <Subsection id="espaces" title="Changer d’espace avec la grille">
          <p>
            Le bouton à neuf cases en haut à droite ouvre toutes les vues auxquelles vous avez accès.
            La vue active est cochée.
          </p>
          <Screenshot
            src="/manual-assets/frame-188.png"
            alt="Menu réel permettant de changer d'espace"
            caption="Menu réel « Changer d’espace »"
            wide
            framed={false}
          />
        </Subsection>
        <Subsection id="date" title="Choisir une date dans le planning">
          <p>
            Le calendrier central affiche une période autour de la date sélectionnée. Le champ de
            date situé en haut permet d’arriver directement sur un jour précis.
          </p>
        </Subsection>
      </>
    ),
  },
  {
    id: "planning",
    label: "Lire le planning",
    kicker: "Le planning",
    title: "Lire les informations",
    children: [
      { id: "equipes", label: "Comprendre les équipes" },
      { id: "jours", label: "Lire les jours" },
      { id: "evenements-planning", label: "Reconnaître les événements" },
    ],
    render: () => (
      <>
        <Subsection id="equipes" title="Comprendre les équipes">
          <p>
            À gauche, chaque ligne correspond à un employé ou à une équipe. Cliquez sur la flèche
            d’une équipe pour la développer ou la réduire.
          </p>
        </Subsection>
        <Subsection id="jours" title="Lire les jours et les périodes">
          <p>
            Les colonnes représentent les jours. Les zones grises indiquent les fins de semaine ou
            les jours non travaillés selon votre configuration.
          </p>
        </Subsection>
        <Subsection id="evenements-planning" title="Reconnaître les événements">
          <p>
            Chaque bloc est un rendez-vous avec sa ressource, son code et ses informations visibles.
            La couleur aide à distinguer les types d’événements.
          </p>
        </Subsection>
        <div className="grid items-center gap-9 md:grid-cols-2">
          <Screenshot
            src="/manual-assets/frame-68.png"
            alt="Vue réelle du planning avec les équipes et les événements"
            caption="Vue réelle du planning"
            framed={false}
          />
          <div>
            <Step number={1} title="Lisez les lignes">
              <p>Les lignes correspondent aux employés. Les équipes peuvent être réduites ou développées.</p>
            </Step>
            <Step number={2} title="Lisez les colonnes">
              <p>Les colonnes représentent les jours. Le jour de référence est affiché en couleur.</p>
            </Step>
            <Step number={3} title="Reconnaissez les événements">
              <p>Chaque bloc est un événement. Sa couleur indique sa catégorie ou sa ressource.</p>
            </Step>
          </div>
        </div>
      </>
    ),
  },
  {
    id: "evenement",
    label: "Ajouter un événement",
    kicker: "Action principale",
    title: "Ajouter un événement",
    children: [
      { id: "selection-cellule", label: "Sélectionner une cellule" },
      { id: "recherche-ressource", label: "Rechercher une ressource" },
      { id: "formulaire-evenement", label: "Renseigner le formulaire" },
      { id: "actions-evenement", label: "Toutes les actions" },
    ],
    render: () => (
      <>
        <div className="grid items-center gap-9 md:grid-cols-2">
          <Screenshot
            src="/manual-assets/planning-desktop.png"
            alt="Planning réel utilisé pour ajouter ou gérer un événement"
            caption="Planning réel : cellule, employé et événement"
            wide
          />
          <div>
            <Step id="selection-cellule" number={1} title="Sélectionnez une cellule">
              <p>
                Cliquez sur la ligne d’un employé et sur la colonne du jour souhaité. La cellule
                devient sélectionnée.
              </p>
            </Step>
            <div id="recherche-ressource" className="scroll-mt-24">
              <Step number={2} title="Ouvrez la recherche">
                <p>
                  Double-cliquez la cellule ou choisissez <strong>Ajouter un événement</strong>. La
                  fenêtre de recherche s’affiche.
                </p>
              </Step>
              <Step number={3} title="Choisissez une ressource">
                <p>Tapez le nom ou le code recherché, puis sélectionnez le résultat autorisé.</p>
              </Step>
            </div>
            <Step id="formulaire-evenement" number={4} title="Complétez puis enregistrez">
              <p>
                Vérifiez l’employé, les dates, les horaires, l’image éventuelle et les informations
                propres au type d’événement.
              </p>
            </Step>
          </div>
        </div>
        <Subsection id="actions-evenement" title="Toutes les actions disponibles sur un événement">
          <p>
            Un clic droit sur un événement ouvre les actions autorisées par vos droits sur la
            ressource.
          </p>
          <div className="grid gap-3.5 md:grid-cols-2">
            <IconCard icon={<Undo2 />} title="Annuler" text="Annule la dernière action compatible avec l’historique." />
            <IconCard icon={<MousePointer2 />} title="Modifier" text="Ouvre la fiche complète pour changer les dates, horaires ou informations." tone="blue" />
            <IconCard icon={<Trash2 />} title="Supprimer" text="Supprime l’événement après confirmation selon les droits." tone="orange" />
            <IconCard icon={<Copy />} title="Copier" text="Place l’événement dans le presse-papier interne de l’application." tone="purple" />
            <IconCard icon={<CalendarDays />} title="Répéter" text="Crée une autre occurrence à partir de l’événement sélectionné." tone="green" />
            <IconCard icon={<Clock3 />} title="Prolonger" text="Ajoute une durée ou une plage supplémentaire à l’événement." tone="blue" />
            <IconCard icon={<LayoutGrid />} title="Diviser" text="Sépare un événement lorsqu’il tient dans une demi-journée ou une journée." tone="orange" />
            <IconCard icon={<Copy />} title="Coller" text="Dépose un événement copié dans une cellule ou sur un autre employé." tone="purple" />
            <IconCard icon={<Check />} title="Ajouter" text="Ouvre directement la recherche pour créer un nouvel événement." tone="green" />
            <IconCard icon={<Clock3 />} title="Déplacer par glisser-déposer" text="Déplace un événement vers une autre ligne ou cellule si l’utilisateur possède le droit de modification." />
          </div>
        </Subsection>
      </>
    ),
  },
  ...VIDEO_SECTIONS,
  {
    id: "recherche",
    label: "Rechercher et filtrer",
    kicker: "Retrouver une donnée",
    title: "Rechercher et filtrer",
    children: [
      { id: "barre-recherche", label: "Utiliser la recherche" },
      { id: "filtres-tableaux", label: "Appliquer les filtres" },
      { id: "vues-chantiers", label: "Créer une vue de chantier" },
    ],
    render: () => (
      <>
        <Subsection id="barre-recherche" title="Utiliser la barre de recherche">
          <p>
            Dans une liste, tapez un mot entier ou partiel. La recherche porte généralement sur le
            nom, le code ou la description selon la vue.
          </p>
        </Subsection>
        <Subsection id="filtres-tableaux" title="Appliquer les filtres">
          <p>
            Les filtres permettent de réduire les lignes affichées. Ils restent visibles sous forme
            de valeurs actives et peuvent être retirés individuellement.
          </p>
        </Subsection>
        <Subsection id="vues-chantiers" title="Ouvrir les vues depuis les paramètres">
          <p>
            Dans la liste des chantiers, ouvrez le contrôle des vues près du bandeau supérieur. Une
            vue mémorise la sélection des colonnes, les filtres actifs et peut être privée ou
            partagée.
          </p>
          <div className="mb-5 grid gap-3.5 md:grid-cols-2">
            <IconCard icon={<LayoutGrid />} title="Sélectionner une vue" text="Choisissez une vue dans la liste déroulante. Les colonnes et filtres associés sont appliqués immédiatement." />
            <IconCard icon={<Plus />} title="Créer une vue" text="Sélectionnez « Créer une vue », donnez-lui un nom, choisissez les colonnes et les filtres, puis enregistrez." tone="blue" />
            <IconCard icon={<Copy />} title="Modifier ou dupliquer" text="À côté d’une vue autorisée, utilisez Modifier ou Copier selon vos droits." tone="purple" />
            <IconCard icon={<Trash2 />} title="Supprimer une vue" text="Une vue verrouillée ou non autorisée ne peut pas être supprimée. Les vues privées restent limitées aux utilisateurs autorisés." tone="orange" />
          </div>
          <Screenshot
            src="/manual-assets/view-editor.png"
            alt="Éditeur réel d’une vue de chantier"
            caption="Éditeur réel : visibilité, arborescence, filtres et types de ressources"
            wide
          />
        </Subsection>
        <div className="grid gap-9 md:grid-cols-2">
          <div>
            <Step number={1} title="Utilisez le champ Rechercher">
              <p>Dans les vues sous forme de liste, saisissez un nom, un code ou une référence.</p>
            </Step>
            <Step number={2} title="Ouvrez les filtres">
              <p>Utilisez le bouton filtre pour restreindre les résultats selon les colonnes proposées.</p>
            </Step>
            <Step number={3} title="Effacez les filtres">
              <p>Retrouvez tous les résultats en supprimant les valeurs sélectionnées.</p>
            </Step>
          </div>
          <div className="rounded-2xl border border-[#e2e6e7] bg-[#fafbfb] p-4">
            <div className="flex h-11 items-center gap-2 rounded-[10px] border border-[#dde3e4] bg-white px-3 text-xs text-[#8e999f]">
              <Search size={16} /> Rechercher un chantier…
            </div>
            <div className="my-3 flex h-11 items-center gap-2 text-[11px]">
              <Filter size={16} /> Filtres
              <span className="rounded-full bg-[#e7f4f2] px-2.5 py-1.5 text-[#007a6b]">Équipe : Toutes</span>
              <span className="rounded-full bg-[#e7f4f2] px-2.5 py-1.5 text-[#007a6b]">Statut : Actif</span>
            </div>
            {[
              ["CHA-2026-014", "Chantier Besançon"],
              ["CHA-2026-021", "Chantier Dole"],
            ].map(([code, name]) => (
              <div
                key={code}
                className="grid min-h-[48px] grid-cols-[120px_1fr_55px] items-center border-b border-[#e9eded] p-2 text-xs last:border-b-0"
              >
                <b>{code}</b>
                <span>{name}</span>
                <em className="rounded-full bg-[#dff1ed] py-1 text-center text-[10px] not-italic text-[#007a6b]">
                  Actif
                </em>
              </div>
            ))}
          </div>
        </div>
      </>
    ),
  },
  {
    id: "ressources",
    label: "Gérer les ressources",
    kicker: "Listes disponibles",
    title: "Gérer les ressources",
    children: [
      { id: "liste-chantiers", label: "Liste des chantiers" },
      { id: "liste-personnel", label: "Liste du personnel" },
      { id: "rubriques-paie", label: "Rubriques de paie" },
      { id: "evenements-manuels", label: "Événements manuels" },
    ],
    render: () => (
      <>
        <Subsection id="liste-chantiers" title="Liste des chantiers">
          <p>
            Cette vue affiche les chantiers dans un tableau paginé. Les entêtes peuvent afficher
            les temps planifiés, réalisés, soldes et affectations.
          </p>
          <Screenshot
            src="/manual-assets/frame-128.png"
            alt="Liste réelle des chantiers"
            caption="Liste réelle des chantiers"
            wide
            framed={false}
          />
        </Subsection>
        <Subsection id="liste-personnel" title="Liste du personnel">
          <p>
            Consultez les employés et les informations disponibles selon vos droits. Le menu
            contextuel permet parfois de modifier ou transférer une personne.
          </p>
        </Subsection>
        <Subsection id="rubriques-paie" title="Rubriques de paie">
          <p>
            Accédez aux rubriques sociales visibles pour votre profil. Cette vue varie selon les
            droits de consultation ou de modification.
          </p>
        </Subsection>
        <Subsection id="evenements-manuels" title="Événements manuels">
          <p>
            Cette liste contient les ressources personnalisées créées pour votre entreprise.
            Utilisez les boutons disponibles pour créer ou modifier une rubrique.
          </p>
          <Screenshot
            src="/manual-assets/frame-188.png"
            alt="Vue réelle des événements manuels"
            caption="Menu réel avec accès aux événements manuels"
            wide
            framed={false}
          />
        </Subsection>
        <div className="grid gap-3.5 md:grid-cols-2">
          <IconCard icon={<LayoutGrid />} title="Liste des chantiers" text="Consultez les chantiers, appliquez les vues enregistrées et ouvrez leur fiche." />
          <IconCard icon={<Users />} title="Liste du personnel" text="Consultez les employés et les informations disponibles selon vos droits." tone="purple" />
          <IconCard icon={<Clock3 />} title="Rubrique Sociale" text="Accédez aux rubriques de paie autorisées pour votre profil." tone="orange" />
          <IconCard icon={<CalendarDays />} title="Événements manuels" text="Ajoutez une ressource personnalisée depuis sa liste dédiée." tone="blue" />
        </div>
      </>
    ),
  },
  {
    id: "parametres",
    label: "Paramètres et équipes",
    kicker: "Administration",
    title: "Paramètres et équipes",
    render: () => (
      <>
        <WarningBanner>
          <strong>Selon vos permissions</strong>, les paramètres peuvent être lus mais pas modifiés.
        </WarningBanner>
        <div className="grid gap-3.5 md:grid-cols-2">
          <IconCard icon={<Settings />} title="Gestion des vues" text="Choisissez les vues disponibles et personnalisez leur organisation." />
          <IconCard icon={<CalendarDays />} title="Gestion des jours" text="Définissez les jours travaillés, fériés ou non travaillés." tone="orange" />
          <IconCard icon={<Users />} title="Gestion des équipes" text="Organisez les personnes dans les équipes accessibles." tone="purple" />
          <IconCard icon={<Menu />} title="Options d’affichage" text="Adaptez certains affichages selon votre appareil et vos préférences." tone="blue" />
        </div>
      </>
    ),
  },
  {
    id: "droits",
    label: "Droits et niveaux",
    kicker: "Administration",
    title: "Droits et niveaux d’accès",
    children: [
      { id: "niveaux-droits", label: "Comprendre les niveaux" },
      { id: "droits-modules", label: "Droits par module" },
    ],
    render: () => (
      <>
        <Subsection id="niveaux-droits" title="Comprendre les niveaux">
          <p>
            Chaque droit possède un niveau minimum. L’application affiche ou autorise une action
            lorsqu’un utilisateur possède au moins le niveau demandé. Le niveau fonctionne comme une
            échelle croissante : un niveau supérieur inclut les capacités des niveaux inférieurs.
          </p>
        </Subsection>
        <div className="grid gap-3 md:grid-cols-2">
          <RightsLevelCard badge="1" badgeClass="bg-[#6b7280]" title="Sans niveau / limité" text="Le droit n’est pas disponible ou l’utilisateur ne peut effectuer aucune action sur cette fonctionnalité." />
          <RightsLevelCard badge="2" badgeClass="bg-[#2968aa]" title="Accès / consultation" text="Permet d’accéder à une vue ou de consulter les données autorisées. Pour les ressources, il correspond aux droits canView et canAdd associés à l’utilisateur." />
          <RightsLevelCard badge="3" badgeClass="bg-[#009580]" title="Modification / administration" text="Permet de créer, modifier, supprimer ou administrer selon la fonction concernée. Ce niveau est celui utilisé pour les boutons d’ajout et de gestion." />
          <RightsLevelCard badge="SA" badgeClass="bg-[#422a66]" title="Super administrateur" text="L’identifiant interne -1 obtient automatiquement tous les droits, sans vérification de niveau." />
        </div>

        <Subsection id="planning-mobile" title="Périmètre du droit 214">
          <div className="grid gap-3 md:grid-cols-3">
            <RightsLevelCard badge="21" badgeClass="bg-[#2968aa]" title="Son planning uniquement" text="L’utilisateur consulte uniquement les informations de son propre planning." />
            <RightsLevelCard badge="22" badgeClass="bg-[#2968aa]" title="Son planning et ses équipes" text="L’utilisateur consulte son planning ainsi que ceux des employés appartenant aux équipes qu’il gère." />
            <RightsLevelCard badge="23" badgeClass="bg-[#009580]" title="Tous les plannings" text="L’utilisateur consulte les plannings de toutes les personnes disponibles dans l’application." />
          </div>
        </Subsection>

        <Subsection id="droits-modules" title="Droits par module">
          <div className="mb-5 overflow-x-auto rounded-2xl border border-[#e1e7e7]">
            <div role="table" aria-label="Liste des droits principaux" className="min-w-[680px]">
              <div
                role="row"
                className="grid min-h-[48px] grid-cols-[70px_190px_1fr_220px] items-center border-b border-[#edf1f1] bg-[#edf7f5] text-[11px] uppercase tracking-wide text-[#36554f]"
              >
                <b className="px-3 py-2.5">Identifiant</b>
                <b className="px-3 py-2.5">Module</b>
                <b className="px-3 py-2.5">Accès</b>
                <b className="px-3 py-2.5">Niveau typique</b>
              </div>
              {RIGHTS_ROWS.map(([id, module, access, level]) => (
                <div
                  key={id}
                  role="row"
                  className="grid min-h-[48px] grid-cols-[70px_190px_1fr_220px] items-center border-b border-[#edf1f1] text-xs last:border-b-0"
                >
                  <span className="px-3 py-2.5 font-extrabold text-[#009580]">{id}</span>
                  <b className="px-3 py-2.5 text-[#364153]">{module}</b>
                  <span className="px-3 py-2.5 text-[#6c7983]">{access}</span>
                  <span className="px-3 py-2.5 text-[#6c7983]">{level}</span>
                </div>
              ))}
            </div>
          </div>
          <WarningBanner>
            <strong>Droits propres aux ressources :</strong> chaque chantier, rubrique de paie ou
            rubrique personnalisée peut également limiter <strong>la consultation</strong>,{" "}
            <strong>l’ajout</strong>, <strong>la modification</strong> et{" "}
            <strong>la suppression</strong> utilisateur par utilisateur.
          </WarningBanner>
        </Subsection>
      </>
    ),
  },
  {
    id: "mobile",
    label: "Utiliser sur mobile",
    kicker: "Sur smartphone",
    title: "Utiliser l’application mobile",
    children: [
      { id: "mobile-navigation", label: "Navigation mobile" },
      { id: "mobile-evenements", label: "Ajouter sur mobile" },
    ],
    render: () => (
      <div className="grid items-center gap-9 md:grid-cols-2">
        <Screenshot
          src="/manual-assets/planning-mobile.png"
          alt="Planning réel affiché en mode mobile"
          caption="Planning réel en mode mobile"
          framed
        />
        <div>
          <div id="mobile-navigation" className="scroll-mt-24">
            <Step number={1} title="Utilisez le mode portrait">
              <p>
                Gardez le téléphone vertical. La vue mobile affiche un calendrier adapté et invite
                à revenir au portrait en mode paysage.
              </p>
            </Step>
            <Step number={2} title="Sélectionnez l’employé">
              <p>
                Si vous y êtes autorisé, l’en-tête mobile permet de choisir un employé ou une équipe
                dans la liste disponible.
              </p>
            </Step>
            <Step number={3} title="Naviguez dans les dates">
              <p>
                Les jours sont affichés sous forme de calendrier compact. Sélectionnez une date pour
                voir les événements du jour dans la liste située en dessous.
              </p>
            </Step>
          </div>
          <Step id="mobile-evenements" number={4} title="Ajoutez ou consultez">
            <p>
              Les informations d’un événement sont simplifiées pour rester lisibles. Les actions
              disponibles dépendent des droits canView, canEdit, canAdd et canDelete.
            </p>
          </Step>
        </div>
      </div>
    ),
  },
  {
    id: "raccourcis",
    label: "Raccourcis utiles",
    kicker: "Gain de temps",
    title: "Raccourcis utiles",
    render: () => (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {SHORTCUTS.map(([keys, label]) => (
          <div
            key={keys}
            className="flex min-h-[104px] flex-col items-center justify-center gap-3 rounded-[14px] border border-[#edf0f0] bg-[#f7f9f9] last:col-span-2 md:last:col-span-1"
          >
            <kbd className="min-w-[92px] rounded-lg border border-b-[3px] border-[#dce2e3] bg-white px-2.5 py-2 text-center font-bold text-[#43515a]">
              {keys}
            </kbd>
            <span className="text-xs text-[#78848b]">{label}</span>
          </div>
        ))}
      </div>
    ),
  },
];

/* -------------------------------------------------------------------------- */
/*                               PAGE PRINCIPALE                              */
/* -------------------------------------------------------------------------- */

export default function ManualPage() {
  const [query, setQuery] = useState("");

  const visibleSections = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return SECTIONS;
    return SECTIONS.filter(
      (section) =>
        section.label.toLowerCase().includes(normalized) ||
        section.children?.some((child) => child.label.toLowerCase().includes(normalized))
    );
  }, [query]);

  return (
    <main className="h-screen overflow-hidden bg-[#f4f7f7] font-[Poppins,Arial,sans-serif] text-[#364153] print:h-auto print:overflow-visible print:bg-white">
      {/* Header fixe */}
      <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between border-b border-[#e5e7eb] bg-white/95 px-4 backdrop-blur-md md:h-[72px] md:px-7 print:hidden">
        <Link href="/" className="inline-flex items-center gap-2 font-semibold text-[#364153] no-underline">
          <ArrowLeft size={18} />
          <span className="hidden md:inline">Retour à l&apos;application</span>
        </Link>
        <div className="hidden items-center gap-2.5 text-lg lg:flex">
          <div className="grid h-[38px] w-[38px] place-items-center rounded-[11px] bg-[#009580] text-white">
            <CalendarDays size={22} />
          </div>
          <span>
            Gandara <strong className="text-[#009580]">Planning</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#009580] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#006156] md:text-sm"
        >
          <Printer size={18} /> Imprimer / PDF
        </button>
      </header>

      {/* Sidebar avec scroll indépendant */}
      <aside
        className="fixed bottom-0 left-0 top-[72px] z-30 hidden w-[270px] overflow-y-auto border-r border-[#e5e7eb] bg-white px-[18px] py-6 lg:block print:hidden"
        style={{
          scrollbarColor: "#78c2b5 #edf2f2",
          scrollbarWidth: "thin",
        }}
      >
        <div className="flex h-11 items-center gap-2 rounded-xl border border-[#dfe4e6] px-3 text-[#84909b]">
          <Search size={17} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher dans le manuel"
            aria-label="Rechercher dans le manuel"
            className="w-full border-0 bg-transparent text-sm text-[#364153] outline-none"
          />
        </div>
        <nav aria-label="Sommaire">
          <p className="mb-2 mt-5 px-2.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#9aa3ab]">
            Sommaire
          </p>
          {visibleSections.map((section, index) => (
            <div key={section.id} className="mb-0.5">
              <a
                href={`#${section.id}`}
                className="flex min-h-[44px] items-center gap-2 rounded-[10px] px-2.5 py-2 text-[13px] text-[#52616d] no-underline transition hover:bg-[#e7f4f2] hover:text-[#006156]"
              >
                <span className="text-[10px] text-[#9aa3ab]">{String(index + 1).padStart(2, "0")}</span>
                {section.label}
                <ChevronRight size={15} className="ml-auto opacity-50" />
              </a>
              {section.children && (
                <div className="mb-2 ml-7 mr-2.5 -mt-0.5 border-l border-[#dbe8e5]">
                  {section.children.map((child) => (
                    <a
                      key={child.id}
                      href={`#${child.id}`}
                      className="block py-1.5 pl-3 pr-2 text-[11px] text-[#829096] no-underline transition hover:text-[#009580]"
                    >
                      {child.label}
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
      </aside>

      {/* Partie affichage avec scroll indépendant */}
      <article
        className="h-full scroll-smooth [overflow-anchor:none] px-2.5 pb-10 pt-16 md:px-5 md:pt-[72px] lg:ml-[270px] lg:px-[4vw] lg:pb-20 print:ml-0 print:h-auto print:overflow-visible print:p-0"
        style={{
          overflowY: "scroll",
          scrollbarColor: "#78c2b5 #edf2f2",
          scrollbarWidth: "thin",
        }}
      >
        {/* Hero */}
        <section className="mx-auto mb-7 grid max-w-[1320px] items-center gap-12 overflow-hidden px-3 pb-8 pt-12 md:px-10 md:py-14 lg:min-h-[560px] lg:grid-cols-[minmax(380px,0.75fr)_minmax(420px,1fr)] print:min-h-[420px]">
          <div>
            <div className="mb-4 text-xs font-extrabold tracking-[0.16em] text-[#009580]">
              MANUEL D’UTILISATION
            </div>
            <h1 className="m-0 text-[42px] font-bold leading-[1.02] tracking-[-0.055em] text-[#25313b] md:text-[clamp(42px,5vw,72px)] print:text-[46px]">
              Organisez votre planning
              <br />
              sans vous perdre.
            </h1>
            <p className="my-6 max-w-[610px] text-[15px] leading-relaxed text-[#687680] md:text-[17px]">
              Ce guide accompagne les débutants pas à pas : connexion, création d’un événement,
              utilisation des listes, modification des données et fonctionnement sur mobile.
            </p>
            <a
              href="#connexion"
              className="inline-flex items-center gap-2 rounded-[13px] bg-[#009580] px-4 py-3.5 font-bold text-white no-underline shadow-[0_10px_24px_rgba(0,149,128,0.18)] transition hover:bg-[#006156]"
            >
              <Play size={17} fill="currentColor" /> Commencer le guide
            </a>
          </div>
          <Screenshot
            src="/manual-assets/frame-68.png"
            alt="Vue réelle du planning avec les équipes et les événements"
            caption="Vue réelle du planning"
            framed={false}
          />
        </section>

        {/* Boucle sur toutes les sections */}
        {SECTIONS.map((section, index) => (
          <ManualSectionCard key={section.id} index={index} section={section} />
        ))}
      </article>
    </main>
  );
}