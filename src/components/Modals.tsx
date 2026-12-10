import React, { useEffect, useState } from 'react';
import {
  Cloud,
  Download,
  Lock,
  Pencil,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { SUBJECTS } from '../data/initialData';
import type { GradingMode, PublicSettings, Student, Subject, TaskItem } from '../types';
import { getTodayISO } from '../utils/calculations';

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

function ModalShell({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  children,
}: ModalShellProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`bg-white rounded-xl w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-200`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-1">
          <h2 className="font-display text-lg font-bold text-slate-900 leading-snug">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {subtitle && <p className="text-xs sm:text-sm text-slate-500 mb-4">{subtitle}</p>}
        {children}
      </div>
    </div>
  );
}

/* ==========================
 * 1. LOGIN MODAL (MAESTRO)
 * ========================== */
interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitPassword: (password: string) => Promise<boolean>;
  onLoginWithGoogle: () => Promise<boolean>;
  cloudSyncing: boolean;
  cloudSyncError: string | null;
}

export function LoginModal({
  open,
  onClose,
  onSubmitPassword,
  onLoginWithGoogle,
  cloudSyncing,
  cloudSyncError,
}: LoginModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setPin('');
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const ok = await onSubmitPassword(pin);
    setSubmitting(false);
    if (!ok) {
      setError('Contraseña incorrecta.');
    }
  };

  const handleGoogleClick = async () => {
    setError(null);
    await onLoginWithGoogle();
  };

  const displayError = error || cloudSyncError;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Acceso de Maestro"
      subtitle="Entra con tu cuenta de Google para sincronizar en Firebase o usa tu contraseña."
      maxWidthClass="max-w-sm"
    >
      <div className="space-y-4">
        <button
          type="button"
          disabled={cloudSyncing || submitting}
          onClick={() => void handleGoogleClick()}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1d4ed8] rounded-lg hover:bg-[#1e40af] transition-colors cursor-pointer disabled:opacity-60"
        >
          <Cloud className="w-4 h-4" />
          {cloudSyncing ? 'Conectando con Google...' : 'Entrar con Google (Sincronización en vivo)'}
        </button>

        <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
          <span className="flex-1 h-px bg-slate-200" />
          <span>o con contraseña</span>
          <span className="flex-1 h-px bg-slate-200" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="teacher-pass" className="block text-xs font-semibold text-slate-600 mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="teacher-pass"
                type="password"
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="••••"
                autoComplete="current-password"
                autoFocus
                required
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          {displayError && (
            <p className="text-xs font-semibold text-[#b91c1c] bg-[#fee2e2] px-3 py-2 rounded-lg">
              {displayError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || cloudSyncing}
              className="px-4 py-2 text-sm font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Verificando...' : 'Entrar'}
            </button>
          </div>
        </form>
      </div>
    </ModalShell>
  );
}

/* ==========================
 * 2. TASK VIEW MODAL
 * ========================== */
interface TaskViewModalProps {
  task: TaskItem | null;
  isAdmin: boolean;
  onClose: () => void;
  onEdit: (task: TaskItem) => void;
  onDelete: (task: TaskItem) => void;
}

export function TaskViewModal({
  task,
  isAdmin,
  onClose,
  onEdit,
  onDelete,
}: TaskViewModalProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [task?.id]);

  if (!task) return null;

  return (
    <ModalShell
      open={Boolean(task)}
      onClose={onClose}
      title={`Tarea #${task.number}: ${task.title}`}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mb-3">
        {task.date && (
          <>
            <span className="font-numeric font-semibold text-slate-700">{task.date}</span>
            <span aria-hidden="true">·</span>
          </>
        )}
        <span className="font-medium text-slate-700">{task.subject}</span>
        <span aria-hidden="true">·</span>
        <span>{task.trimester}</span>
      </div>

      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-sm text-slate-800 whitespace-pre-line min-h-[76px] leading-relaxed">
        {task.description ? (
          task.description
        ) : (
          <span className="text-slate-400 italic">(Sin descripción registrada aún)</span>
        )}
      </div>

      {isAdmin && confirmDelete ? (
        <div className="mt-4 p-3 rounded-lg bg-[#fee2e2] border border-red-200 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#991b1b]">
            ¿Eliminar la columna T{task.number} &ldquo;{task.title}&rdquo; y sus calificaciones?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => onDelete(task)}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#b91c1c] rounded-md hover:bg-red-800 cursor-pointer"
            >
              Sí, borrar columna
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2 mt-5">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => onEdit(task)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Editar tarea
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#b91c1c] rounded-lg hover:bg-red-800 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Borrar columna
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1d4ed8] rounded-lg hover:bg-[#1e40af] transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}
    </ModalShell>
  );
}

/* ==========================
 * 3. TASK CREATE / EDIT MODAL
 * ========================== */
interface TaskEditModalProps {
  open: boolean;
  editingTask: TaskItem | null;
  nextTaskNumber: number;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    title: string;
    date: string;
    subject: Subject;
    description: string;
  }) => void;
}

