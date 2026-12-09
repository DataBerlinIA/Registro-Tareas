import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import type { GradingMode, Student, TaskItem } from '../types';
import {
  calcStudentSummary,
  formatShortDate,
  getGradeCellStyle,
  getPointsBadgeStyle,
} from '../utils/calculations';

interface GradeCellProps {
  taskId: string;
  studentId: number;
  studentName: string;
  taskNumber: number;
  rowIdx: number;
  colIdx: number;
  value: number | undefined;
  compactView: boolean;
  onCommit: (taskId: string, studentId: number, value: number | null) => void;
  onInvalid: (message: string) => void;
}

const GradeCellInput = React.memo(function GradeCellInput({
  taskId,
  studentId,
  studentName,
  taskNumber,
  rowIdx,
  colIdx,
  value,
  compactView,
  onCommit,
  onInvalid,
}: GradeCellProps) {
  const [draft, setDraft] = useState<string>(value === undefined ? '' : String(value));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(value === undefined ? '' : String(value));
    }
  }, [value, isFocused]);

  const commitValue = (raw: string) => {
    const trimmed = raw.replace(',', '.').trim();
    if (trimmed === '') {
      if (value !== undefined) {
        onCommit(taskId, studentId, null);
      }
      setDraft('');
      return true;
    }

    const num = Number(trimmed);
    if (Number.isNaN(num) || num < 0 || num > 10) {
      onInvalid('Solo se permiten números del 0 al 10.');
      setDraft(value === undefined ? '' : String(value));
      return false;
    }

    // Round to nearest 0.5 step within 0-10
    const clean = Math.round(num * 2) / 2;
    setDraft(String(clean));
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
    setDraft(normalized);

    const trimmed = normalized.trim();
    if (trimmed === '') {
      onCommit(taskId, studentId, null);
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

    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      commitValue(draft);
      nextRow = rowIdx + 1;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      commitValue(draft);
      nextRow = rowIdx - 1;
    } else if (e.key === 'ArrowRight') {
      const input = e.currentTarget;
      const atEnd = input.selectionStart === null || input.selectionStart === input.value.length;
      if (!atEnd) return;
      e.preventDefault();
      commitValue(draft);
      nextCol = colIdx + 1;
    } else if (e.key === 'ArrowLeft') {
      const input = e.currentTarget;
      const atStart = input.selectionStart === null || input.selectionStart === 0;
      if (!atStart) return;
      e.preventDefault();
      commitValue(draft);
      nextCol = colIdx - 1;
    } else if (e.key === 'Escape') {
      setDraft(value === undefined ? '' : String(value));
      e.currentTarget.blur();
      return;
    } else {
      return;
    }

    const target = document.querySelector<HTMLInputElement>(
      `input[data-excel-row="${nextRow}"][data-excel-col="${nextCol}"]`
    );
    if (target) {
      target.focus();
      target.select();
    }
  };

  const parsedPreview =
    draft.trim() === '' || draft.trim().endsWith('.') ? undefined : Number(draft);
  const effectiveForColor =
    parsedPreview !== undefined && !Number.isNaN(parsedPreview) && parsedPreview >= 0 && parsedPreview <= 10
      ? parsedPreview
      : value;

  return (
    <td
      className={`border-r border-b border-slate-200 p-0 align-middle overflow-hidden transition-colors duration-100 ${
        compactView ? 'excel-row-compact' : 'excel-row-comfortable'
      } ${getGradeCellStyle(effectiveForColor)}`}
    >
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={draft}
        onFocus={(e) => {
          setIsFocused(true);
          e.currentTarget.select();
        }}
        onBlur={() => {
          setIsFocused(false);
          commitValue(draft);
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
}: SpreadsheetTableProps) {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const rowHeightClass = compactView ? 'excel-row-compact' : 'excel-row-comfortable';

  // Exact pixel widths enforced via table-fixed + colgroup so iOS Safari never stretches columns
  const colNumW = isMobile ? 28 : 42;
  const colNameW = isMobile ? 90 : 175;
  const colTaskW = isMobile ? 68 : 100;
  const colAddW = isMobile ? 40 : 46;
  const colCountW = isMobile ? 0 : 76;
  const colPtsW = isMobile ? 58 : 88;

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

  return (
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
            {tasks.map((task) => {
              const isToday = task.date === todayISO;
              return (
                <th
                  key={task.id}
                  style={{ width: `${colTaskW}px` }}
                  className={`sticky top-0 z-20 border-r border-b-2 p-0 align-top overflow-hidden ${
                    isToday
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
                    } ${isToday ? 'hover:bg-[#fef08a]/80' : 'hover:bg-blue-50/70'}`}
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

        <tbody>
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

              return (
                <tr key={student.docId} className={`group ${rowHeightClass}`}>
                  {/* Sticky Left # */}
                  <td
                    style={{ width: `${colNumW}px`, left: 0 }}
                    className={`sticky z-10 bg-white group-hover:bg-slate-50 border-r border-b border-slate-200 text-center font-numeric font-bold text-slate-500 py-0 leading-none ${rowHeightClass} ${
                      compactView ? 'text-[10px] sm:text-[10.5px]' : 'text-xs'
                    }`}
                  >
                    {student.listNumber}
                  </td>

                  {/* Sticky Left Name */}
                  <td
                    style={{ width: `${colNameW}px`, left: `${colNumW}px` }}
                    className={`sticky z-10 bg-white group-hover:bg-slate-50 border-r-2 border-b border-r-slate-300 border-b-slate-200 shadow-[2px_0_6px_rgba(15,23,42,0.05)] px-1 sm:px-2 py-0 overflow-hidden ${rowHeightClass}`}
                  >
                    <div
                      className={`font-semibold text-slate-900 truncate leading-none w-full ${
                        compactView ? 'text-[10.5px] sm:text-[11px]' : 'text-[11px] sm:text-[13px]'
                      }`}
                      title={student.name}
                    >
                      {student.name}
                    </div>
                  </td>

                  {/* Task Grade Cells */}
                  {tasks.map((task, colIdx) => {
                    const grade = task.grades[String(student.id)];

                    if (isAdmin) {
                      return (
                        <GradeCellInput
                          key={`${task.id}_${student.id}`}
                          taskId={task.id}
                          studentId={student.id}
                          studentName={student.name}
                          taskNumber={task.number}
                          rowIdx={rowIdx}
                          colIdx={colIdx}
                          value={grade}
                          compactView={compactView}
                          onCommit={onCommitGrade}
                          onInvalid={onInvalidGrade}
                        />
                      );
                    }

                    return (
                      <td
                        key={`${task.id}_${student.id}`}
                        className={`border-r border-b border-slate-200 p-0 align-middle overflow-hidden ${rowHeightClass} ${getGradeCellStyle(
                          grade
                        )}`}
                      >
                        <button
                          type="button"
                          onClick={() => onViewTask(task.id)}
                          title={`Ver descripción de T${task.number}: ${task.title}`}
                          className={`w-full h-full flex items-center justify-center font-numeric font-bold leading-none cursor-pointer hover:brightness-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1d4ed8] ${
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
                      className={`bg-slate-50 border-r border-b border-slate-200 p-0 ${rowHeightClass}`}
                    />
                  )}

                  {/* Flexible middle spacer cell when trimester has 0 tasks */}
                  {hasEmptyTaskSpacer && (
                    <td className={`bg-white border-b border-slate-200 p-0 ${rowHeightClass}`} />
                  )}

                  {/* Sticky Right: Entregas (Desktop) */}
                  {!isMobile && (
                    <td
                      style={{ width: `${colCountW}px`, right: `${colPtsW}px` }}
                      className={`sticky z-10 bg-slate-50 group-hover:bg-slate-100 border-l-2 border-r border-b border-l-slate-300 border-r-slate-200 border-b-slate-200 shadow-[-2px_0_6px_rgba(15,23,42,0.05)] text-center font-numeric text-slate-600 px-1 py-0 leading-none ${rowHeightClass} ${
                        compactView ? 'text-[11px]' : 'text-[13px]'
                      }`}
                    >
                      <strong className="text-slate-900">{summary.deliveredCount}</strong>/
                      {summary.total}
                    </td>
                  )}

                  {/* Sticky Right: Puntos */}
                  <td
                    style={{ width: `${colPtsW}px`, right: 0 }}
                    className={`sticky z-10 bg-[#eff6ff] group-hover:bg-[#e0edff] border-l-2 sm:border-l-0 border-b border-l-slate-300 border-b-slate-200 shadow-[-2px_0_6px_rgba(15,23,42,0.06)] sm:shadow-none text-center px-0.5 sm:px-1 py-0 ${rowHeightClass}`}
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
  );
}
