import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  BookOpen,
  Download,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import type { DuolingoEntry, DuolingoRecordsMap, PublicSettings, Student } from '../types';

type SortKey = 'total' | 'english' | 'math' | 'music' | 'chess' | 'manga' | 'list';
type NumericField = 'english' | 'math' | 'music' | 'chess' | 'mangaCount';
type EntryMode = 'add' | 'edit';

interface UndoAction {
  studentId: number;
  studentName: string;
  field: NumericField;
  prevValue: number;
  nextValue: number;
}

interface DuolingoModalProps {
  open: boolean;
  onClose: () => void;
  settings: PublicSettings;
  students: Student[];
  records: DuolingoRecordsMap;
  isAdmin: boolean;
  onUpdateEntry: (studentId: number, patch: Partial<DuolingoEntry>) => void;
  onExportSuccess: (message: string) => void;
}

const EMPTY_ENTRY: DuolingoEntry = {
  english: 0,
  math: 0,
  music: 0,
  chess: 0,
  manga: '',
  mangaCount: 0,
};

interface RankedRow {
  student: Student;
  entry: DuolingoEntry;
  total: number;
  rank: number | null;
}

interface TopLeader {
  studentName: string;
  listNumber: number;
  xp: number;
  tieCount: number;
}

function getEntry(records: DuolingoRecordsMap, studentId: number): DuolingoEntry {
  return records[String(studentId)] || EMPTY_ENTRY;
}

function getTotalXp(entry: DuolingoEntry): number {
  return entry.english + entry.math + entry.music + entry.chess;
}

function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function formatNumber(n: number): string {
  return n.toLocaleString('es-MX');
}

interface XpCellInputProps {
  value: number;
  mode: EntryMode;
  rowIdx: number;
  colIdx: number;
  studentName: string;
  label: string;
  accentFocusClass: string;
  accentTextClass: string;
  flashDelta?: number | null;
  onCommit: (nextValue: number) => void;
  onNavigate: (nextRow: number, nextCol: number, axis: 'vertical' | 'horizontal') => void;
}

