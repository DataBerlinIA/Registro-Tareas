import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import type { GradingMode, Student, TaskItem } from '../types';
import {
  calcStudentSummary,
  formatShortDate,
  getGradeCellStyle,
  getPointsBadgeStyle,
} from '../utils/calculations';

interface CellCoord {
  rowIdx: number;
  colIdx: number | null;
}

interface GradeCellProps {
  taskId: string;
  studentId: number;
  studentListNumber: number;
  studentName: string;
  taskNumber: number;
  taskTitle: string;
  rowIdx: number;
  colIdx: number;
  value: number | undefined;
  compactView: boolean;
  isRowActive: boolean;
  isRowHovered: boolean;
  isColHighlighted: boolean;
  isExactHover: boolean;
  isSearchActive: boolean;
  onCommit: (taskId: string, studentId: number, value: number | null) => void;
  onInvalid: (message: string) => void;
  onCellFocus: (rowIdx: number, colIdx: number) => void;
  onCellBlur: (rowIdx: number, colIdx: number) => void;
  onCellHover: (rowIdx: number, colIdx: number) => void;
  onNavigateCell: (nextRow: number, nextCol: number, axis: 'vertical' | 'horizontal') => void;
  onFinishSearchGrade?: () => void;
}

const GradeCellInput = React.memo(function GradeCellInput({
  taskId,
  studentId,
  studentListNumber,
  studentName,
  taskNumber,
  taskTitle,
  rowIdx,
  colIdx,
  value,
  compactView,
  isRowActive,
  isRowHovered,
  isColHighlighted,
  isExactHover,
  isSearchActive,
  onCommit,
  onInvalid,
  onCellFocus,
  onCellBlur,
  onCellHover,
  onNavigateCell,
  onFinishSearchGrade,
}: GradeCellProps) {
  const [draft, setDraft] = useState<string>(value === undefined ? '' : String(value));
  const draftRef = useRef<string>(value === undefined ? '' : String(value));
  const initialValueRef = useRef<number | undefined>(value);
  const escapedRef = useRef<boolean>(false);
  const [isFocused, setIsFocused] = useState(false);

  const updateDraft = (next: string) => {
    draftRef.current = next;
    setDraft(next);
  };

  useEffect(() => {
    if (!isFocused) {
      const synced = value === undefined ? '' : String(value);
      draftRef.current = synced;
      setDraft(synced);
    }
  }, [value, isFocused]);

  const commitValue = (raw: string) => {
    const trimmed = raw.replace(',', '.').trim();
    if (trimmed === '') {
      updateDraft('');
      if (value !== undefined) {
        onCommit(taskId, studentId, null);
      }
      return true;
    }

    const num = Number(trimmed);
    if (Number.isNaN(num) || num < 0 || num > 10) {
      onInvalid('Solo se permiten números del 0 al 10.');
      updateDraft(value === undefined ? '' : String(value));
      return false;
    }

    // Round to nearest 0.5 step within 0-10
    const clean = Math.round(num * 2) / 2;
    updateDraft(String(clean));
    if (clean !== value) {
      onCommit(taskId, studentId, clean);
    }
    return true;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const normalized = e.target.value.replace(',', '.');
    if (normalized !== '' && !/^\d{0,2}(\.\d?)?$/.test(normalized)) {
      return;
    }
    updateDraft(normalized);

    const trimmed = normalized.trim();
    if (trimmed === '') {
      if (value !== undefined) {
        onCommit(taskId, studentId, null);
      }
      return;
    }
    if (trimmed.endsWith('.')) return;
    const num = Number(trimmed);
    if (!Number.isNaN(num) && num >= 0 && num <= 10) {
      const clean = Math.round(num * 2) / 2;
      onCommit(taskId, studentId, clean);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    let nextRow = rowIdx;
    let nextCol = colIdx;
    let axis: 'vertical' | 'horizontal' = 'vertical';

    const input = e.currentTarget;
    const isAllSelected =
      input.selectionStart === 0 && input.selectionEnd === input.value.length;

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const ok = commitValue(draftRef.current);
      if (ok && isSearchActive && onFinishSearchGrade) {
        onFinishSearchGrade();
        return;
      }
      nextRow = rowIdx + 1;
      axis = 'vertical';
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      commitValue(draftRef.current);
      nextRow = rowIdx + 1;
      axis = 'vertical';
    } else if (e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey)) {
      e.preventDefault();
      commitValue(draftRef.current);
      nextRow = rowIdx - 1;
      axis = 'vertical';
    } else if (e.key === 'Tab') {
      e.preventDefault();
      commitValue(draftRef.current);
      nextCol = e.shiftKey ? colIdx - 1 : colIdx + 1;
      axis = 'horizontal';
    } else if (e.key === 'ArrowRight') {
      const atEnd =
        isAllSelected ||
        input.selectionEnd === null ||
        input.selectionEnd === input.value.length;
      if (!atEnd) return;
      e.preventDefault();
      commitValue(draftRef.current);
      nextCol = colIdx + 1;
      axis = 'horizontal';
    } else if (e.key === 'ArrowLeft') {
      const atStart =
        isAllSelected ||
        input.selectionStart === null ||
        input.selectionStart === 0;
      if (!atStart) return;
      e.preventDefault();
      commitValue(draftRef.current);
      nextCol = colIdx - 1;
      axis = 'horizontal';
    } else if (e.key === 'Escape') {
      e.preventDefault();
      escapedRef.current = true;
      const orig = initialValueRef.current;
      updateDraft(orig === undefined ? '' : String(orig));
      if (orig !== value) {
        onCommit(taskId, studentId, orig === undefined ? null : orig);
      }
      input.blur();
      return;
    } else {
      return;
    }

    onNavigateCell(nextRow, nextCol, axis);
  };

  const parsedPreview =
    draft.trim() === '' || draft.trim().endsWith('.') ? undefined : Number(draft);
  const effectiveForColor =
    parsedPreview !== undefined && !Number.isNaN(parsedPreview) && parsedPreview >= 0 && parsedPreview <= 10
      ? parsedPreview
      : value;

  const isEmpty = effectiveForColor === undefined;
  const baseBgClass = isEmpty
    ? isExactHover
      ? 'bg-[#dbeafe] text-slate-800'
      : isRowActive || isRowHovered
        ? 'bg-[#eff6ff] text-slate-800'
        : isColHighlighted
          ? 'bg-blue-50/45 text-slate-700'
          : 'bg-white text-slate-400'
    : getGradeCellStyle(effectiveForColor);

  const crosshairShadow = isRowActive
    ? 'shadow-[inset_0_2px_0_0_#1d4ed8,inset_0_-2px_0_0_#1d4ed8]'
    : isExactHover
      ? 'shadow-[inset_0_0_0_2px_#2563eb]'
      : isRowHovered
        ? 'shadow-[inset_0_1.5px_0_0_#3b82f6,inset_0_-1.5px_0_0_#3b82f6]'
        : isColHighlighted
          ? 'shadow-[inset_1px_0_0_0_rgba(59,130,246,0.35),inset_-1px_0_0_0_rgba(59,130,246,0.35)]'
          : '';

  return (
    <td
      onMouseEnter={() => onCellHover(rowIdx, colIdx)}
      title={`#${studentListNumber} ${studentName} — T${taskNumber}: ${taskTitle}`}
      className={`border-r border-b border-slate-200 p-0 align-middle overflow-hidden transition-colors duration-75 ${
        compactView ? 'excel-row-compact' : 'excel-row-comfortable'
      } ${baseBgClass} ${crosshairShadow}`}
    >
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={draft}
        onFocus={(e) => {
          escapedRef.current = false;
          initialValueRef.current = value;
          setIsFocused(true);
          onCellFocus(rowIdx, colIdx);
          e.currentTarget.select();
        }}
        onBlur={() => {
          setIsFocused(false);
          onCellBlur(rowIdx, colIdx);
          if (escapedRef.current) {
            escapedRef.current = false;
            return;
          }
          commitValue(draftRef.current);
        }}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        data-excel-row={rowIdx}
        data-excel-col={colIdx}
        aria-label={`Calificación de ${studentName} en Tarea ${taskNumber}`}
        className={`excel-input font-numeric w-full h-full text-center font-bold bg-transparent text-inherit outline-none leading-none focus:bg-white focus:text-slate-900 focus:ring-2 focus:ring-inset focus:ring-[#1d4ed8] ${
          compactView ? 'text-[11px]' : 'text-[13.5px]'
        }`}
      />
    </td>
  );
});