export function TaskEditModal({
  open,
  editingTask,
  nextTaskNumber,
  onClose,
  onSave,
}: TaskEditModalProps) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [subject, setSubject] = useState<Subject>(SUBJECTS[0]);
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setDate(editingTask.date);
      setSubject(editingTask.subject);
      setDescription(editingTask.description);
    } else {
      setTitle('');
      setDate(getTodayISO());
      setSubject(SUBJECTS[0]);
      setDescription('');
    }
  }, [open, editingTask]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    onSave({
      id: editingTask?.id,
      title: cleanTitle.slice(0, 100),
      date,
      subject,
      description: description.trim().slice(0, 2000),
    });
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={
        editingTask
          ? `Editar Tarea #${editingTask.number}`
          : `Nueva columna — Tarea #${nextTaskNumber}`
      }
      subtitle={
        editingTask
          ? 'Actualiza el encabezado, fecha, materia o indicaciones de esta columna.'
          : 'Se agregará una nueva columna completamente vacía para registrar calificaciones del 0 al 10.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="task-title" className="block text-xs font-semibold text-slate-600 mb-1">
              Título corto (encabezado) *
            </label>
            <input
              id="task-title"
              type="text"
              maxLength={100}
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Pág. 15 Proy. Aula"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div>
            <label htmlFor="task-date" className="block text-xs font-semibold text-slate-600 mb-1">
              Fecha (opcional)
            </label>
            <input
              id="task-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        <div>
          <label htmlFor="task-subject" className="block text-xs font-semibold text-slate-600 mb-1">
            Materia / Campo Formativo
          </label>
          <select
            id="task-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value as Subject)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100"
          >
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="task-desc" className="block text-xs font-semibold text-slate-600 mb-1">
            Descripción completa (opcional, para padres y alumnos)
          </label>
          <textarea
            id="task-desc"
            maxLength={2000}
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ej. Trabajar la página 15 de Proyectos de Aula y el anexo 2..."
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg resize-y focus:outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-semibold text-white bg-[#1d4ed8] rounded-lg hover:bg-[#1e40af] transition-colors cursor-pointer"
          >
            Guardar columna
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ==========================
 * 4. SETTINGS MODAL (MAESTRO)
 * ========================== */
interface SettingsModalProps {
  open: boolean;
  settings: PublicSettings;
  students: Student[];
  nextStudentNumber: number;
  cloudUserEmail: string | null;
  cloudAuthorized: boolean;
  cloudSyncing: boolean;
  cloudSyncError: string | null;
  onClose: () => void;
  onSaveSettings: (
    updates: Pick<PublicSettings, 'groupName' | 'cycleName' | 'maxPoints' | 'gradingMode'>,
    newPassword: string
  ) => Promise<void>;
  onAddStudent: (listNumber: number, name: string) => Promise<void>;
  onAddStudentsBulk: (names: string[]) => Promise<void>;
  onDeleteStudent: (student: Student) => Promise<void>;
  onClearAllStudents: (alsoClearTasks: boolean) => Promise<void>;
  onExportJson: () => void;
  onImportJson: (file: File) => Promise<{ ok: boolean; message: string }>;
  onConnectCloud: () => Promise<void>;
  onDisconnectCloud: () => Promise<void>;
}

export function SettingsModal({
  open,
  settings,
  students,
  nextStudentNumber,
  cloudUserEmail,
  cloudAuthorized,
  cloudSyncing,
  cloudSyncError,
  onClose,
  onSaveSettings,
  onAddStudent,
  onAddStudentsBulk,
  onDeleteStudent,
  onClearAllStudents,
  onExportJson,
  onImportJson,
  onConnectCloud,
  onDisconnectCloud,
}: SettingsModalProps) {
  const [groupName, setGroupName] = useState(settings.groupName);
  const [cycleName, setCycleName] = useState(settings.cycleName);
  const [maxPoints, setMaxPoints] = useState(String(settings.maxPoints));
  const [gradingMode, setGradingMode] = useState<GradingMode>(settings.gradingMode);
  const [newPassword, setNewPassword] = useState('');
  const [studentNum, setStudentNum] = useState(String(nextStudentNumber));
  const [studentName, setStudentName] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<string | null>(null);
  const [confirmResetMode, setConfirmResetMode] = useState<'students' | 'full' | null>(null);
  const [rosterFilter, setRosterFilter] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const prevOpenRef = React.useRef(false);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!justOpened) return;
    setGroupName(settings.groupName);
    setCycleName(settings.cycleName);
    setMaxPoints(String(settings.maxPoints));
    setGradingMode(settings.gradingMode);
    setNewPassword('');
    setStudentNum(String(nextStudentNumber));
    setStudentName('');
    setShowBulkPaste(false);
    setBulkText('');
    setConfirmDeleteStudentId(null);
    setConfirmResetMode(null);
    setRosterFilter('');
    setImportFeedback(null);
  }, [open, settings, nextStudentNumber]);

  useEffect(() => {
    if (open && studentName.trim() === '') {
      setStudentNum(String(nextStudentNumber));
    }
  }, [open, nextStudentNumber, studentName]);

  const sortedStudents = [...students].sort((a, b) => a.listNumber - b.listNumber);
  const filteredRoster = rosterFilter.trim()
    ? sortedStudents.filter(
        (s) =>
          String(s.listNumber) === rosterFilter.trim() ||
          s.name.toLowerCase().includes(rosterFilter.trim().toLowerCase())
      )
    : sortedStudents;

  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedMax = Math.max(10, Math.min(100, Number(maxPoints) || 70));
    await onSaveSettings(
      {
        groupName: groupName.trim().slice(0, 80) || settings.groupName,
        cycleName: cycleName.trim().slice(0, 80) || settings.cycleName,
        maxPoints: parsedMax,
        gradingMode,
      },
      newPassword.trim()
    );
    setNewPassword('');
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.max(1, Math.min(200, Math.round(Number(studentNum) || nextStudentNumber)));
    const cleanName = studentName.trim().toUpperCase().slice(0, 100);
    if (!cleanName) return;
    await onAddStudent(num, cleanName);
    setStudentName('');
    setStudentNum(String(Math.min(200, num + 1)));
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = bulkText
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*\d+\s*[.):-]?\s*/, '').trim().toUpperCase().slice(0, 100))
      .filter((line) => line.length > 0);
    if (lines.length === 0) return;
    await onAddStudentsBulk(lines);
    setBulkText('');
    setShowBulkPaste(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await onImportJson(file);
    setImportFeedback(res);
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Ajustes del Registro (Solo Maestro)"
      subtitle="Configura el grupo, puntaje, contraseña, gestión de alumnos y respaldo."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSettingsSubmit} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="set-group" className="block text-xs font-semibold text-slate-600 mb-1">
              Grupo
            </label>
            <input
              id="set-group"
              type="text"
              maxLength={80}
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1d4ed8]"
            />
          </div>
          <div>
            <label htmlFor="set-cycle" className="block text-xs font-semibold text-slate-600 mb-1">
              Ciclo Escolar
            </label>
            <input
              id="set-cycle"
              type="text"
              maxLength={80}
              value={cycleName}
              onChange={(e) => setCycleName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1d4ed8]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="set-maxpts" className="block text-xs font-semibold text-slate-600 mb-1">
              Puntaje máximo
            </label>
            <input
              id="set-maxpts"
              type="number"
              min={10}
              max={100}
              value={maxPoints}
              onChange={(e) => setMaxPoints(e.target.value)}
              className="w-full px-3 py-2 text-sm font-numeric border border-slate-300 rounded-lg focus:outline-none focus:border-[#1d4ed8]"
            />
          </div>
          <div>
            <label htmlFor="set-mode" className="block text-xs font-semibold text-slate-600 mb-1">
              Fórmula de evaluación
            </label>
            <select
              id="set-mode"
              value={gradingMode}
              onChange={(e) => setGradingMode(e.target.value as GradingMode)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1d4ed8]"
            >
              <option value="completion">Por entregas ({maxPoints || 70} pts)</option>
              <option value="grade">Por calificación (0–10)</option>
            </select>
          </div>
          <div>
            <label htmlFor="set-pass" className="block text-xs font-semibold text-slate-600 mb-1">
              Nueva contraseña
            </label>
            <input
              id="set-pass"
              type="password"
              minLength={4}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Opcional"
              autoComplete="new-password"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1d4ed8]"
            />
          </div>
        </div>

        <button
          type="submit"
          className="px-4 py-2 text-sm font-semibold text-white bg-[#1d4ed8] rounded-lg hover:bg-[#1e40af] transition-colors cursor-pointer"
        >
          Guardar ajustes
        </button>
      </form>

      <div className="h-px bg-slate-200 my-5" />

      {/* Gestión de Alumnos y Nuevo Grupo */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#1d4ed8]" />
            Gestionar alumnos ({students.length})
          </h3>
          <button
            type="button"
            onClick={() => setShowBulkPaste((v) => !v)}
            className="text-xs font-semibold text-[#1d4ed8] hover:underline cursor-pointer"
          >
            {showBulkPaste ? 'Ocultar pegado múltiple' : '+ Pegar lista completa'}
          </button>
        </div>

        {/* Agregar un alumno */}
        <form onSubmit={handleStudentSubmit} className="flex items-center gap-2 mb-3">
          <input
            type="number"
            min={1}
            max={200}
            required
            value={studentNum}
            onChange={(e) => setStudentNum(e.target.value)}
            placeholder="#"
            aria-label="Número de lista"
            className="w-[66px] px-2.5 py-2 text-sm font-numeric border border-slate-300 rounded-lg focus:outline-none focus:border-[#1d4ed8]"
          />
          <input
            type="text"
            maxLength={100}
            required
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="Nombre del nuevo alumno"
            aria-label="Nombre del alumno"
            className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1d4ed8]"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-2 text-sm font-semibold text-white bg-[#1d4ed8] rounded-lg hover:bg-[#1e40af] transition-colors whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Agregar
          </button>
        </form>

        {/* Pegar lista completa para nuevo grupo */}
        {showBulkPaste && (
          <form
            onSubmit={handleBulkSubmit}
            className="mb-3 p-3 rounded-lg bg-blue-50/70 border border-blue-200 space-y-2"
          >
            <label htmlFor="bulk-students" className="block text-xs font-semibold text-[#1e3a8a]">
              Pega los nombres de tu nuevo grupo (un alumno por renglón):
            </label>
            <textarea
              id="bulk-students"
              rows={4}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'1. MARIA LOPEZ\n2. CARLOS PEREZ\n3. SOFIA GARCIA'}
              className="w-full px-3 py-2 text-xs bg-white border border-blue-200 rounded-lg focus:outline-none focus:border-[#1d4ed8]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setBulkText('');
                  setShowBulkPaste(false);
                }}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1d4ed8] rounded-md hover:bg-[#1e40af] cursor-pointer"
              >
                Agregar lista completa
              </button>
            </div>
          </form>
        )}

        {/* Lista actual de alumnos con opción de borrar uno por uno */}
        {students.length > 0 && (
          <div className="border border-slate-200 rounded-lg overflow-hidden mb-3">
            <div className="bg-slate-50 px-2.5 py-1.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600">
                Lista actual (clic en el icono para borrar un alumno)
              </span>
              <input
                type="text"
                value={rosterFilter}
                onChange={(e) => setRosterFilter(e.target.value)}
                placeholder="Filtrar..."
                aria-label="Filtrar lista de alumnos"
                className="w-28 sm:w-36 px-2 py-0.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-[#1d4ed8]"
              />
            </div>
            <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
              {filteredRoster.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-400">
                  Sin coincidencias.
                </div>
              ) : (
                filteredRoster.map((st) => (
                  <div
                    key={st.docId}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-numeric font-bold text-slate-400 w-6 shrink-0">
                        #{st.listNumber}
                      </span>
                      <span className="font-semibold text-slate-800 truncate">{st.name}</span>
                    </div>

                    {confirmDeleteStudentId === st.docId ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteStudentId(null)}
                          className="px-2 py-0.5 text-[11px] font-semibold text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                        >
                          No
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setConfirmDeleteStudentId(null);
                            await onDeleteStudent(st);
                          }}
                          className="px-2 py-0.5 text-[11px] font-semibold text-white bg-[#b91c1c] rounded hover:bg-red-800 cursor-pointer"
                        >
                          Borrar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteStudentId(st.docId)}
                        title={`Borrar a ${st.name}`}
                        aria-label={`Borrar a ${st.name}`}
                        className="p-1 text-slate-400 hover:text-[#b91c1c] hover:bg-red-50 rounded transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Cierre de trimestre / Nuevo grupo */}
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
          <div className="text-xs font-bold text-slate-800 mb-1">
            Cierre de ciclo / Nuevo grupo
          </div>
          <p className="text-[11.5px] text-slate-500 mb-2.5">
            Recomendación: descarga un respaldo JSON abajo antes de limpiar el grupo actual.
          </p>

          {confirmResetMode ? (
            <div className="p-2.5 rounded-lg bg-[#fee2e2] border border-red-200 space-y-2">
              <p className="text-xs font-semibold text-[#991b1b]">
                {confirmResetMode === 'full'
                  ? '¿Seguro que deseas borrar TODOS los alumnos y TODAS las tareas para iniciar un nuevo grupo desde cero?'
                  : '¿Seguro que deseas borrar TODOS los alumnos de la lista actual?'}
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmResetMode(null)}
                  className="px-3 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const full = confirmResetMode === 'full';
                    setConfirmResetMode(null);
                    await onClearAllStudents(full);
                  }}
                  className="px-3 py-1 text-xs font-semibold text-white bg-[#b91c1c] rounded-md hover:bg-red-800 cursor-pointer"
                >
                  Sí, confirmar borrado
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={students.length === 0}
                onClick={() => setConfirmResetMode('students')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#b91c1c] bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Borrar todos los alumnos
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetMode('full')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#b91c1c] rounded-lg hover:bg-red-800 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Iniciar nuevo grupo (alumnos y tareas)
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="h-px bg-slate-200 my-5" />

      <div>
        <h3 className="font-display text-sm font-bold text-slate-900 mb-2 flex items-center gap-1.5">
          <Cloud className="w-4 h-4 text-[#1d4ed8]" />
          Publicación en la nube (para padres)
        </h3>
        <p className="text-xs text-slate-600 mb-3 leading-relaxed">
          {cloudAuthorized && cloudUserEmail
            ? `Sesión activa como ${cloudUserEmail}. Todos los cambios se sincronizan al instante con los celulares de los padres.`
            : cloudUserEmail
              ? `Sesión iniciada con ${cloudUserEmail}, pero esa cuenta no tiene permisos de administrador. Cambia a tu cuenta de Google de maestro para sincronizar.`
              : 'Inicia sesión con tu cuenta de Google de maestro para publicar tus cambios en la base de datos compartida en tiempo real.'}
        </p>
        {cloudSyncError && (
          <p className="mb-3 text-xs font-semibold text-[#b91c1c] bg-[#fee2e2] border border-red-200 px-3 py-2 rounded-lg">
            {cloudSyncError}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {!cloudAuthorized ? (
            <>
              <button
                type="button"
                disabled={cloudSyncing}
                onClick={onConnectCloud}
                className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1d4ed8] rounded-lg hover:bg-[#1e40af] transition-colors cursor-pointer disabled:opacity-60"
              >
                {cloudSyncing
                  ? 'Conectando...'
                  : cloudUserEmail
                    ? 'Cambiar cuenta de Google'
                    : 'Conectar Google para sincronizar'}
              </button>
              {cloudUserEmail && (
                <button
                  type="button"
                  onClick={onDisconnectCloud}
                  className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cerrar sesión
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={onDisconnectCloud}
              className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cerrar sesión Google
            </button>
          )}
        </div>
      </div>

      <div className="h-px bg-slate-200 my-5" />

      <div>
        <h3 className="font-display text-sm font-bold text-slate-900 mb-2.5">
          Respaldo de datos (JSON)
        </h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar respaldo (.json)
          </button>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer">
            <Upload className="w-4 h-4" />
            Importar respaldo (.json)
            <input type="file" accept=".json" onChange={handleFileChange} className="hidden" />
          </label>
        </div>
        {importFeedback && (
          <p
            className={`mt-2.5 text-xs font-semibold px-3 py-2 rounded-lg ${
              importFeedback.ok
                ? 'bg-[#dcfce7] text-[#15803d]'
                : 'bg-[#fee2e2] text-[#b91c1c]'
            }`}
          >
            {importFeedback.message}
          </p>
        )}
      </div>

      <div className="flex justify-end mt-6">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
        >
          Cerrar
        </button>
      </div>
    </ModalShell>
  );
}
