export type Trimester = 'Trimestre 1' | 'Trimestre 2' | 'Trimestre 3';

export type Subject =
  | 'Lenguajes'
  | 'Saberes y Pensamiento Científico'
  | 'Ética, Naturaleza y Sociedades'
  | 'De lo Humano y lo Comunitario'
  | 'General';

export type GradingMode = 'completion' | 'grade';

export interface PublicSettings {
  schoolName: string;
  groupName: string;
  cycleName: string;
  activeTrimester: Trimester;
  maxPoints: number;
  gradingMode: GradingMode;
  initialized: boolean;
}

export interface Student {
  docId: string;
  id: number;
  listNumber: number;
  name: string;
}

export interface TaskItem {
  id: string;
  number: number;
  trimester: Trimester;
  date: string;
  subject: Subject;
  title: string;
  description: string;
  grades: Record<string, number>;
}

export interface StudentSummary {
  total: number;
  deliveredCount: number;
  missingTodayCount: number;
  points: number;
  maxPts: number;
}

export interface DuolingoEntry {
  english: number;
  math: number;
  music: number;
  chess: number;
  manga: string;
  mangaCount: number;
}

export type DuolingoRecordsMap = Record<string, DuolingoEntry>;

export interface BackupPayload {
  settings: PublicSettings;
  students: Array<{ id: number; listNumber: number; name: string }>;
  tasks: Array<{
    id: string;
    number: number;
    trimester: Trimester;
    date: string;
    subject: Subject;
    title: string;
    description: string;
  }>;
  records: Record<string, Record<string, number>>;
  duolingo?: DuolingoRecordsMap;
}
