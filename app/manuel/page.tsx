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
      <p className="!m-0 flex items-center sm-0 text-[13px]">{children}</p>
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
      <a href={`/manual-assets/${guide.img}.png`} target="_blank" rel="noreferrer">
        <img
          src={`/manual-assets/${guide.img}.png`}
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

const EVENT_GUIDES: Guide[] = [
  {
    id: "v-menu",
    title: "Ouvrir le menu d’un événement",
    img: "menu-evenement",
    steps: [
      "Faites un clic droit sur le bloc de l’événement dans le planning.",
      "Choisissez l’action souhaitée. Les actions grisées ne sont pas disponibles à cet instant.",
    ],
  },
  {
    id: "v-fiche",
    title: "Modifier un événement",
    img: "modifier-evenement",
    steps: [
      "Faites un clic droit sur l’événement et choisissez « Modifier ».",
      "Ajustez la date de début et de fin, avec « Matin » ou « Après-midi ».",
      "Dans « Affecté », sélectionnez la personne et ajoutez si besoin des « Annotations ».",
      "Cliquez sur « Enregistrer ».",
    ],
  },
  {
    id: "v-etiquette",
    title: "Créer et associer une étiquette",
    img: "etiquette",
    steps: [
      "Dans la fiche de l’événement, à côté d’« Étiquette associée », cliquez sur « + ».",
      "Saisissez la version longue et la version courte.",
      "Cliquez sur « Ajouter » puis enregistrez l’événement.",
    ],
  },
  {
    id: "v-etat",
    title: "Définir l’état d’un événement",
    img: "etats",
    steps: [
      "Ouvrez la liste « État de l’événement ».",
      "Choisissez par exemple « Provisoire », « Confirmer » ou « Imperatif ».",
      "Enregistrez : l’aspect du bloc change selon les réglages de l’état.",
    ],
  },
  {
    id: "v-image",
    title: "Choisir ou ajouter une icône",
    img: "selecteur-images",
    steps: [
      "Dans la fiche, cliquez sur « Icône ».",
      "Sélectionnez une image existante, ou glissez-en une nouvelle dans la zone prévue.",
    ],
    tip: "Formats JPG, PNG ou WebP, 480 × 480 px et 200 Ko au maximum.",
  },
  {
    id: "v-deplacer",
    title: "Déplacer un événement",
    img: "deplacer", // Pensez à vérifier le nom du fichier dans /manual-assets/
    steps: [
      "Maintenez le clic gauche sur le bloc de l’événement.",
      "Faites-le glisser vers la ligne d’un autre employé ou vers un autre jour.",
      "Relâchez le clic pour enregistrer le nouvel emplacement.",
    ],
  },
  {
    id: "v-coller",
    title: "Copier et coller un événement",
    img: "coller",
    steps: [
      "Faites un clic droit sur un événement et choisissez « Copier » (ou Ctrl + C).",
      "Faites un clic droit sur la case de destination, puis choisissez « Coller » (ou Ctrl + V).",
    ],
  },
  {
    id: "v-repeter",
    title: "Répéter un événement",
    img: "repeter",
    steps: [
      "Faites un clic droit sur l’événement, puis choisissez « Répéter ».",
      "Indiquez le rythme : tous les X jours, semaines ou mois.",
      "Choisissez un nombre de répétitions ou une date de fin.",
      "Cliquez sur « Enregistrer ».",
    ],
  },
  {
    id: "v-prolonger",
    title: "Prolonger un événement",
    img: "prolonger", // Pensez à vérifier le nom du fichier dans /manual-assets/
    steps: [
      "Faites un clic droit sur l’événement, puis choisissez « Prolonger ».",
      "Ajoutez la durée ou les demi-journées supplémentaires souhaitées.",
      "Validez pour étendre directement le bloc dans le planning.",
    ],
  },
  {
    id: "v-diviser",
    title: "Diviser un événement",
    img: "diviser", // Pensez à vérifier le nom du fichier dans /manual-assets/
    steps: [
      "Faites un clic droit sur un événement qui s’étale sur plusieurs demi-journées ou jours.",
      "Choisissez « Diviser » pour le couper en deux blocs distincts.",
      "Déplacez ou modifiez ensuite chaque partie séparément.",
    ],
  },
  {
    id: "v-annuler",
    title: "Annuler la dernière action",
    img: "annuler", // Pensez à vérifier le nom du fichier dans /manual-assets/
    steps: [
      "Faites un clic droit et choisissez « Annuler », ou appuyez sur Ctrl + Z.",
      "L’application revient à l’état précédent si l’action est compatible avec l’historique.",
    ],
  },
  {
    id: "v-supprimer",
    title: "Supprimer un événement",
    img: "supprimer", // Pensez à vérifier le nom du fichier dans /manual-assets/
    steps: [
      "Faites un clic droit sur l’événement et choisissez « Supprimer » (ou appuyez sur Suppr).",
      "Confirmez la suppression dans la fenêtre qui s’affiche.",
    ],
  },
];

