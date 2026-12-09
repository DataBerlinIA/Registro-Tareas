import type { GradingMode, Student, StudentSummary, TaskItem, Trimester } from '../types';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimeHMS(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

const MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function formatShortDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_ES[(m || 1) - 1] ?? ''}`;
}

export function calcStudentSummary(
  studentId: number,
  tasks: TaskItem[],
  maxPoints: number,
  gradingMode: GradingMode,
  todayISO: string = getTodayISO()
): StudentSummary {
  const total = tasks.length;
  const maxPts = Number(maxPoints) || 70;
  const key = String(studentId);

  let deliveredCount = 0;
  let gradeSum = 0;
  let missingTodayCount = 0;

  for (const t of tasks) {
    const val = t.grades[key];
    const hasGrade = val !== undefined && val !== null && !Number.isNaN(Number(val));
    if (t.date === todayISO && hasGrade && Number(val) === 0) {
      missingTodayCount += 1;
    }
    if (hasGrade) {
      const num = Number(val);
      gradeSum += num;
      if (num > 0) {
        deliveredCount += 1;
      }
    }
  }

  let points = 0;
  if (total > 0) {
    if (gradingMode === 'completion') {
      points = (deliveredCount / total) * maxPts;
    } else {
      points = (gradeSum / (total * 10)) * maxPts;
    }
  }

  return {
    total,
    deliveredCount,
    missingTodayCount,
    points: Number(points.toFixed(1)),
    maxPts,
  };
}

export function getGradeCellStyle(grade: number | undefined): string {
  if (grade === undefined || grade === null) {
    return 'bg-white text-slate-300';
  }
  if (grade >= 8) {
    return 'bg-[#dcfce7] text-[#15803d]';
  }
  if (grade >= 6) {
    return 'bg-[#fef3c7] text-[#b45309]';
  }
  return 'bg-[#fee2e2] text-[#b91c1c]';
}

export function getPointsBadgeStyle(points: number, maxPts: number, totalTasks: number): string {
  if (totalTasks === 0) {
    return 'bg-slate-100 text-slate-500';
  }
  const ratio = maxPts > 0 ? points / maxPts : 0;
  if (ratio >= 0.8) {
    return 'bg-[#dcfce7] text-[#15803d]';
  }
  if (ratio >= 0.6) {
    return 'bg-[#fef3c7] text-[#b45309]';
  }
  return 'bg-[#fee2e2] text-[#b91c1c]';
}

export function exportTrimesterCsv(
  students: Student[],
  tasks: TaskItem[],
  trimester: Trimester,
  maxPoints: number,
  gradingMode: GradingMode
): void {
  const maxPts = Number(maxPoints) || 70;
  const sorted = [...students].sort((a, b) => a.listNumber - b.listNumber);
  const escapeCell = (v: unknown) => {
    const str = String(v ?? '');
    const safe =
      typeof v === 'string' && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const header = [
    'No. Lista',
    'Alumno',
    ...tasks.map((t) => `T${t.number}${t.date ? ` (${t.date})` : ''} ${t.title}`),
    'Entregas',
    `Puntos (Máx. ${maxPts})`,
  ];

  const rows = sorted.map((st) => {
    const sum = calcStudentSummary(st.id, tasks, maxPts, gradingMode);
    const vals = tasks.map((t) => {
      const g = t.grades[String(st.id)];
      return g === undefined ? '' : g;
    });
    return [st.listNumber, st.name, ...vals, `${sum.deliveredCount}/${sum.total}`, sum.points];
  });

  const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Lista_Tareas_${trimester.replace(/\s+/g, '_')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