interface SpreadsheetTableProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  students: Student[];
  totalStudentCount: number;
  tasks: TaskItem[];
  todayISO: string;
  isAdmin: boolean;
  compactView: boolean;
  maxPoints: number;
  gradingMode: GradingMode;
  searchQuery: string;
  onViewTask: (taskId: string) => void;
  onOpenNewTask: () => void;
  onCommitGrade: (taskId: string, studentId: number, value: number | null) => void;
  onInvalidGrade: (message: string) => void;
  onFinishSearchGrade?: () => void;
}

export function SpreadsheetTable({
  containerRef,
  students,
  totalStudentCount,
  tasks,
  todayISO,
  isAdmin,
  compactView,
  maxPoints,
  gradingMode,
  searchQuery,
  onViewTask,
  onOpenNewTask,
  onCommitGrade,
  onInvalidGrade,
  onFinishSearchGrade,
}: SpreadsheetTableProps) {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [activeCell, setActiveCell] = useState<CellCoord | null>(null);
  const [hoverCell, setHoverCell] = useState<CellCoord | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    setActiveCell((prev) => {
      if (!prev) return null;
      if (prev.rowIdx >= students.length) return null;
      if (prev.colIdx !== null && prev.colIdx >= tasks.length) return null;
      return prev;
    });
    setHoverCell((prev) => {
      if (!prev) return null;
      if (prev.rowIdx >= students.length) return null;
      if (prev.colIdx !== null && prev.colIdx >= tasks.length) return null;
      return prev;
    });
  }, [students.length, tasks.length]);

  const handleCellFocus = useCallback((rowIdx: number, colIdx: number) => {
    setActiveCell({ rowIdx, colIdx });
    setHoverCell(null);
  }, []);

  const handleCellBlur = useCallback((rowIdx: number, colIdx: number) => {
    setActiveCell((prev) =>
      prev && prev.rowIdx === rowIdx && prev.colIdx === colIdx ? null : prev
    );
  }, []);

  const handleCellHover = useCallback((rowIdx: number, colIdx: number) => {
    setHoverCell((prev) =>
      prev && prev.rowIdx === rowIdx && prev.colIdx === colIdx ? prev : { rowIdx, colIdx }
    );
  }, []);

  const handleRowOnlyHover = useCallback((rowIdx: number) => {
    setHoverCell((prev) =>
      prev && prev.rowIdx === rowIdx && prev.colIdx === null ? prev : { rowIdx, colIdx: null }
    );
  }, []);

  const rowHeightClass = compactView ? 'excel-row-compact' : 'excel-row-comfortable';

  // Exact pixel widths enforced via table-fixed + colgroup so iOS Safari never stretches columns
  const colNumW = isMobile ? 28 : 42;
  const colNameW = isMobile ? 90 : 175;
  const colTaskW = isMobile ? 68 : 100;
  const colAddW = isMobile ? 40 : 46;
  const colCountW = isMobile ? 0 : 76;
  const colPtsW = isMobile ? 58 : 88;

  const handleNavigateCell = useCallback(
    (nextRow: number, nextCol: number, axis: 'vertical' | 'horizontal') => {
      const container = containerRef.current;
      if (!container) return;

      const target = container.querySelector<HTMLElement>(
        `[data-excel-row="${nextRow}"][data-excel-col="${nextCol}"]`
      );
      if (!target) return;

      // Lock document/sheet scroll while focusing & selecting so moving between rows never jumps the view
      const prevScrollLeft = container.scrollLeft;
      const prevScrollTop = container.scrollTop;

      target.focus({ preventScroll: true });
      if (target instanceof HTMLInputElement) {
        target.select();
      }

      if (container.scrollLeft !== prevScrollLeft) {
        container.scrollLeft = prevScrollLeft;
      }
      if (container.scrollTop !== prevScrollTop) {
        container.scrollTop = prevScrollTop;
      }

      // Like Excel with frozen panes: only nudge scroll on the moved axis if the target cell is actually clipped
      const cell = target.closest('td');
      if (!cell) return;

      const containerRect = container.getBoundingClientRect();
      const cellRect = cell.getBoundingClientRect();

      if (axis === 'vertical') {
        const thead = container.querySelector('thead');
        const stickyTopOffset = thead ? thead.getBoundingClientRect().height : 0;
        const visibleTop = containerRect.top + stickyTopOffset;
        const visibleBottom = containerRect.bottom;

        if (cellRect.top < visibleTop) {
          container.scrollTop -= visibleTop - cellRect.top;
        } else if (cellRect.bottom > visibleBottom) {
          container.scrollTop += cellRect.bottom - visibleBottom;
        }
      } else {
        const stickyLeftOffset = colNumW + colNameW;
        const stickyRightOffset = colCountW + colPtsW;
        const visibleLeft = containerRect.left + stickyLeftOffset;
        const visibleRight = containerRect.right - stickyRightOffset;

        if (cellRect.left < visibleLeft) {
          container.scrollLeft -= visibleLeft - cellRect.left;
        } else if (cellRect.right > visibleRight) {
          container.scrollLeft += cellRect.right - visibleRight;
        }
      }
    },
    [containerRef, colNumW, colNameW, colCountW, colPtsW]
  );

  const exactTableWidth =
    colNumW +
    colNameW +
    tasks.length * colTaskW +
    (isAdmin ? colAddW : 0) +
    colCountW +
    colPtsW;

  const hasEmptyTaskSpacer = tasks.length === 0;
  const colSpanAll =
    tasks.length + (hasEmptyTaskSpacer ? 1 : 0) + (isAdmin ? 1 : 0) + (isMobile ? 3 : 4);

  // Active Excel-style indicator: prioritize hovered cell so moving mouse over columns T6..T22
  // immediately reflects the student, falling back to focused cell when navigating by keyboard.
  const indicatorCoord = hoverCell ?? activeCell;
  const indicatorStudent =
    indicatorCoord !== null ? students[indicatorCoord.rowIdx] : undefined;
  const indicatorTask =
    indicatorCoord !== null && indicatorCoord.colIdx !== null
      ? tasks[indicatorCoord.colIdx]
      : undefined;
  const indicatorGrade =
    indicatorStudent && indicatorTask
      ? indicatorTask.grades[String(indicatorStudent.id)]
      : undefined;
  const highlightedColIdx = hoverCell?.colIdx ?? activeCell?.colIdx ?? null;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white">
      {/* Excel-style Active Student & Task Indicator Bar (fixed 28px height, zero layout shift) */}
      <div
        aria-live="polite"
        className={`no-print shrink-0 h-7 border-b px-2.5 sm:px-3.5 flex items-center justify-between gap-2 text-[11px] sm:text-xs transition-colors ${
          indicatorStudent
            ? 'bg-[#eff6ff] border-blue-200 text-[#1e3a8a]'
            : 'bg-slate-50 border-slate-200 text-slate-500'
        }`}
      >
        {indicatorStudent ? (
          <>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 bg-[#1d4ed8] text-white font-numeric font-bold text-[10.5px] px-1.5 py-0.5 rounded shrink-0 leading-none">
                #{indicatorStudent.listNumber}
              </span>
              <span className="font-display font-bold text-[#1e3a8a] truncate">
                {indicatorStudent.name}
              </span>
              {indicatorTask && (
                <>
                  <span className="text-blue-400 font-bold shrink-0" aria-hidden="true">
                    →
                  </span>
                  <span className="inline-flex items-center gap-1 min-w-0">
                    <span className="font-numeric font-bold text-[#1d4ed8] shrink-0">
                      T{indicatorTask.number}
                    </span>
                    <span className="text-slate-700 font-medium truncate">
                      {indicatorTask.title}
                    </span>
                    {indicatorTask.date === todayISO && (
                      <span className="bg-[#eab308] text-white text-[9px] font-extrabold px-1 py-[0.5px] rounded shrink-0 leading-tight">
                        HOY
                      </span>
                    )}
                  </span>
                </>
              )}
            </div>

            {indicatorTask && (
              <div className="shrink-0 flex items-center gap-1.5">
                <span className="hidden sm:inline text-slate-500 text-[11px]">Calificación:</span>
                <span
                  className={`font-numeric font-bold text-[11px] px-1.5 py-0.5 rounded leading-none ${
                    indicatorGrade === undefined
                      ? 'bg-white border border-slate-300 text-slate-500'
                      : `${getGradeCellStyle(indicatorGrade)} border border-black/10`
                  }`}
                >
                  {indicatorGrade === undefined ? 'Sin calificar' : indicatorGrade}
                </span>
              </div>
            )}
          </>
        ) : null}
      </div>

      <main
        ref={containerRef}
        style={{ '--row-count': Math.max(totalStudentCount, 35) } as React.CSSProperties}
        className="flex-1 overflow-auto sheet-scroll bg-white relative"
      >
        <table
          style={{ width: hasEmptyTaskSpacer ? '100%' : `${exactTableWidth}px` }}
          className="table-fixed border-separate border-spacing-0"
        >
          <colgroup>
            <col style={{ width: `${colNumW}px` }} />
            <col style={{ width: `${colNameW}px` }} />
            {tasks.map((task) => (
              <col key={task.id} style={{ width: `${colTaskW}px` }} />
            ))}
            {isAdmin && <col style={{ width: `${colAddW}px` }} />}
            {hasEmptyTaskSpacer && <col />}
            {!isMobile && <col style={{ width: `${colCountW}px` }} />}
            <col style={{ width: `${colPtsW}px` }} />
          </colgroup>

          <thead>
            <tr>
              {/* Sticky Left # */}
              <th
                style={{ width: `${colNumW}px`, left: 0 }}
                className={`sticky top-0 z-30 bg-slate-100 border-r border-b-2 border-slate-300 text-center font-display text-[10.5px] sm:text-[11px] font-bold text-slate-600 ${
                  compactView ? 'py-1' : 'py-2'
                }`}
              >
                #
              </th>

              {/* Sticky Left Student Name */}
              <th
                style={{ width: `${colNameW}px`, left: `${colNumW}px` }}
                className={`sticky top-0 z-30 bg-slate-100 border-r-2 border-b-2 border-slate-300 shadow-[2px_0_6px_rgba(15,23,42,0.06)] text-left font-display text-[10.5px] sm:text-xs font-bold text-slate-700 px-1.5 sm:px-2 ${
                  compactView ? 'py-1' : 'py-2'
                }`}
              >
                <div className="truncate">{isMobile ? 'Alumno' : 'Nombre del Alumno'}</div>
              </th>

              {/* Dynamic Task Columns */}
              {tasks.map((task, colIdx) => {
                const isToday = task.date === todayISO;
                const isColHighlighted = highlightedColIdx === colIdx;
                return (
                  <th
                    key={task.id}
                    style={{ width: `${colTaskW}px` }}
                    className={`sticky top-0 z-20 border-r border-b-2 p-0 align-top overflow-hidden transition-colors ${
                      isColHighlighted
                        ? isToday
                          ? 'bg-[#fde68a] border-b-[#1d4ed8] border-r-blue-300 shadow-[inset_0_3px_0_0_#1d4ed8]'
                          : 'bg-[#dbeafe] border-b-[#1d4ed8] border-r-blue-300 shadow-[inset_0_3px_0_0_#1d4ed8]'
                        : isToday
                          ? 'bg-[#fef9c3] border-b-[#eab308] border-r-amber-200'
                          : 'bg-slate-50 border-b-slate-300 border-r-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onViewTask(task.id)}
                      title={`${task.title} — Clic para ver descripción completa`}
                      className={`w-full overflow-hidden text-left px-1 sm:px-1.5 flex flex-col transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1d4ed8] ${
                        compactView ? 'py-1 gap-0' : 'py-1.5 sm:py-2 gap-0.5'
                      } ${isToday ? 'hover:bg-[#fef08a]/80' : 'hover:bg-blue-100/70'}`}
                    >
                      <div className="flex items-center justify-between gap-0.5 text-[9.5px] sm:text-[10.5px] leading-tight w-full">
                        <span className="font-numeric font-bold text-[#1d4ed8] shrink-0">
                          T{task.number}
                        </span>
                        {isToday ? (
                          <span className="bg-[#eab308] text-white text-[8px] sm:text-[9px] font-extrabold px-1 py-[0.5px] rounded tracking-wide shrink-0">
                            HOY
                          </span>
                        ) : (
                          <span className="text-slate-500 font-medium truncate">
                            {formatShortDate(task.date)}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] sm:text-[11px] font-bold text-slate-900 truncate leading-tight w-full">
                        {task.title}
                      </div>
                    </button>
                  </th>
                );
              })}

              {/* Inline Add Task Column (Teacher Only) */}
              {isAdmin && (
                <th
                  style={{ width: `${colAddW}px` }}
                  className="sticky top-0 z-20 bg-slate-50 border-r border-b-2 border-slate-300 p-0 align-middle"
                >
                  <button
                    type="button"
                    onClick={onOpenNewTask}
                    title="Agregar nueva columna de tarea"
                    aria-label="Agregar nueva columna de tarea"
                    className={`w-full h-full flex items-center justify-center text-[#1d4ed8] hover:bg-blue-100/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1d4ed8] ${
                      compactView ? 'min-h-[32px]' : 'min-h-[46px]'
                    }`}
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </th>
              )}

              {/* Flexible middle spacer when trimester has 0 tasks */}
              {hasEmptyTaskSpacer && (
                <th className="sticky top-0 z-10 bg-slate-50 border-b-2 border-slate-300 p-0" />
              )}

              {/* Sticky Right: Entregas (Desktop Only; on Mobile shown compactly under Puntos) */}
              {!isMobile && (
                <th
                  style={{ width: `${colCountW}px`, right: `${colPtsW}px` }}
                  className={`sticky top-0 z-30 bg-slate-100 border-l-2 border-r border-b-2 border-slate-300 shadow-[-2px_0_6px_rgba(15,23,42,0.05)] text-center font-display text-[10.5px] font-bold text-slate-700 px-1 leading-tight ${
                    compactView ? 'py-1' : 'py-1.5'
                  }`}
                >
                  <div>Entregas</div>
                  <div className="font-numeric text-[10px] text-slate-500 font-semibold">
                    ({tasks.length})
                  </div>
                </th>
              )}

              {/* Sticky Right: Puntos */}
              <th
                style={{ width: `${colPtsW}px`, right: 0 }}
                className={`sticky top-0 z-30 bg-[#dbeafe] border-l-2 sm:border-l-0 border-b-2 border-slate-300 shadow-[-2px_0_6px_rgba(15,23,42,0.06)] sm:shadow-none text-center font-display text-[10px] sm:text-[10.5px] font-bold text-[#1e3a8a] px-0.5 sm:px-1 leading-tight ${
                  compactView ? 'py-1' : 'py-1.5'
                }`}
              >
                <div>Puntos</div>
                <div className="font-numeric text-[9px] sm:text-[10px] text-[#1d4ed8] font-semibold">
                  {isMobile ? `/${maxPoints}` : `(máx. ${maxPoints})`}
                </div>
              </th>
            </tr>
          </thead>

          <tbody onMouseLeave={() => setHoverCell(null)}>
            {students.length === 0 ? (
              <tr>
                <td
                  colSpan={colSpanAll}
                  className="py-12 px-4 text-center text-slate-500 text-sm"
                >
                  {searchQuery.trim()
                    ? `No se encontró ningún alumno con “${searchQuery}”.`
                    : isAdmin
                      ? 'La lista de alumnos está vacía. Abre Ajustes para agregar los alumnos de tu nuevo grupo.'
                      : 'Aún no hay alumnos registrados en este grupo.'}
                </td>
              </tr>
            ) : (
              students.map((student, rowIdx) => {
                const summary = calcStudentSummary(
                  student.id,
                  tasks,
                  maxPoints,
                  gradingMode,
                  todayISO
                );
                const ptsBadgeClass = getPointsBadgeStyle(
                  summary.points,
                  summary.maxPts,
                  summary.total
                );

                const isRowActive = activeCell?.rowIdx === rowIdx;
                const isRowHovered = hoverCell?.rowIdx === rowIdx;

                const numCellClass = isRowActive
                  ? 'bg-[#1d4ed8] text-white shadow-[inset_0_2px_0_0_#1d4ed8,inset_0_-2px_0_0_#1d4ed8]'
                  : isRowHovered
                    ? 'bg-[#2563eb] text-white shadow-[inset_0_1.5px_0_0_#2563eb,inset_0_-1.5px_0_0_#2563eb]'
                    : 'bg-white text-slate-500';

                const nameCellClass = isRowActive
                  ? 'bg-[#dbeafe] shadow-[2px_0_6px_rgba(29,78,216,0.16),inset_0_2px_0_0_#1d4ed8,inset_0_-2px_0_0_#1d4ed8]'
                  : isRowHovered
                    ? 'bg-[#dbeafe] shadow-[2px_0_6px_rgba(37,99,235,0.12),inset_0_1.5px_0_0_#3b82f6,inset_0_-1.5px_0_0_#3b82f6]'
                    : 'bg-white shadow-[2px_0_6px_rgba(15,23,42,0.05)]';

                const rowRailShadow = isRowActive
                  ? 'shadow-[inset_0_2px_0_0_#1d4ed8,inset_0_-2px_0_0_#1d4ed8]'
                  : isRowHovered
                    ? 'shadow-[inset_0_1.5px_0_0_#3b82f6,inset_0_-1.5px_0_0_#3b82f6]'
                    : '';

                const entregasCellClass = isRowActive
                  ? 'bg-[#dbeafe] text-[#1e3a8a] shadow-[-2px_0_6px_rgba(29,78,216,0.12),inset_0_2px_0_0_#1d4ed8,inset_0_-2px_0_0_#1d4ed8]'
                  : isRowHovered
                    ? 'bg-[#eff6ff] text-[#1e3a8a] shadow-[-2px_0_6px_rgba(37,99,235,0.08),inset_0_1.5px_0_0_#3b82f6,inset_0_-1.5px_0_0_#3b82f6]'
                    : 'bg-slate-50 text-slate-600 shadow-[-2px_0_6px_rgba(15,23,42,0.05)]';

                const puntosCellClass = isRowActive
                  ? 'bg-[#dbeafe] shadow-[-2px_0_6px_rgba(29,78,216,0.12),inset_0_2px_0_0_#1d4ed8,inset_0_-2px_0_0_#1d4ed8] sm:shadow-[inset_0_2px_0_0_#1d4ed8,inset_0_-2px_0_0_#1d4ed8]'
                  : isRowHovered
                    ? 'bg-[#dbeafe]/80 shadow-[-2px_0_6px_rgba(37,99,235,0.08),inset_0_1.5px_0_0_#3b82f6,inset_0_-1.5px_0_0_#3b82f6] sm:shadow-[inset_0_1.5px_0_0_#3b82f6,inset_0_-1.5px_0_0_#3b82f6]'
                    : 'bg-[#eff6ff] shadow-[-2px_0_6px_rgba(15,23,42,0.06)] sm:shadow-none';

                return (
                  <tr key={student.docId} className={`group ${rowHeightClass}`}>
                    {/* Sticky Left # */}
                    <td
                      style={{ width: `${colNumW}px`, left: 0 }}
                      onMouseEnter={() => handleRowOnlyHover(rowIdx)}
                      className={`sticky z-10 border-r border-b border-slate-200 text-center font-numeric font-bold py-0 leading-none transition-colors duration-75 ${numCellClass} ${rowHeightClass} ${
                        compactView ? 'text-[10px] sm:text-[10.5px]' : 'text-xs'
                      }`}
                    >
                      {student.listNumber}
                    </td>

                    {/* Sticky Left Name */}
                    <td
                      style={{ width: `${colNameW}px`, left: `${colNumW}px` }}
                      onMouseEnter={() => handleRowOnlyHover(rowIdx)}
                      className={`sticky z-10 border-r-2 border-b border-r-slate-300 border-b-slate-200 px-1 sm:px-2 py-0 overflow-hidden transition-colors duration-75 ${nameCellClass} ${rowHeightClass}`}
                    >
                      <div
                        className={`truncate leading-none w-full ${
                          isRowActive || isRowHovered
                            ? 'font-bold text-[#1e3a8a]'
                            : 'font-semibold text-slate-900'
                        } ${
                          compactView ? 'text-[10.5px] sm:text-[11px]' : 'text-[11px] sm:text-[13px]'
                        }`}
                        title={`#${student.listNumber} ${student.name}`}
                      >
                        {student.name}
                      </div>
                    </td>

                    {/* Task Grade Cells */}
                    {tasks.map((task, colIdx) => {
                      const grade = task.grades[String(student.id)];
                      const isColHighlighted = highlightedColIdx === colIdx;
                      const isExactHover =
                        hoverCell?.rowIdx === rowIdx && hoverCell?.colIdx === colIdx;

                      if (isAdmin) {
                        return (
                          <GradeCellInput
                            key={`${task.id}_${student.id}`}
                            taskId={task.id}
                            studentId={student.id}
                            studentListNumber={student.listNumber}
                            studentName={student.name}
                            taskNumber={task.number}
                            taskTitle={task.title}
                            rowIdx={rowIdx}
                            colIdx={colIdx}
                            value={grade}
                            compactView={compactView}
                            isRowActive={isRowActive}
                            isRowHovered={isRowHovered}
                            isColHighlighted={isColHighlighted}
                            isExactHover={isExactHover}
                            isSearchActive={searchQuery.trim().length > 0}
                            onCommit={onCommitGrade}
                            onInvalid={onInvalidGrade}
                            onCellFocus={handleCellFocus}
                            onCellBlur={handleCellBlur}
                            onCellHover={handleCellHover}
                            onNavigateCell={handleNavigateCell}
                            onFinishSearchGrade={onFinishSearchGrade}
                          />
                        );
                      }

                      const isEmpty = grade === undefined;
                      const roBgClass = isEmpty
                        ? isExactHover
                          ? 'bg-[#dbeafe] text-slate-800'
                          : isRowActive || isRowHovered
                            ? 'bg-[#eff6ff] text-slate-800'
                            : isColHighlighted
                              ? 'bg-blue-50/45 text-slate-700'
                              : 'bg-white text-slate-400'
                        : getGradeCellStyle(grade);

                      const roCrosshairShadow = isRowActive
                        ? 'shadow-[inset_0_2px_0_0_#1d4ed8,inset_0_-2px_0_0_#1d4ed8]'
                        : isExactHover
                          ? 'shadow-[inset_0_0_0_2px_#2563eb]'
                          : isRowHovered
                            ? 'shadow-[inset_0_1.5px_0_0_#3b82f6,inset_0_-1.5px_0_0_#3b82f6]'
                            : isColHighlighted
                              ? 'shadow-[inset_1px_0_0_0_rgba(59,130,246,0.35),inset_-1px_0_0_0_rgba(59,130,246,0.35)]'
                              : '';

                      return (
                        <td
                          key={`${task.id}_${student.id}`}
                          onMouseEnter={() => handleCellHover(rowIdx, colIdx)}
                          className={`border-r border-b border-slate-200 p-0 align-middle overflow-hidden transition-colors duration-75 ${rowHeightClass} ${roBgClass} ${roCrosshairShadow}`}
                        >
                          <button
                            type="button"
                            data-excel-row={rowIdx}
                            data-excel-col={colIdx}
                            onFocus={() => handleCellFocus(rowIdx, colIdx)}
                            onBlur={() => handleCellBlur(rowIdx, colIdx)}
                            onKeyDown={(e) => {
                              if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                handleNavigateCell(rowIdx + 1, colIdx, 'vertical');
                              } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                handleNavigateCell(rowIdx - 1, colIdx, 'vertical');
                              } else if (e.key === 'ArrowRight') {
                                e.preventDefault();
                                handleNavigateCell(rowIdx, colIdx + 1, 'horizontal');
                              } else if (e.key === 'ArrowLeft') {
                                e.preventDefault();
                                handleNavigateCell(rowIdx, colIdx - 1, 'horizontal');
                              }
                            }}
                            onClick={() => onViewTask(task.id)}
                            title={`#${student.listNumber} ${student.name} — T${task.number}: ${task.title}`}
                            className={`w-full h-full flex items-center justify-center font-numeric font-bold leading-none cursor-pointer hover:brightness-95 transition-all focus-visible:outline-none focus:ring-2 focus:ring-inset focus:ring-[#1d4ed8] ${
                              compactView ? 'text-[11px]' : 'text-[13px] sm:text-[13.5px]'
                            }`}
                          >
                            {grade === undefined ? '' : grade}
                          </button>
                        </td>
                      );
                    })}

                    {/* Empty cell under inline + column */}
                    {isAdmin && (
                      <td
                        onMouseEnter={() => handleRowOnlyHover(rowIdx)}
                        className={`border-r border-b border-slate-200 p-0 transition-colors duration-75 ${
                          isRowActive || isRowHovered ? 'bg-[#eff6ff]' : 'bg-slate-50'
                        } ${rowRailShadow} ${rowHeightClass}`}
                      />
                    )}

                    {/* Flexible middle spacer cell when trimester has 0 tasks */}
                    {hasEmptyTaskSpacer && (
                      <td
                        onMouseEnter={() => handleRowOnlyHover(rowIdx)}
                        className={`border-b border-slate-200 p-0 transition-colors duration-75 ${
                          isRowActive || isRowHovered ? 'bg-[#eff6ff]' : 'bg-white'
                        } ${rowRailShadow} ${rowHeightClass}`}
                      />
                    )}

                    {/* Sticky Right: Entregas (Desktop) */}
                    {!isMobile && (
                      <td
                        style={{ width: `${colCountW}px`, right: `${colPtsW}px` }}
                        onMouseEnter={() => handleRowOnlyHover(rowIdx)}
                        className={`sticky z-10 border-l-2 border-r border-b border-l-slate-300 border-r-slate-200 border-b-slate-200 text-center font-numeric px-1 py-0 leading-none transition-colors duration-75 ${entregasCellClass} ${rowHeightClass} ${
                          compactView ? 'text-[11px]' : 'text-[13px]'
                        }`}
                      >
                        <strong className={isRowActive || isRowHovered ? 'text-[#1e3a8a]' : 'text-slate-900'}>
                          {summary.deliveredCount}
                        </strong>
                        /{summary.total}
                      </td>
                    )}

                    {/* Sticky Right: Puntos */}
                    <td
                      style={{ width: `${colPtsW}px`, right: 0 }}
                      onMouseEnter={() => handleRowOnlyHover(rowIdx)}
                      className={`sticky z-10 border-l-2 sm:border-l-0 border-b border-l-slate-300 border-b-slate-200 text-center px-0.5 sm:px-1 py-0 transition-colors duration-75 ${puntosCellClass} ${rowHeightClass}`}
                    >
                      <div className="flex flex-col items-center justify-center h-full">
                        <span
                          className={`inline-block font-numeric font-bold rounded ${ptsBadgeClass} ${
                            compactView
                              ? 'text-[10px] sm:text-[10.5px] leading-[13px] sm:leading-[14px] px-1 sm:px-1.5 py-0'
                              : 'text-[11px] sm:text-[12.5px] px-1.5 sm:px-2 py-0.5'
                          }`}
                        >
                          {summary.points.toFixed(1)}
                        </span>
                        {isMobile && (
                          <span className="font-numeric text-[8.5px] text-slate-500 leading-none mt-0.5">
                            {summary.deliveredCount}/{summary.total}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </main>
    </div>
  );
}