const XpCellInput = React.memo(function XpCellInput({
  value,
  mode,
  rowIdx,
  colIdx,
  studentName,
  label,
  accentFocusClass,
  accentTextClass,
  flashDelta,
  onCommit,
  onNavigate,
}: XpCellInputProps) {
  const [draft, setDraft] = useState<string>(mode === 'edit' && value > 0 ? String(value) : '');
  const draftRef = useRef<string>(mode === 'edit' && value > 0 ? String(value) : '');
  const [focused, setFocused] = useState(false);

  const updateDraft = (next: string) => {
    draftRef.current = next;
    setDraft(next);
  };

  useEffect(() => {
    if (!focused) {
      const synced = mode === 'edit' ? (value > 0 ? String(value) : '') : '';
      draftRef.current = synced;
      setDraft(synced);
    }
  }, [value, focused, mode]);

  const commitDraft = () => {
    const trimmed = draftRef.current.trim();

    if (mode === 'add') {
      updateDraft('');
      if (trimmed === '' || trimmed === '+' || trimmed === '-') {
        return;
      }
      const isNegative = trimmed.startsWith('-');
      const digits = trimmed.replace(/[^0-9]/g, '');
      if (!digits) {
        return;
      }
      const amount = Number(digits);
      if (amount === 0) {
        return;
      }
      const delta = isNegative ? -amount : amount;
      const next = Math.max(0, Math.min(999999, value + delta));
      if (next !== value) {
        onCommit(next);
      }
      return;
    }

    // Edit total mode
    if (trimmed === '') {
      updateDraft('');
      if (value !== 0) onCommit(0);
      return;
    }

    if (/^[+-]\d+$/.test(trimmed)) {
      const delta = Number(trimmed);
      const next = Math.max(0, Math.min(999999, value + delta));
      updateDraft(next > 0 ? String(next) : '');
      if (next !== value) onCommit(next);
      return;
    }

    const cleaned = trimmed.replace(/[^0-9]/g, '');
    if (cleaned === '') {
      updateDraft(value > 0 ? String(value) : '');
      return;
    }

    const next = Math.max(0, Math.min(999999, Number(cleaned)));
    updateDraft(next > 0 ? String(next) : '');
    if (next !== value) onCommit(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const isAllSelected =
      input.selectionStart === 0 && input.selectionEnd === input.value.length;

    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      commitDraft();
      onNavigate(rowIdx + (e.shiftKey ? -1 : 1), colIdx, 'vertical');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      commitDraft();
      onNavigate(rowIdx - 1, colIdx, 'vertical');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      commitDraft();
      onNavigate(rowIdx, colIdx + (e.shiftKey ? -1 : 1), 'horizontal');
    } else if (
      e.key === 'ArrowRight' &&
      (isAllSelected || input.selectionEnd === null || input.selectionEnd === input.value.length)
    ) {
      e.preventDefault();
      commitDraft();
      onNavigate(rowIdx, colIdx + 1, 'horizontal');
    } else if (
      e.key === 'ArrowLeft' &&
      (isAllSelected || input.selectionStart === null || input.selectionStart === 0)
    ) {
      e.preventDefault();
      commitDraft();
      onNavigate(rowIdx, colIdx - 1, 'horizontal');
    } else if (e.key === 'Escape') {
      updateDraft(mode === 'edit' ? (value > 0 ? String(value) : '') : '');
      input.blur();
    }
  };

  if (mode === 'add') {
    const showPlusPrefix = !draft.startsWith('-') && !draft.startsWith('+');
    return (
      <div className="flex items-center h-full px-1 gap-1">
        <div
          className="flex flex-col items-end justify-center min-w-[34px] shrink-0 leading-none"
          title={`Acumulado actual: ${formatNumber(value)} XP`}
        >
          <span
            className={`font-numeric tabular-nums text-xs sm:text-[13px] font-extrabold transition-colors ${
              flashDelta
                ? flashDelta > 0
                  ? 'text-[#15803d]'
                  : 'text-[#b91c1c]'
                : value > 0
                  ? accentTextClass
                  : 'text-slate-300'
            }`}
          >
            {formatNumber(value)}
          </span>
          {flashDelta ? (
            <span
              className={`font-numeric tabular-nums text-[9.5px] font-bold leading-none mt-0.5 ${
                flashDelta > 0 ? 'text-[#16a34a]' : 'text-[#dc2626]'
              }`}
            >
              {flashDelta > 0 ? `+${formatNumber(flashDelta)}` : formatNumber(flashDelta)}
            </span>
          ) : null}
        </div>

        <div className="relative flex-1 min-w-[52px] h-[26px]">
          {showPlusPrefix && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-[11px] font-extrabold ${
                draft ? 'text-[#15803d]' : 'text-slate-400'
              }`}
            >
              +
            </span>
          )}
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={draft}
            placeholder="XP"
            data-duo-row={rowIdx}
            data-duo-col={colIdx}
            aria-label={`Sumar ${label} a ${studentName} (actual ${value})`}
            onFocus={(e) => {
              setFocused(true);
              e.currentTarget.select();
            }}
            onBlur={() => {
              setFocused(false);
              commitDraft();
            }}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '' || /^[+-]?\d{0,6}$/.test(val)) {
                updateDraft(val);
              }
            }}
            onKeyDown={handleKeyDown}
            className={`font-numeric tabular-nums w-full h-full ${
              showPlusPrefix ? 'pl-4 pr-1' : 'px-1.5'
            } text-center text-xs font-bold bg-white/85 border border-slate-200 rounded outline-none text-slate-900 placeholder:text-slate-300 placeholder:font-normal hover:border-slate-300 focus:bg-white focus:border-transparent focus:ring-2 ${accentFocusClass}`}
          />
        </div>
      </div>
    );
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={draft}
      placeholder="0"
      data-duo-row={rowIdx}
      data-duo-col={colIdx}
      aria-label={`Editar total de ${label} de ${studentName}`}
      onFocus={(e) => {
        setFocused(true);
        e.currentTarget.select();
      }}
      onBlur={() => {
        setFocused(false);
        commitDraft();
      }}
      onChange={(e) => {
        const val = e.target.value;
        if (val === '' || /^[+-]?\d{0,6}$/.test(val)) {
          updateDraft(val);
        }
      }}
      onKeyDown={handleKeyDown}
      className={`font-numeric tabular-nums w-full h-full px-1.5 text-center text-xs sm:text-[13px] font-bold bg-transparent outline-none placeholder:text-slate-300 placeholder:font-normal focus:bg-white focus:text-slate-900 focus:ring-2 focus:ring-inset ${accentFocusClass} ${
        value > 0 ? 'text-slate-900' : 'text-slate-400'
      }`}
    />
  );
});

interface MangaCellInputProps {
  value: string;
  rowIdx: number;
  colIdx: number;
  studentName: string;
  onCommit: (nextManga: string) => void;
  onNavigate: (nextRow: number, nextCol: number, axis: 'vertical' | 'horizontal') => void;
}

const MangaCellInput = React.memo(function MangaCellInput({
  value,
  rowIdx,
  colIdx,
  studentName,
  onCommit,
  onNavigate,
}: MangaCellInputProps) {
  const [draft, setDraft] = useState<string>(value);
  const draftRef = useRef<string>(value);
  const [focused, setFocused] = useState(false);

  const updateDraft = (next: string) => {
    draftRef.current = next;
    setDraft(next);
  };

  useEffect(() => {
    if (!focused) {
      draftRef.current = value;
      setDraft(value);
    }
  }, [value, focused]);

  const commitDraft = () => {
    const clean = draftRef.current.trim().slice(0, 80);
    updateDraft(clean);
    if (clean !== value) {
      onCommit(clean);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      commitDraft();
      onNavigate(rowIdx + (e.shiftKey ? -1 : 1), colIdx, 'vertical');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      commitDraft();
      onNavigate(rowIdx - 1, colIdx, 'vertical');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      commitDraft();
      onNavigate(rowIdx, colIdx + (e.shiftKey ? -1 : 1), 'horizontal');
    } else if (e.key === 'Escape') {
      updateDraft(value);
      e.currentTarget.blur();
    }
  };

  return (
    <input
      type="text"
      maxLength={80}
      autoComplete="off"
      value={draft}
      placeholder="Manga..."
      data-duo-row={rowIdx}
      data-duo-col={colIdx}
      aria-label={`Lectura de manga de ${studentName}`}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        commitDraft();
      }}
      onChange={(e) => updateDraft(e.target.value)}
      onKeyDown={handleKeyDown}
      className="flex-1 min-w-0 h-full px-1.5 text-left text-xs font-medium text-slate-800 bg-transparent outline-none placeholder:text-slate-300 placeholder:font-normal focus:bg-white focus:ring-2 focus:ring-inset focus:ring-[#ef4444]"
    />
  );
});

export function DuolingoModal({
  open,
  onClose,
  settings,
  students,
  records,
  isAdmin,
  onUpdateEntry,
  onExportSuccess,
}: DuolingoModalProps) {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [sortBy, setSortBy] = useState<SortKey>('total');
  const [entryMode, setEntryMode] = useState<EntryMode>('add');
  const [query, setQuery] = useState('');
  const [undoStack, setUndoStack] = useState<UndoAction[]>([]);
  const [recentFlash, setRecentFlash] = useState<{ key: string; delta: number } | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const active = document.activeElement;
      const isField =
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement;
      if (e.key === 'Escape' && !isField) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const computeLeader = useCallback(
    (picker: (entry: DuolingoEntry) => number): TopLeader | null => {
      let bestXp = 0;
      let leaders: Student[] = [];
      const byList = [...students].sort((a, b) => a.listNumber - b.listNumber);
      for (const st of byList) {
        const xp = picker(getEntry(records, st.id));
        if (xp > bestXp) {
          bestXp = xp;
          leaders = [st];
        } else if (xp > 0 && xp === bestXp) {
          leaders.push(st);
        }
      }
      if (bestXp <= 0 || leaders.length === 0) return null;
      return {
        studentName: leaders[0].name,
        listNumber: leaders[0].listNumber,
        xp: bestXp,
        tieCount: leaders.length - 1,
      };
    },
    [students, records]
  );

  const leaders = useMemo(
    () => ({
      total: computeLeader(getTotalXp),
      english: computeLeader((e) => e.english),
      math: computeLeader((e) => e.math),
      music: computeLeader((e) => e.music),
      chess: computeLeader((e) => e.chess),
      manga: computeLeader((e) => e.mangaCount),
    }),
    [computeLeader]
  );

  const rankedRows = useMemo<RankedRow[]>(() => {
    const base = students.map((student) => {
      const entry = getEntry(records, student.id);
      return {
        student,
        entry,
        total: getTotalXp(entry),
      };
    });

    const getMetric = (row: (typeof base)[number], key: SortKey): number => {
      if (key === 'english') return row.entry.english;
      if (key === 'math') return row.entry.math;
      if (key === 'music') return row.entry.music;
      if (key === 'chess') return row.entry.chess;
      if (key === 'manga') return row.entry.mangaCount;
      return row.total;
    };

    const sorted = [...base].sort((a, b) => {
      if (sortBy === 'list') {
        return a.student.listNumber - b.student.listNumber;
      }
      const diff = getMetric(b, sortBy) - getMetric(a, sortBy);
      if (diff !== 0) return diff;
      if (sortBy !== 'total') {
        const totalDiff = b.total - a.total;
        if (totalDiff !== 0) return totalDiff;
      }
      // Equal score (including 0 initially): preserve list order (#1, #2, #3...)
      return a.student.listNumber - b.student.listNumber;
    });

    let currentRank = 0;
    let prevScore = -1;
    return sorted.map((row, idx) => {
      if (sortBy === 'list') {
        return { ...row, rank: null };
      }
      const score = getMetric(row, sortBy);
      if (score <= 0) {
        return { ...row, rank: null };
      }
      if (score !== prevScore) {
        currentRank = idx + 1;
        prevScore = score;
      }
      return { ...row, rank: currentRank };
    });
  }, [students, records, sortBy]);

  const visibleRows = useMemo(() => {
    const q = normalizeSearch(query.trim());
    if (!q) return rankedRows;
    return rankedRows.filter(
      ({ student, entry }) =>
        String(student.listNumber) === q ||
        `#${student.listNumber}` === q ||
        normalizeSearch(student.name).includes(q) ||
        normalizeSearch(entry.manga).includes(q)
    );
  }, [rankedRows, query]);

  const groupStats = useMemo(() => {
    let totalXp = 0;
    let totalMangaBooks = 0;
    for (const st of students) {
      const e = getEntry(records, st.id);
      totalXp += getTotalXp(e);
      totalMangaBooks += e.mangaCount || 0;
    }
    return { totalXp, totalMangaBooks };
  }, [students, records]);

  const stickyNumW = isMobile ? 34 : 50;
  const stickyNameW = isMobile ? 112 : 170;

  const handleNavigate = useCallback(
    (nextRow: number, nextCol: number, axis: 'vertical' | 'horizontal') => {
      const container = tableScrollRef.current;
      if (!container) return;
      const target = container.querySelector<HTMLInputElement>(
        `input[data-duo-row="${nextRow}"][data-duo-col="${nextCol}"]`
      );
      if (!target) return;

      const prevScrollLeft = container.scrollLeft;
      const prevScrollTop = container.scrollTop;

      target.focus({ preventScroll: true });
      target.select();

      if (container.scrollLeft !== prevScrollLeft) container.scrollLeft = prevScrollLeft;
      if (container.scrollTop !== prevScrollTop) container.scrollTop = prevScrollTop;

      const cell = target.closest('td');
      if (!cell) return;
      const containerRect = container.getBoundingClientRect();
      const cellRect = cell.getBoundingClientRect();

      if (axis === 'vertical') {
        const thead = container.querySelector('thead');
        const stickyTop = thead ? thead.getBoundingClientRect().height : 0;
        const visTop = containerRect.top + stickyTop;
        if (cellRect.top < visTop) {
          container.scrollTop -= visTop - cellRect.top;
        } else if (cellRect.bottom > containerRect.bottom) {
          container.scrollTop += cellRect.bottom - containerRect.bottom;
        }
      } else {
        const stickyLeftOffset = stickyNumW + stickyNameW;
        if (cellRect.left < containerRect.left + stickyLeftOffset) {
          container.scrollLeft -= containerRect.left + stickyLeftOffset - cellRect.left;
        } else if (cellRect.right > containerRect.right) {
          container.scrollLeft += cellRect.right - containerRect.right;
        }
      }
    },
    [stickyNumW, stickyNameW]
  );

  const handleExportCsv = () => {
    const escapeCell = (v: unknown) => {
      const str = String(v ?? '');
      const safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const header = [
      'Posición',
      'No. Lista',
      'Alumno',
      'Lunes: Inglés (XP)',
      'Martes: Matemáticas (XP)',
      'Miércoles: Música (XP)',
      'Jueves: Ajedrez (XP)',
      'Total XP',
      'Viernes: Mangas leídos',
      'Viernes: Manga / Lectura actual',
    ];
    const rows = rankedRows.map((r) => [
      r.rank ?? '—',
      r.student.listNumber,
      r.student.name,
      r.entry.english,
      r.entry.math,
      r.entry.music,
      r.entry.chess,
      r.total,
      r.entry.mangaCount || 0,
      r.entry.manga,
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Ranking_Duolingo_XP_y_Lectura.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onExportSuccess('Ranking Duolingo XP exportado para Excel (.csv).');
  };

  if (!open) return null;

  const leaderCards: Array<{
    key: SortKey;
    label: string;
    dayTag: string;
    accentColor: string;
    activeBg: string;
    unit: 'xp' | 'books';
    leader: TopLeader | null;
  }> = [
    {
      key: 'total',
      label: 'Top 1 General',
      dayTag: 'Más XP',
      accentColor: 'text-[#b45309]',
      activeBg: 'bg-[#fffbeb] ring-1 ring-inset ring-[#f59e0b]',
      unit: 'xp',
      leader: leaders.total,
    },
    {
      key: 'english',
      label: 'Top 1 Inglés',
      dayTag: 'Lunes',
      accentColor: 'text-[#0284c7]',
      activeBg: 'bg-[#f0f9ff] ring-1 ring-inset ring-[#0284c7]',
      unit: 'xp',
      leader: leaders.english,
    },
    {
      key: 'math',
      label: 'Top 1 Mate',
      dayTag: 'Martes',
      accentColor: 'text-[#ea580c]',
      activeBg: 'bg-[#fff7ed] ring-1 ring-inset ring-[#ea580c]',
      unit: 'xp',
      leader: leaders.math,
    },
    {
      key: 'music',
      label: 'Top 1 Música',
      dayTag: 'Miércoles',
      accentColor: 'text-[#9333ea]',
      activeBg: 'bg-[#faf5ff] ring-1 ring-inset ring-[#9333ea]',
      unit: 'xp',
      leader: leaders.music,
    },
    {
      key: 'chess',
      label: 'Top 1 Ajedrez',
      dayTag: 'Jueves',
      accentColor: 'text-[#3f8f00]',
      activeBg: 'bg-[#f7fee7] ring-1 ring-inset ring-[#58cc02]',
      unit: 'xp',
      leader: leaders.chess,
    },
    {
      key: 'manga',
      label: 'Top 1 Mangas',
      dayTag: 'Viernes',
      accentColor: 'text-[#dc2626]',
      activeBg: 'bg-[#fef2f2] ring-1 ring-inset ring-[#dc2626]',
      unit: 'books',
      leader: leaders.manga,
    },
  ];

  const sortTabs: Array<{ key: SortKey; label: string }> = [
    { key: 'total', label: 'Ranking' },
    { key: 'english', label: 'Inglés' },
    { key: 'math', label: 'Mate' },
    { key: 'music', label: 'Música' },
    { key: 'chess', label: 'Ajedrez' },
    { key: 'manga', label: 'Mangas' },
    { key: 'list', label: 'Lista' },
  ];

  const triggerFlash = (studentId: number, field: NumericField, delta: number) => {
    if (delta === 0) return;
    setRecentFlash({ key: `${studentId}_${field}`, delta });
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setRecentFlash(null);
    }, 1400);
  };

  const handleXpUpdate = (
    student: Student,
    field: NumericField,
    prevVal: number,
    nextVal: number
  ) => {
    if (nextVal === prevVal) return;
    onUpdateEntry(student.id, { [field]: nextVal });
    setUndoStack((prev) => [
      ...prev.slice(-24),
      {
        studentId: student.id,
        studentName: student.name,
        field,
        prevValue: prevVal,
        nextValue: nextVal,
      },
    ]);
    triggerFlash(student.id, field, nextVal - prevVal);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    onUpdateEntry(last.studentId, { [last.field]: last.prevValue });
    triggerFlash(last.studentId, last.field, last.prevValue - last.nextValue);
  };

  const lastUndoAction = undoStack.length > 0 ? undoStack[undoStack.length - 1] : null;
  const useAddLayout = isAdmin && entryMode === 'add';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-0 sm:p-2.5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Pasaporte Duolingo y Lectura — ${settings.groupName}`}
    >
      <div
        className="bg-white rounded-none sm:rounded-xl w-full max-w-7xl h-[100dvh] sm:h-[96dvh] flex flex-col overflow-hidden shadow-2xl border-0 sm:border sm:border-slate-200 border-t-4 border-t-[#58cc02]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile-Only Compact Top Bar (Title + Actions + Close) */}
        <div className="md:hidden shrink-0 flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white border-b border-slate-200">
          <div className="flex items-center gap-1.5 min-w-0">
            <Trophy className="w-4 h-4 text-[#58cc02] shrink-0" />
            <span className="font-display text-xs font-extrabold text-slate-900 truncate">
              Duolingo XP
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isAdmin && (
              <>
                <div
                  className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-md"
                  role="group"
                  aria-label="Modo de captura de XP"
                >
                  <button
                    type="button"
                    onClick={() => setEntryMode('add')}
                    className={`inline-flex items-center gap-0.5 px-2 py-0.5 text-[11px] font-bold rounded transition-colors cursor-pointer ${
                      entryMode === 'add'
                        ? 'bg-[#58cc02] text-white shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    <Plus className="w-3 h-3 stroke-[2.75]" />
                    Sumar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryMode('edit')}
                    className={`inline-flex items-center gap-0.5 px-2 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                      entryMode === 'edit'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    <Pencil className="w-2.5 h-2.5" />
                    Editar
                  </button>
                </div>

                {lastUndoAction && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    aria-label="Deshacer último cambio"
                    title={`Deshacer cambio en ${lastUndoAction.studentName}`}
                    className="p-1.5 text-[#92400e] bg-[#fef3c7] border border-[#fcd34d] rounded-md cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              aria-label="Exportar a Excel"
              title="Exportar a Excel (.csv)"
              className="p-1.5 text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar Pasaporte Duolingo"
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Row 1: Compact Top 1 Champions Strip (Single horizontal scroll row on mobile, 6-across grid + Close on desktop) */}
        <div className="shrink-0 flex items-stretch border-b border-slate-200 bg-slate-50/80">
          <div className="flex-1 min-w-0 flex overflow-x-auto md:grid md:grid-cols-6 divide-x divide-slate-200">
            {leaderCards.map((item) => {
              const isSelected = sortBy === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSortBy(item.key)}
                  title={`Ordenar por ${item.label} (${item.dayTag})`}
                  className={`text-left px-2 py-1.5 transition-colors cursor-pointer min-w-[120px] shrink-0 md:min-w-0 md:shrink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1d4ed8] ${
                    isSelected ? item.activeBg : 'hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold leading-tight">
                    <span className={`truncate flex items-center gap-1 ${item.accentColor}`}>
                      {item.key === 'total' && <Trophy className="w-3 h-3 shrink-0" />}
                      {item.key === 'manga' && <BookOpen className="w-3 h-3 shrink-0" />}
                      {item.label}
                    </span>
                    {item.leader ? (
                      <span className={`font-numeric tabular-nums text-[10.5px] font-extrabold shrink-0 ${item.accentColor}`}>
                        {item.unit === 'books'
                          ? `${formatNumber(item.leader.xp)} ${item.leader.xp === 1 ? 'lib.' : 'libs.'}`
                          : `${formatNumber(item.leader.xp)} XP`}
                      </span>
                    ) : null}
                  </div>
                  {item.leader ? (
                    <div className="mt-0.5 flex items-center justify-between gap-1 leading-tight">
                      <span className="font-display text-[11.5px] font-bold text-slate-900 truncate">
                        {item.leader.studentName}
                      </span>
                      {item.leader.tieCount > 0 && (
                        <span className="text-[9.5px] text-slate-500 shrink-0">
                          +{item.leader.tieCount}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="mt-0.5 text-[11px] text-slate-400 font-medium truncate leading-tight">
                      {item.unit === 'books' ? 'Sin libros' : 'Sin puntos'}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Pasaporte Duolingo"
            title="Cerrar"
            className="hidden md:flex shrink-0 w-10 items-center justify-center border-l border-slate-200 bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Row 2: Compact Single-Line Controls Bar (Search + Dropdown on mobile; Search + Tabs + Actions on desktop) */}
        <div className="shrink-0 bg-white border-b border-slate-200 px-2.5 py-1.5 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <div className="relative flex-1 md:flex-initial md:w-44 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && isAdmin && visibleRows.length > 0) {
                    e.preventDefault();
                    handleNavigate(0, 0, 'horizontal');
                  } else if (e.key === 'Escape' && query) {
                    e.preventDefault();
                    setQuery('');
                  }
                }}
                placeholder="Buscar alumno..."
                autoComplete="off"
                aria-label="Buscar alumno o manga"
                className={`w-full pl-7 ${
                  query ? 'pr-6' : 'pr-2'
                } py-1 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#58cc02] focus:ring-2 focus:ring-[#ecfccb]`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                  aria-label="Borrar búsqueda"
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Mobile Sort Select (Zero clipping) */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Ordenar lista por"
              className="md:hidden shrink-0 px-2 py-1 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:border-[#58cc02]"
            >
              {sortTabs.map((tab) => (
                <option key={tab.key} value={tab.key}>
                  Orden: {tab.label}
                </option>
              ))}
            </select>

            {/* Desktop Sort Tabs */}
            <div className="hidden md:flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
              {sortTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setSortBy(tab.key)}
                  className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sortBy === tab.key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Desktop Action Controls */}
          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            {isAdmin && (
              <>
                <div
                  className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-md"
                  role="group"
                  aria-label="Modo de captura de XP"
                >
                  <button
                    type="button"
                    onClick={() => setEntryMode('add')}
                    title="Escribe los puntos nuevos del día o la semana para sumarlos sin borrar el acumulado"
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded transition-colors whitespace-nowrap cursor-pointer ${
                      entryMode === 'add'
                        ? 'bg-[#58cc02] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Plus className="w-3 h-3 stroke-[2.75]" />
                    Sumar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryMode('edit')}
                    title="Reemplaza o corrige el puntaje total acumulado de un alumno"
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                      entryMode === 'edit'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Pencil className="w-3 h-3" />
                    Editar
                  </button>
                </div>

                {lastUndoAction && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    title={`Deshacer cambio en ${lastUndoAction.studentName}`}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#92400e] bg-[#fef3c7] border border-[#fcd34d] rounded-md hover:bg-[#fde68a] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Deshacer
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              title="Exportar ranking a Excel (.csv)"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              Excel
            </button>
          </div>
        </div>

        {/* Ranking Table */}
        <div ref={tableScrollRef} className="flex-1 overflow-auto sheet-scroll bg-white relative">
          <table
            className={`w-full ${
              isMobile
                ? useAddLayout
                  ? 'min-w-[746px]'
                  : 'min-w-[646px]'
                : useAddLayout
                  ? 'min-w-[820px]'
                  : 'min-w-[760px]'
            } table-fixed border-separate border-spacing-0`}
          >
            <colgroup>
              <col style={{ width: `${stickyNumW}px` }} />
              <col style={{ width: `${stickyNameW}px` }} />
              <col />
              <col />
              <col />
              <col />
              <col />
            </colgroup>

            <thead>
              <tr>
                <th className="sticky top-0 left-0 z-30 bg-[#1e293b] text-white border-r border-b-2 border-slate-700 py-2 px-0.5 text-center font-display text-[10.5px] sm:text-[11px] font-bold">
                  {sortBy === 'list' ? '#' : 'Pos.'}
                </th>
                <th
                  style={{ left: `${stickyNumW}px` }}
                  className="sticky top-0 z-30 bg-[#1e293b] text-white border-r-2 border-b-2 border-slate-700 shadow-[2px_0_6px_rgba(15,23,42,0.12)] py-2 px-2 text-left font-display text-xs font-bold"
                >
                  Alumno
                </th>
                <th className="sticky top-0 z-20 bg-[#0284c7] text-white border-r border-b-2 border-[#0369a1] p-0">
                  <button
                    type="button"
                    onClick={() => setSortBy('english')}
                    className="w-full h-full px-2 py-1.5 flex flex-col items-center justify-center hover:bg-black/10 transition-colors cursor-pointer"
                  >
                    <span className="text-[9.5px] font-bold tracking-wide text-white/90 uppercase leading-none">
                      Lunes
                    </span>
                    <span className="font-display text-xs font-extrabold leading-tight flex items-center gap-0.5 mt-0.5">
                      Inglés (XP)
                      {sortBy === 'english' && <ArrowDown className="w-3 h-3 shrink-0" />}
                    </span>
                  </button>
                </th>
                <th className="sticky top-0 z-20 bg-[#ea580c] text-white border-r border-b-2 border-[#c2410c] p-0">
                  <button
                    type="button"
                    onClick={() => setSortBy('math')}
                    className="w-full h-full px-2 py-1.5 flex flex-col items-center justify-center hover:bg-black/10 transition-colors cursor-pointer"
                  >
                    <span className="text-[9.5px] font-bold tracking-wide text-white/90 uppercase leading-none">
                      Martes
                    </span>
                    <span className="font-display text-xs font-extrabold leading-tight flex items-center gap-0.5 mt-0.5">
                      Mate (XP)
                      {sortBy === 'math' && <ArrowDown className="w-3 h-3 shrink-0" />}
                    </span>
                  </button>
                </th>
                <th className="sticky top-0 z-20 bg-[#9333ea] text-white border-r border-b-2 border-[#7e22ce] p-0">
                  <button
                    type="button"
                    onClick={() => setSortBy('music')}
                    className="w-full h-full px-2 py-1.5 flex flex-col items-center justify-center hover:bg-black/10 transition-colors cursor-pointer"
                  >
                    <span className="text-[9.5px] font-bold tracking-wide text-white/90 uppercase leading-none">
                      Miércoles
                    </span>
                    <span className="font-display text-xs font-extrabold leading-tight flex items-center gap-0.5 mt-0.5">
                      Música (XP)
                      {sortBy === 'music' && <ArrowDown className="w-3 h-3 shrink-0" />}
                    </span>
                  </button>
                </th>
                <th className="sticky top-0 z-20 bg-[#46a302] text-white border-r border-b-2 border-[#398502] p-0">
                  <button
                    type="button"
                    onClick={() => setSortBy('chess')}
                    className="w-full h-full px-2 py-1.5 flex flex-col items-center justify-center hover:bg-black/10 transition-colors cursor-pointer"
                  >
                    <span className="text-[9.5px] font-bold tracking-wide text-white/90 uppercase leading-none">
                      Jueves
                    </span>
                    <span className="font-display text-xs font-extrabold leading-tight flex items-center gap-0.5 mt-0.5">
                      Ajedrez (XP)
                      {sortBy === 'chess' && <ArrowDown className="w-3 h-3 shrink-0" />}
                    </span>
                  </button>
                </th>
                <th className="sticky top-0 z-20 bg-[#dc2626] text-white border-b-2 border-[#b91c1c] p-0">
                  <button
                    type="button"
                    onClick={() => setSortBy('manga')}
                    className="w-full h-full px-2 py-1.5 flex flex-col items-center justify-center hover:bg-black/10 transition-colors cursor-pointer"
                  >
                    <span className="text-[9.5px] font-bold tracking-wide text-white/90 uppercase leading-none">
                      Viernes · Libros
                    </span>
                    <span className="font-display text-xs font-extrabold leading-tight flex items-center gap-1 mt-0.5 whitespace-nowrap">
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      Mangas
                      {sortBy === 'manga' && <ArrowDown className="w-3 h-3 shrink-0" />}
                    </span>
                  </button>
                </th>
              </tr>
            </thead>

            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-sm text-slate-500">
                    {query.trim()
                      ? `No se encontraron resultados para “${query}”.`
                      : 'No hay alumnos registrados en el grupo.'}
                  </td>
                </tr>
              ) : (
                visibleRows.map(({ student, entry, total, rank }, rowIdx) => {
                  const isFirst = rank === 1;
                  const isSecond = rank === 2;
                  const isThird = rank === 3;

                  const rankCellClass = isFirst
                    ? 'bg-[#fef3c7] text-[#92400e]'
                    : isSecond
                      ? 'bg-slate-200 text-slate-800'
                      : isThird
                        ? 'bg-[#ffedd5] text-[#9a3412]'
                        : 'bg-white text-slate-500';

                  return (
                    <tr key={student.docId} className="group h-9">
                      {/* Rank / List # */}
                      <td
                        className={`sticky left-0 z-10 border-r border-b border-slate-200 text-center font-numeric tabular-nums text-xs font-bold transition-colors group-hover:bg-[#eff6ff] group-hover:text-[#1e3a8a] ${rankCellClass}`}
                      >
                        {rank !== null ? `${rank}°` : `#${student.listNumber}`}
                      </td>

                      {/* Student Name */}
                      <td
                        style={{ left: `${stickyNumW}px` }}
                        className="sticky z-10 bg-white group-hover:bg-[#eff6ff] border-r-2 border-b border-r-slate-300 border-b-slate-200 shadow-[2px_0_6px_rgba(15,23,42,0.04)] px-1.5 sm:px-2 overflow-hidden transition-colors"
                      >
                        <div className="flex items-center justify-between gap-1 min-w-0">
                          <span
                            className="font-semibold text-[11.5px] sm:text-[13px] text-slate-900 group-hover:text-[#1e3a8a] truncate"
                            title={`#${student.listNumber} ${student.name}${total > 0 ? ` — Total: ${formatNumber(total)} XP` : ''}`}
                          >
                            {student.name}
                          </span>
                          {total > 0 && (
                            <span
                              className={`hidden sm:inline font-numeric tabular-nums text-[10px] font-bold shrink-0 ${
                                isFirst ? 'text-[#b45309]' : 'text-slate-500'
                              }`}
                            >
                              {formatNumber(total)} XP
                            </span>
                          )}
                        </div>
                      </td>

                      {/* LUNES: Inglés */}
                      <td
                        className={`border-r border-b border-slate-200 p-0 align-middle transition-colors ${
                          entry.english > 0 ? 'bg-[#f0f9ff]/70' : 'bg-white'
                        } group-hover:bg-[#e0f2fe]/60`}
                      >
                        {isAdmin ? (
                          <XpCellInput
                            value={entry.english}
                            mode={entryMode}
                            rowIdx={rowIdx}
                            colIdx={0}
                            studentName={student.name}
                            label="Inglés XP"
                            accentFocusClass="focus:ring-[#0284c7]"
                            accentTextClass="text-[#0369a1]"
                            flashDelta={
                              recentFlash?.key === `${student.id}_english` ? recentFlash.delta : null
                            }
                            onCommit={(v) => handleXpUpdate(student, 'english', entry.english, v)}
                            onNavigate={handleNavigate}
                          />
                        ) : (
                          <div
                            className={`font-numeric tabular-nums text-center text-xs sm:text-[13px] font-bold ${
                              entry.english > 0 ? 'text-[#0369a1]' : 'text-slate-300'
                            }`}
                          >
                            {entry.english > 0 ? formatNumber(entry.english) : '0'}
                          </div>
                        )}
                      </td>

                      {/* MARTES: Matemáticas */}
                      <td
                        className={`border-r border-b border-slate-200 p-0 align-middle transition-colors ${
                          entry.math > 0 ? 'bg-[#fff7ed]/80' : 'bg-white'
                        } group-hover:bg-[#ffedd5]/60`}
                      >
                        {isAdmin ? (
                          <XpCellInput
                            value={entry.math}
                            mode={entryMode}
                            rowIdx={rowIdx}
                            colIdx={1}
                            studentName={student.name}
                            label="Matemáticas XP"
                            accentFocusClass="focus:ring-[#ea580c]"
                            accentTextClass="text-[#c2410c]"
                            flashDelta={
                              recentFlash?.key === `${student.id}_math` ? recentFlash.delta : null
                            }
                            onCommit={(v) => handleXpUpdate(student, 'math', entry.math, v)}
                            onNavigate={handleNavigate}
                          />
                        ) : (
                          <div
                            className={`font-numeric tabular-nums text-center text-xs sm:text-[13px] font-bold ${
                              entry.math > 0 ? 'text-[#c2410c]' : 'text-slate-300'
                            }`}
                          >
                            {entry.math > 0 ? formatNumber(entry.math) : '0'}
                          </div>
                        )}
                      </td>

                      {/* MIÉRCOLES: Música */}
                      <td
                        className={`border-r border-b border-slate-200 p-0 align-middle transition-colors ${
                          entry.music > 0 ? 'bg-[#faf5ff]/80' : 'bg-white'
                        } group-hover:bg-[#f3e8ff]/70`}
                      >
                        {isAdmin ? (
                          <XpCellInput
                            value={entry.music}
                            mode={entryMode}
                            rowIdx={rowIdx}
                            colIdx={2}
                            studentName={student.name}
                            label="Música XP"
                            accentFocusClass="focus:ring-[#9333ea]"
                            accentTextClass="text-[#7e22ce]"
                            flashDelta={
                              recentFlash?.key === `${student.id}_music` ? recentFlash.delta : null
                            }
                            onCommit={(v) => handleXpUpdate(student, 'music', entry.music, v)}
                            onNavigate={handleNavigate}
                          />
                        ) : (
                          <div
                            className={`font-numeric tabular-nums text-center text-xs sm:text-[13px] font-bold ${
                              entry.music > 0 ? 'text-[#7e22ce]' : 'text-slate-300'
                            }`}
                          >
                            {entry.music > 0 ? formatNumber(entry.music) : '0'}
                          </div>
                        )}
                      </td>

                      {/* JUEVES: Ajedrez */}
                      <td
                        className={`border-r border-b border-slate-200 p-0 align-middle transition-colors ${
                          entry.chess > 0 ? 'bg-[#f7fee7]/90' : 'bg-white'
                        } group-hover:bg-[#ecfccb]/70`}
                      >
                        {isAdmin ? (
                          <XpCellInput
                            value={entry.chess}
                            mode={entryMode}
                            rowIdx={rowIdx}
                            colIdx={3}
                            studentName={student.name}
                            label="Ajedrez XP"
                            accentFocusClass="focus:ring-[#58cc02]"
                            accentTextClass="text-[#3f8f00]"
                            flashDelta={
                              recentFlash?.key === `${student.id}_chess` ? recentFlash.delta : null
                            }
                            onCommit={(v) => handleXpUpdate(student, 'chess', entry.chess, v)}
                            onNavigate={handleNavigate}
                          />
                        ) : (
                          <div
                            className={`font-numeric tabular-nums text-center text-xs sm:text-[13px] font-bold ${
                              entry.chess > 0 ? 'text-[#3f8f00]' : 'text-slate-300'
                            }`}
                          >
                            {entry.chess > 0 ? formatNumber(entry.chess) : '0'}
                          </div>
                        )}
                      </td>

                      {/* VIERNES: Manga / Lectura + Conteo de libros leídos */}
                      <td
                        className={`border-b border-slate-200 p-0 align-middle transition-colors ${
                          entry.mangaCount > 0 || entry.manga ? 'bg-[#fef2f2]/70' : 'bg-white'
                        } group-hover:bg-[#fee2e2]/50`}
                      >
                        {isAdmin ? (
                          <div className="flex items-center h-full gap-1 pl-1.5 pr-1">
                            <div
                              className="inline-flex items-center gap-0.5 shrink-0"
                              title={`Libros de manga leídos por ${student.name}: ${entry.mangaCount}`}
                            >
                              <button
                                type="button"
                                disabled={entry.mangaCount <= 0}
                                onClick={() =>
                                  handleXpUpdate(
                                    student,
                                    'mangaCount',
                                    entry.mangaCount,
                                    Math.max(0, entry.mangaCount - 1)
                                  )
                                }
                                aria-label={`Restar un manga leído a ${student.name}`}
                                className="w-5 h-6 inline-flex items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:text-[#dc2626] hover:border-[#fca5a5] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                              >
                                <Minus className="w-2.5 h-2.5 stroke-[2.75]" />
                              </button>
                              <span
                                className={`font-numeric tabular-nums min-w-[20px] text-center text-xs font-extrabold transition-colors ${
                                  recentFlash?.key === `${student.id}_mangaCount`
                                    ? recentFlash.delta > 0
                                      ? 'text-[#15803d]'
                                      : 'text-[#b91c1c]'
                                    : entry.mangaCount > 0
                                      ? 'text-[#dc2626]'
                                      : 'text-slate-400'
                                }`}
                              >
                                {entry.mangaCount}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleXpUpdate(
                                    student,
                                    'mangaCount',
                                    entry.mangaCount,
                                    Math.min(999, entry.mangaCount + 1)
                                  )
                                }
                                aria-label={`Sumar un manga leído a ${student.name}`}
                                title="Sumar 1 libro leído"
                                className="w-5 h-6 inline-flex items-center justify-center rounded border border-[#fca5a5] bg-[#fef2f2] text-[#dc2626] hover:bg-[#fee2e2] cursor-pointer transition-colors"
                              >
                                <Plus className="w-2.5 h-2.5 stroke-[2.75]" />
                              </button>
                            </div>
                            <MangaCellInput
                              value={entry.manga}
                              rowIdx={rowIdx}
                              colIdx={4}
                              studentName={student.name}
                              onCommit={(nextManga) => onUpdateEntry(student.id, { manga: nextManga })}
                              onNavigate={handleNavigate}
                            />
                          </div>
                        ) : (
                          <div className="px-2 flex items-center justify-between gap-1.5 text-xs min-w-0">
                            <span
                              className={`font-numeric tabular-nums font-bold shrink-0 ${
                                entry.mangaCount > 0 ? 'text-[#dc2626]' : 'text-slate-300'
                              }`}
                            >
                              {entry.mangaCount > 0
                                ? `${entry.mangaCount} ${entry.mangaCount === 1 ? 'libro' : 'libros'}`
                                : '0 libros'}
                            </span>
                            {entry.manga ? (
                              <span
                                className="font-medium text-slate-700 truncate text-right"
                                title={entry.manga}
                              >
                                {entry.manga}
                              </span>
                            ) : null}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Passport Summary Bar */}
        <div className="shrink-0 bg-[#fefce8] border-t border-[#fde047] px-2.5 sm:px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-700">
          <div className="hidden sm:flex items-center gap-1.5 font-semibold text-[#854d0e] min-w-0">
            <Star className="w-3.5 h-3.5 text-[#f59e0b] fill-[#f59e0b] shrink-0" />
            <span className="truncate">
              {isAdmin
                ? entryMode === 'add'
                  ? 'Modo Sumar: escribe XP en (+) y pulsa Enter · Usa −/+ en Viernes para mangas leídos'
                  : 'Modo Editar: corrige el total exacto · Usa −/+ en Viernes para mangas leídos'
                : `Pasaporte Duolingo · ${settings.groupName} · ¡Suma puntos de lunes a viernes!`}
            </span>
          </div>
          <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-2 font-numeric tabular-nums font-bold text-slate-800">
            <span className="inline-flex items-center gap-1">
              <Star className="sm:hidden w-3.5 h-3.5 text-[#f59e0b] fill-[#f59e0b] shrink-0" />
              Total: {formatNumber(groupStats.totalXp)} XP
            </span>
            <span className="hidden sm:inline text-slate-400" aria-hidden="true">
              ·
            </span>
            <span>
              Mangas: {formatNumber(groupStats.totalMangaBooks)}{' '}
              {groupStats.totalMangaBooks === 1 ? 'libro' : 'libros'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
