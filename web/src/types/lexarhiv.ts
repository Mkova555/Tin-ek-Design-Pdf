export type LexRoute = 'overview' | 'archive' | 'planner' | 'cases' | 'studio';

export type ArchiveItemType = 'DOCUMENT' | 'DOPIS' | 'IMAGE' | 'VIDEO';

export type PriorityLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export type ContactCategory = 'STRANKA' | 'SUD' | 'ODVJETNIK' | 'INSTITUCIJA' | 'OSTALO';

export type CaseOutcome =
  | 'USPJESNO_RIJESENO'
  | 'NAGODBA'
  | 'PRAVOMOCNA_PRESUDA'
  | 'OBUSTAVLJENO';

export const ARCHIVE_TYPE_LABELS: Record<ArchiveItemType, string> = {
  DOCUMENT: 'Dokument',
  DOPIS: 'Dopis',
  IMAGE: 'Slika',
  VIDEO: 'Video'
};

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  HIGH: 'Hitno',
  MEDIUM: 'Srednje',
  LOW: 'Nisko'
};

export const CONTACT_CATEGORY_LABELS: Record<ContactCategory, string> = {
  STRANKA: 'Stranka',
  SUD: 'Sud',
  ODVJETNIK: 'Odvjetnik / Bilježnik',
  INSTITUCIJA: 'Institucija',
  OSTALO: 'Ostalo'
};

export const CASE_OUTCOME_LABELS: Record<CaseOutcome, string> = {
  USPJESNO_RIJESENO: 'Uspješno riješeno',
  NAGODBA: 'Nagodba',
  PRAVOMOCNA_PRESUDA: 'Pravomoćna presuda',
  OBUSTAVLJENO: 'Obustavljen postupak'
};

export interface ArchiveItem {
  id: string;
  title: string;
  rubrika: string;
  itemType: ArchiveItemType;
  docDateEpochMs: number;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  encrypted: boolean;
  sha256: string;
  blobId: string;
  textContent: string;
  recipientName: string;
  caseNumber: string;
  notes: string;
  updatedAtMs: number;
}

export interface DeadlineItem {
  id: string;
  title: string;
  caseNumber: string;
  authority: string;
  rubrika: string;
  dueDateEpochMs: number;
  priority: PriorityLevel;
  completed: boolean;
  notes: string;
  updatedAtMs: number;
}

export interface CheckStep {
  text: string;
  done: boolean;
}

export interface PlannerTask {
  id: string;
  title: string;
  description: string;
  rubrika: string;
  priority: PriorityLevel;
  dueDateEpochMs: number;
  completed: boolean;
  checks: CheckStep[];
  updatedAtMs: number;
}

export interface DirectoryContact {
  id: string;
  name: string;
  category: ContactCategory;
  address: string;
  phone: string;
  email: string;
  referenceNumber: string;
  notes: string;
  updatedAtMs: number;
}

export interface ResolvedCase {
  id: string;
  title: string;
  caseNumber: string;
  disputeType: string;
  court: string;
  opposingParty: string;
  outcome: CaseOutcome;
  awardedAmount: string;
  resolvedDateEpochMs: number;
  legalSummary: string;
  rubrika: string;
  updatedAtMs: number;
}

export interface DopisTemplate {
  id: string;
  title: string;
  rubrika: string;
  subject: string;
  body: string;
}

export type CropAspectPresetId = 'ORIGINAL' | 'SQUARE' | 'FOUR_THREE' | 'A4_DOC' | 'SIXTEEN_NINE';

export interface CropAspectPreset {
  id: CropAspectPresetId;
  labelHr: string;
  ratio: number | null;
}

export const CROP_ASPECT_PRESETS: CropAspectPreset[] = [
  { id: 'ORIGINAL', labelHr: 'Izvorno', ratio: null },
  { id: 'SQUARE', labelHr: '1:1', ratio: 1 },
  { id: 'FOUR_THREE', labelHr: '4:3', ratio: 4 / 3 },
  { id: 'A4_DOC', labelHr: 'A4 Dokument', ratio: 210 / 297 },
  { id: 'SIXTEEN_NINE', labelHr: '16:9', ratio: 16 / 9 }
];

export interface NormalizedStroke {
  points: Array<{ x: number; y: number }>;
  color: string;
  strokeWidthRatio: number;
  isRedactionRect: boolean;
}

export interface ImageEditConfig {
  rotationDegrees: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
  cropPreset: CropAspectPresetId;
  brightness: number; // -80..80
  contrast: number; // 0.5..2.0
  saturation: number; // 0..2.0
  documentScanBw: boolean;
}

export const LEX_DEFAULTS = {
  defaultRubrike: [
    'Dopisi',
    'Sudski spisi',
    'Ugovori',
    'Slike i video',
    'Računi',
    'Punomoći',
    'Ostalo'
  ],
  disputeTypes: [
    'Građanski spor',
    'Radni spor',
    'Trgovački spor',
    'Naknada štete',
    'Ovrha',
    'Upravni spor',
    'Obiteljsko pravo'
  ],
  dopisTemplates: [
    {
      id: 'opomena',
      title: 'Opomena pred tužbu',
      rubrika: 'Dopisi',
      subject: 'OPOMENA PRED TUŽBU',
      body: `Poštovani,\n\novim putem Vas pozivamo da u roku od 8 dana od primitka ovog dopisa podmirite dospjelo potraživanje.\n\nUkoliko u ostavljenom roku ne postupite po ovom pozivu, bit ćemo prisiljeni pokrenuti odgovarajući postupak.\n\nS poštovanjem,`
    },
    {
      id: 'odgovor_tuzba',
      title: 'Odgovor na tužbu',
      rubrika: 'Sudski spisi',
      subject: 'ODGOVOR NA TUŽBU',
      body: `NASLOVNOM SUDU\n\nU predmetu br. [BROJ PREDMETA], u zakonskom roku podnosimo odgovor na tužbu.\n\n1. Osporen je osnov i visina tužbenog zahtjeva.\n2. Predlažemo uvid u priložene dokaze.\n\nS poštovanjem,`
    },
    {
      id: 'prigovor',
      title: 'Prigovor',
      rubrika: 'Sudski spisi',
      subject: 'PRIGOVOR na rješenje',
      body: `NASLOVNOM TIJELU / SUDU\n\nProtiv zaprimljenog rješenja podnosimo pravovremeni prigovor.\n\nObrazloženje:\n[UPIŠITE RAZLOGE PRIGOVORA]\n\nS poštovanjem,`
    },
    {
      id: 'zahtjev',
      title: 'Zahtjev',
      rubrika: 'Dopisi',
      subject: 'ZAHTJEV za dostavu dokumentacije',
      body: `Poštovani,\n\nmolimo da nam u najkraćem roku dostavite traženu dokumentaciju za našu evidenciju.\n\nZahvaljujemo.\nS poštovanjem,`
    },
    {
      id: 'prazan',
      title: 'Prazan dopis',
      rubrika: 'Dopisi',
      subject: 'Službeni dopis',
      body: `Poštovani,\n\n\n\nS poštovanjem,`
    }
  ] as DopisTemplate[]
};