const CHAPTERS: Chapter[] = [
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
        id: "v-etats-ressource",
        title: "Personnaliser les états",
        img: "etats-chantier",
        steps: [
          "Ouvrez la fiche d’un chantier, d’une rubrique sociale ou d’une rubrique personnalisée.",
          "Dans « Gestion des états », choisissez un état existant ou cliquez sur « + ».",
          "Réglez le libellé, les couleurs, l’icône et l’option « Hachurer l’événement ».",
          "Cliquez sur « Enregistrer ».",
        ],
      },
      {
        id: "v-permissions",
        title: "Donner des permissions sur une rubrique",
        img: "permissions",
        steps: [
          "Dans Rubrique Paie ou Rubrique personnalisée, ouvrez la rubrique concernée.",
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
        id: "v-equipes-ajouter",
        title: "Ajouter une équipe",
        img: "equipes-ajouter", // Pensez à vérifier le nom du fichier dans /manual-assets/
        steps: [
          "Ouvrez « Gestion des équipes » depuis le menu à neuf cases en haut à droite.",
          "Dans la colonne de gauche « Équipes », cliquez sur « + Ajouter une équipe ».",
          "Saisissez le nom dans le champ « Nom de l’équipe » (par exemple : Équipe Technique, Commercial…).",
          "Cliquez sur le bouton vert avec la coche (✓) à droite du champ pour créer l’équipe.",
        ],
      },
      {
        id: "v-equipes-supprimer",
        title: "Supprimer une équipe",
        img: "equipes-supprimer", // Pensez à vérifier le nom du fichier dans /manual-assets/
        steps: [
          "Dans la colonne de gauche « Équipes », repérez l’équipe à supprimer.",
          "Cliquez sur le bouton corbeille rouge situé à côté de son nom.",
          "Si l’équipe ne contient aucun salarié, un simple message de confirmation s’affiche : validez la suppression.",
          "Si l’équipe contient encore des salariés, une fenêtre de sécurité « Supprimer l’équipe ? » s’ouvre : saisissez le nombre exact de salariés indiqué dans le champ prévu, puis cliquez sur « Confirmer la suppression ».",
        ],
        tip: "Attention : la suppression d’une équipe ne supprime pas les employés de l’entreprise, mais uniquement le regroupement. Pour abandonner, cliquez sur « Annuler ».",
      },
      {
        id: "v-equipes-membre",
        title: "Ajouter un membre à une équipe",
        img: "equipes-membre", // Pensez à vérifier le nom du fichier dans /manual-assets/
        steps: [
          "Dans la colonne « Équipes », cliquez sur « Voir le personnel > » de l’équipe souhaitée (elle s’encadre en vert).",
          "Dans la colonne du milieu « Personnel dans l’équipe », cliquez sur « + Ajouter un personnel ».",
          "Dans le champ « Rechercher du personnel… », tapez le nom d’un employé et sélectionnez-le. Vous pouvez sélectionner plusieurs personnes avant de valider.",
          "Cliquez sur « Valider ». Les employés sélectionnés apparaissent dans la liste et le compteur en haut de la colonne se met à jour.",
        ],
        tip: "Pour retirer un membre, cliquez sur l’icône corbeille à droite de son nom.",
      },
      {
        id: "v-equipes-responsable",
        title: "Nommer un ou plusieurs responsables d’équipe",
        img: "equipes-responsable", // Pensez à vérifier le nom du fichier dans /manual-assets/
        steps: [
          "Sélectionnez d’abord l’équipe en cliquant sur « Voir le personnel > ».",
          "Dans la colonne de droite « Droit d’accès à l’équipe », cliquez sur « + Donner un accès ».",
          "Dans le champ « Rechercher du personnel… », sélectionnez la ou les personnes à nommer responsables (plusieurs sélections sont possibles en une seule fois).",
          "Cliquez sur « Valider ». Les responsables choisis s’ajoutent immédiatement à la liste.",
        ],
        tip: "Pour retirer un droit d’accès, cliquez sur l’icône corbeille à droite du nom du responsable. Une fois vos modifications terminées, cliquez sur « Fermer » en bas à droite.",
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
        <div key={g.id}>
          <GuideBlock guide={g} />
          {g.id === "v-espaces" && (
            <div className="mb-10 grid gap-3.5 md:grid-cols-2">
              <IconCard
                icon={<LayoutGrid />}
                title="Liste des chantiers"
                text="Consultez les chantiers dans un tableau, appliquez des vues personnalisées et ouvrez leur fiche."
              />
              <IconCard
                icon={<Users />}
                title="Liste du personnel"
                text="Consultez les employés et les informations disponibles selon vos droits."
                tone="purple"
              />
              <IconCard
                icon={<Clock3 />}
                title="Rubrique Sociale"
                text="Accédez aux rubriques de paie autorisées pour votre profil."
                tone="orange"
              />
              <IconCard
                icon={<CalendarDays />}
                title="Événements manuels"
                text="Ajoutez ou modifiez les ressources personnalisées créées pour votre entreprise."
                tone="blue"
              />
            </div>
          )}
        </div>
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
  ["+", "Ajouter un événement"],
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
    label: "Événements",
    kicker: "Action principale",
    title: "Événements",
    children: [
      { id: "ajouter-evenement", label: "Ajouter un événement" },
      { id: "actions-evenement", label: "Toutes les actions possibles" },
      ...EVENT_GUIDES.map((g) => ({ id: g.id, label: g.title })),
    ],
    render: () => (
      <>
        {/* Sous-section 1 : Ajouter un événement */}
        <Subsection id="ajouter-evenement" title="Ajouter un événement au planning">
          <div className="mt-4 grid items-start  gap-9 md:grid-cols-2">
            <Screenshot
              src="/manual-assets/planning-add-evenement.png"
              alt="Planning réel utilisé pour ajouter ou gérer un événement"
              caption="Planning réel : cellule, employé et événement"
              wide
            />
            <div>
              <Step id="selection-cellule" number={1} title="Sélectionnez une cellule (facultatif)">
                <p>
                  Cliquez à l’intersection de la ligne de l’employé et de la colonne du jour souhaité.
                  La cellule est alors sélectionnée.
                </p>
              </Step>
              <Step id="recherche-ressource" number={2} title="Ouvrez la recherche">
                <p>
                  Cliquez sur le bouton <strong>+ Ajouter un événement</strong> en haut à droite du planning, ou appuyez simplement sur la touche <strong>+</strong> de votre clavier.
                  La barre de recherche s’affiche.
                </p>
              </Step>
              <Step number={3} title="Placez l’événement dans le planning">
                <p>
                  Tapez le nom ou le code du chantier ou de la rubrique recherchée.
                  Ensuite, selon votre choix :
                </p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>
                    <strong>Si vous avez sélectionné une case :</strong> cliquez sur le <strong>+</strong> à droite du résultat pour l’ajouter directement à cet emplacement.
                  </li>
                  <li>
                    <strong>Sans case sélectionnée :</strong> maintenez le clic sur le résultat, faites-le glisser jusqu’à la ligne de l’employé et au jour souhaité, puis relâchez.
                  </li>
                </ul>
              </Step>
              <Step id="formulaire-evenement" number={4} title="Vérifiez et enregistrez">
                <p>
                  Contrôlez les informations affichées (employé, dates, horaires, image éventuelle et détails propres à l’événement), puis validez l’enregistrement.
                </p>
              </Step>
            </div>
          </div>
        </Subsection>

        {/* Sous-section 2 : Toutes les actions détaillées */}
        <Subsection id="actions-evenement" title="Toutes les actions possibles sur un événement">
          <WarningBanner>
            <strong>Selon vos droits</strong>, certaines actions peuvent être grisées, masquées ou
            désactivées sur la ressource concernée.
          </WarningBanner>
          <div className="grid gap-3.5 md:grid-cols-2">
            <IconCard icon={<Check />} title="Ajouter" text="Ouvre la recherche pour créer un nouvel événement." tone="green" />
            <IconCard icon={<MousePointer2 />} title="Modifier" text="Change les dates, horaires, la personne ou les informations." tone="blue" />
            <IconCard icon={<Clock3 />} title="Déplacer" text="Fait glisser le bloc vers un autre jour ou un autre employé." tone="green" />
            <IconCard icon={<Copy />} title="Copier" text="Mémorise l’événement dans le presse-papier interne." tone="purple" />
            <IconCard icon={<Copy />} title="Coller" text="Dépose l’événement copié dans la case choisie." tone="purple" />
            <IconCard icon={<CalendarDays />} title="Répéter" text="Crée plusieurs occurrences selon un rythme défini." tone="green" />
            <IconCard icon={<Clock3 />} title="Prolonger" text="Ajoute une durée supplémentaire à l’événement." tone="blue" />
            <IconCard icon={<LayoutGrid />} title="Diviser" text="Coupe un événement en deux blocs distincts." tone="orange" />
            <IconCard icon={<Undo2 />} title="Annuler" text="Revient en arrière sur la dernière action effectuée." tone="green" />
            <IconCard icon={<Trash2 />} title="Supprimer" text="Retire l’événement du planning après confirmation." tone="orange" />
          </div>
        </Subsection>

        {/* Sous-section 3 : Guides visuels pas à pas */}
        <div className="mt-10">
          {EVENT_GUIDES.map((g) => (
            <GuideBlock key={g.id} guide={g} />
          ))}
        </div>
      </>
    ),
  },
  ...VIDEO_SECTIONS,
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
    id: "affichage",
    label: "Gestion d'affichage",
    kicker: "Personnalisation",
    title: "Gestion d’affichage",
    children: [
      { id: "affichage-mobile", label: "Affichage mobile des événements" },
      { id: "affichage-pc", label: "Affichage des événements sur PC" },
      { id: "options-affichage", label: "Options d'affichage" },
    ],
    render: () => (
      <>
        <WarningBanner>
          Le principe est identique sur mobile et sur PC : vous disposez des{" "}
          <strong>champs disponibles</strong>, d’un <strong>concepteur d’affichage</strong> et d’un{" "}
          <strong>aperçu du rendu</strong>. Faites glisser un champ puis déposez-le dans le
          concepteur, puis enregistrez vos modifications.
        </WarningBanner>

        {/* 1. Affichage mobile */}
        <Subsection id="affichage-mobile" title="Affichage mobile des événements">
          <p>
            Configurez la façon dont les informations apparaissent sur smartphone. Sur mobile, vous
            disposez d’un <strong>affichage principal</strong> (la carte du rendez-vous) et d’un{" "}
            <strong>affichage secondaire</strong> (la fiche « Détails du rendez-vous »).
          </p>
          <div className="mt-4 grid items-start gap-9 md:grid-cols-2">
            <Screenshot
              src="/manual-assets/affichage-mobile.png" // Vérifiez le nom du fichier dans /manual-assets/
              alt="Écran de configuration de l'affichage mobile des événements"
              caption="Affichage mobile : champs, concepteur et aperçu secondaire"
              wide
            />
            <div>
              <Step number={1} title="Choisissez le type d’affichage">
                <p>Sélectionnez le type concerné (par exemple <strong>Chantier</strong>) dans la liste déroulante.</p>
              </Step>
              <Step number={2} title="Glissez-déposez les champs">
                <p>
                  Dans <strong>Champs disponibles</strong> (champs standards et caractères /
                  séparateurs comme <em>:</em>, <em>/</em> ou <em>-</em>), glissez un élément et
                  déposez-le dans le <strong>Concepteur d’affichage</strong> à l’endroit indiqué par
                  la barre verticale.
                </p>
              </Step>
              <Step number={3} title="Ajustez les lignes et vérifiez l’aperçu">
                <p>
                  Utilisez le bouton <strong>+ Ligne</strong> pour ajouter une ligne, ou la croix{" "}
                  <strong>×</strong> pour en retirer une. Contrôlez le résultat en direct dans{" "}
                  <strong>Aperçu (secondaire)</strong>.
                </p>
              </Step>
              <Step number={4} title="Enregistrez">
                <p>Une fois la mise en page terminée, enregistrez vos modifications puis fermez la fenêtre.</p>
              </Step>
            </div>
          </div>
        </Subsection>

        {/* 2. Affichage PC */}
        <Subsection id="affichage-pc" title="Affichage des événements sur PC">
          <p>
            Personnalisez le contenu affiché sur chaque bloc du planning PC,{" "}
            <strong>par type d’événement</strong> : <strong>chantier</strong>,{" "}
            <strong>rubrique sociale</strong> et <strong>rubrique personnalisée</strong>.
          </p>
          <div className="mt-4 grid items-start gap-9 md:grid-cols-2">
            <Screenshot
              src="/manual-assets/affichage-pc.png" // Vérifiez le nom du fichier dans /manual-assets/
              alt="Écran de configuration de l'affichage des événements sur PC"
              caption="Affichage PC : concepteur et aperçu du rendu calendrier"
              wide
            />
            <div>
              <Step number={1} title="Sélectionnez le type d’événement">
                <p>
                  Dans <strong>Type d’affichage</strong>, choisissez <em>Chantier</em>,{" "}
                  <em>Rubrique sociale</em> ou <em>Rubrique personnalisée</em>.
                </p>
              </Step>
              <Step number={2} title="Composez les lignes par glisser-déposer">
                <p>
                  Faites glisser les champs standards et séparateurs depuis{" "}
                  <strong>Champs disponibles</strong> vers le <strong>Concepteur d’affichage</strong>
                  . (Maximum 2 champs + 1 caractère spécial par ligne, image exclue.)
                </p>
              </Step>
              <Step number={3} title="Vérifiez le rendu et enregistrez">
                <p>
                  Consultez l’<strong>Aperçu du rendu</strong> (Calendrier PC) à droite pour valider
                  la lisibilité, puis enregistrez vos modifications.
                </p>
              </Step>
            </div>
          </div>
        </Subsection>

        {/* 3. Options d'affichage */}
        <Subsection id="options-affichage" title="Options d’affichage">
          <p>
            Cette fenêtre regroupe les réglages visuels généraux du planning :
          </p>
          <div className="mb-5 grid gap-3.5 md:grid-cols-2">
            <IconCard
              icon={<LayoutGrid />}
              title="Apparence par défaut des chantiers"
              text="Définissez les couleurs de fond, de bordure et de texte, puis utilisez « Appliquer à tous les chantiers » si besoin."
            />
            <IconCard
              icon={<Settings />}
              title="Gestion des états"
              text="Créez ou modifiez un état (libellé, couleurs, icône, option « Hachurer l’événement ») puis cliquez sur Enregistrer."
              tone="blue"
            />
            <IconCard
              icon={<CalendarDays />}
              title="Placement de l’étiquette"
              text="Choisissez comment l’étiquette est affichée sur les blocs (ex. : toujours visible sur le bord intérieur)."
              tone="orange"
            />
            <IconCard
              icon={<Users />}
              title="Multi-événements sur la barre personnel"
              text="Réglez l’affichage lorsqu’un employé a plusieurs événements simultanés (ex. : nombre d’événements masqués)."
              tone="purple"
            />
          </div>
          <Screenshot
            src="/manual-assets/options-affichage.png" // Vérifiez le nom du fichier dans /manual-assets/
            alt="Fenêtre Options d'affichage dans Gandara Planning"
            caption="Options d’affichage : apparence par défaut, états et étiquettes"
            wide
          />
        </Subsection>
      </>
    ),
  },
  {
    id: "recherche",
    label: "Rechercher et filtrer",
    kicker: "Retrouver une donnée",
    title: "Rechercher et filtrer",
    children: [
      { id: "barre-recherche", label: "Utiliser la recherche" },
      { id: "vues-tableau", label: "Vues chantiers" },
      { id: "vues-planning", label: "Vues planning" },
    ],
    render: () => (
      <>
        <Subsection id="barre-recherche" title="Utiliser la barre de recherche">
          <p>
            Dans les listes, saisissez un mot entier ou partiel pour retrouver rapidement une
            donnée. La recherche fonctionne sur :
          </p>
          <ul className="mb-4 list-disc space-y-1 pl-5 text-sm leading-relaxed text-[#6c7983]">
            <li>le <strong>code</strong> du chantier ou de la rubrique ;</li>
            <li>l’<strong>identifiant</strong> du chantier ;</li>
            <li>le <strong>nom</strong> du chantier, de la rubrique ou de l’employé.</li>
          </ul>
          <div className="max-w-[520px] rounded-2xl border border-[#e2e6e7] bg-[#fafbfb] p-4">
            <div className="flex h-11 items-center gap-2 rounded-[10px] border border-[#dde3e4] bg-white px-3 text-xs text-[#8e999f]">
              <Search size={16} /> Rechercher un chantier, une rubrique ou un employé…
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
        </Subsection>

        <Subsection id="vues-tableau" title="Vues tableau (chantiers)">
          <p>
            Les filtres sont directement intégrés aux vues. Une vue de tableau vous permet
            d’enregistrer la configuration de votre liste des chantiers :
          </p>
          <div className="mb-5 grid gap-3.5 md:grid-cols-3">
            <IconCard
              icon={<LayoutGrid />}
              title="Colonnes et ordre"
              text="Choisissez les colonnes à afficher dans le tableau et organisez leur ordre selon vos besoins."
            />
            <IconCard
              icon={<Users />}
              title="Publique ou privée"
              text="Définissez si la vue est personnelle (privée) ou partagée avec les autres utilisateurs (publique)."
              tone="blue"
            />
            <IconCard
              icon={<Filter />}
              title="Filtres appliqués"
              text="Filtrez les chantiers affichés selon leur état, le chargé d’affaires et le chef de chantier."
              tone="orange"
            />
          </div>
        </Subsection>

        <Subsection id="vues-planning" title="Vues planning">
          <p>
            Les vues du planning permettent de personnaliser le calendrier pour n’afficher que les
            équipes, les employés et les types d’événements utiles à votre suivi :
          </p>
          <div className="mb-5 grid gap-3.5 md:grid-cols-2">
            <IconCard
              icon={<Users />}
              title="Visibilité et image"
              text="Choisissez si la vue est publique ou privée, et associez-lui une image pour la reconnaître facilement."
              tone="blue"
            />
            <IconCard
              icon={<LayoutGrid />}
              title="Arborescence (1 ou 2 niveaux)"
              text="Organisez l’affichage des lignes par équipe et par pôle, sur un ou deux niveaux."
              tone="purple"
            />
            <IconCard
              icon={<Filter />}
              title="Critères et cibles"
              text="Ciblez les ressources, le service, le pôle, les employés actifs ou inactifs, etc."
              tone="orange"
            />
            <IconCard
              icon={<CalendarDays />}
              title="Types d’événements affichés"
              text="Sélectionnez les événements visibles : chantiers, rubriques sociales et rubriques personnalisées."
              tone="green"
            />
          </div>
          <Screenshot
            src="/manual-assets/view-editor.png"
            alt="Éditeur réel d’une vue de planning"
            caption="Éditeur réel : visibilité, image, arborescence, filtres et types d’événements"
            wide
          />
        </Subsection>
      </>
    ),
  },
  // {
  //   id: "droits",
  //   label: "Droits et niveaux",
  //   kicker: "Administration",
  //   title: "Droits et niveaux d’accès",
  //   children: [
  //     { id: "niveaux-droits", label: "Comprendre les niveaux" },
  //     { id: "droits-modules", label: "Droits par module" },
  //   ],
  //   render: () => (
  //     <>
  //       <Subsection id="niveaux-droits" title="Comprendre les niveaux">
  //         <p>
  //           Chaque droit possède un niveau minimum. L’application affiche ou autorise une action
  //           lorsqu’un utilisateur possède au moins le niveau demandé. Le niveau fonctionne comme une
  //           échelle croissante : un niveau supérieur inclut les capacités des niveaux inférieurs.
  //         </p>
  //       </Subsection>
  //       <div className="grid gap-3 md:grid-cols-2">
  //         <RightsLevelCard badge="1" badgeClass="bg-[#6b7280]" title="Sans niveau / limité" text="Le droit n’est pas disponible ou l’utilisateur ne peut effectuer aucune action sur cette fonctionnalité." />
  //         <RightsLevelCard badge="2" badgeClass="bg-[#2968aa]" title="Accès / consultation" text="Permet d’accéder à une vue ou de consulter les données autorisées. Pour les ressources, il correspond aux droits canView et canAdd associés à l’utilisateur." />
  //         <RightsLevelCard badge="3" badgeClass="bg-[#009580]" title="Modification / administration" text="Permet de créer, modifier, supprimer ou administrer selon la fonction concernée. Ce niveau est celui utilisé pour les boutons d’ajout et de gestion." />
  //         <RightsLevelCard badge="SA" badgeClass="bg-[#422a66]" title="Super administrateur" text="L’identifiant interne -1 obtient automatiquement tous les droits, sans vérification de niveau." />
  //       </div>

  //       <Subsection id="planning-mobile" title="Périmètre du droit 214">
  //         <div className="grid gap-3 md:grid-cols-3">
  //           <RightsLevelCard badge="21" badgeClass="bg-[#2968aa]" title="Son planning uniquement" text="L’utilisateur consulte uniquement les informations de son propre planning." />
  //           <RightsLevelCard badge="22" badgeClass="bg-[#2968aa]" title="Son planning et ses équipes" text="L’utilisateur consulte son planning ainsi que ceux des employés appartenant aux équipes qu’il gère." />
  //           <RightsLevelCard badge="23" badgeClass="bg-[#009580]" title="Tous les plannings" text="L’utilisateur consulte les plannings de toutes les personnes disponibles dans l’application." />
  //         </div>
  //       </Subsection>

  //       <Subsection id="droits-modules" title="Droits par module">
  //         <div className="mb-5 overflow-x-auto rounded-2xl border border-[#e1e7e7]">
  //           <div role="table" aria-label="Liste des droits principaux" className="min-w-[680px]">
  //             <div
  //               role="row"
  //               className="grid min-h-[48px] grid-cols-[70px_190px_1fr_220px] items-center border-b border-[#edf1f1] bg-[#edf7f5] text-[11px] uppercase tracking-wide text-[#36554f]"
  //             >
  //               <b className="px-3 py-2.5">Identifiant</b>
  //               <b className="px-3 py-2.5">Module</b>
  //               <b className="px-3 py-2.5">Accès</b>
  //               <b className="px-3 py-2.5">Niveau typique</b>
  //             </div>
  //             {RIGHTS_ROWS.map(([id, module, access, level]) => (
  //               <div
  //                 key={id}
  //                 role="row"
  //                 className="grid min-h-[48px] grid-cols-[70px_190px_1fr_220px] items-center border-b border-[#edf1f1] text-xs last:border-b-0"
  //               >
  //                 <span className="px-3 py-2.5 font-extrabold text-[#009580]">{id}</span>
  //                 <b className="px-3 py-2.5 text-[#364153]">{module}</b>
  //                 <span className="px-3 py-2.5 text-[#6c7983]">{access}</span>
  //                 <span className="px-3 py-2.5 text-[#6c7983]">{level}</span>
  //               </div>
  //             ))}
  //           </div>
  //         </div>
  //         <WarningBanner>
  //           <strong>Droits propres aux ressources :</strong> chaque chantier, rubrique de paie ou
  //           rubrique personnalisée peut également limiter <strong>la consultation</strong>,{" "}
  //           <strong>l’ajout</strong>, <strong>la modification</strong> et{" "}
  //           <strong>la suppression</strong> utilisateur par utilisateur.
  //         </WarningBanner>
  //       </Subsection>
  //     </>
  //   ),
  // },
  {
    id: "mobile",
    label: "Utiliser sur mobile",
    kicker: "Sur smartphone",
    title: "Utiliser l’application mobile",
    children: [
      { id: "mobile-employe", label: "Choisir un employé" },
      { id: "mobile-calendrier", label: "Naviguer dans le calendrier" },
      { id: "mobile-evenements", label: "Consulter un rendez-vous" },
    ],
    render: () => (
      <div className="grid items-start gap-9 md:grid-cols-2">
        <Screenshot
          src="/manual-assets/planning-mobile.png"
          alt="Planning réel affiché en mode mobile"
          caption="Planning réel en mode mobile"
          framed
        />
        <div>
          <div id="mobile-employe" className="scroll-mt-24">
            <Step number={1} title="Sélectionnez un employé">
              <p>
                Si vous êtes <strong>responsable d’équipe</strong> (ou disposez de droits
                supérieurs), la barre <strong>Employé</strong> apparaît en haut de l’écran. Vous
                pouvez taper un nom dans <strong>Rechercher un employé…</strong> ou dérouler une
                équipe pour afficher le planning de la personne souhaitée.
              </p>
            </Step>
          </div>
          <div id="mobile-calendrier" className="scroll-mt-24">
            <Step number={2} title="Changez de date ou de mois">
              <p>
                Touchez un jour dans le calendrier pour afficher ses événements. Les{" "}
                <strong>points de couleur</strong> sous les dates indiquent la présence de
                rendez-vous.
              </p>
              <p className="mt-2">
                Pour aller plus vite vers un autre mois, touchez l’<strong>icône calendrier</strong>{" "}
                en haut à droite de la carte, utilisez les flèches ou le bouton{" "}
                <strong>Aujourd’hui</strong>. La petite flèche verte en bas du calendrier permet de
                le replier.
              </p>
            </Step>
          </div>
          <div id="mobile-evenements" className="scroll-mt-24">
            <Step number={3} title="Consultez les rendez-vous du jour">
              <p>
                Sous le calendrier, la liste affiche les événements prévus (par exemple en{" "}
                <strong>Journée complète</strong>) ou le message{" "}
                <em>« Aucun rendez-vous ce jour. »</em> si la journée est libre.
              </p>
            </Step>
            <Step number={4} title="Ouvrez les détails d’un chantier">
              <p>
                Pour les <strong>chantiers uniquement</strong>, touchez la carte du rendez-vous
                pour ouvrir la fenêtre <strong>Détails du rendez-vous</strong> en bas de l’écran et
                consulter les informations utiles (comme l’<strong>adresse du chantier</strong> ou
                le <strong>chargé d’affaire</strong>). Les autres types d’événements ne disposent
                pas de fiche détaillée. Touchez la croix <strong>×</strong> pour refermer la
                fenêtre.
              </p>
            </Step>
          </div>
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
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {SHORTCUTS.map(([keys, label]) => (
          <div
            key={keys}
            className="flex min-h-[104px] flex-col items-center justify-center gap-3 rounded-[14px] border border-[#edf0f0] bg-[#f7f9f9]"
          >
            <kbd className="min-w-[82px] rounded-lg border border-b-[3px] border-[#dce2e3] bg-white px-2.5 py-2 text-center font-bold text-[#43515a]">
              {keys}
            </kbd>
            <span className="text-center text-xs text-[#78848b]">{label}</span>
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