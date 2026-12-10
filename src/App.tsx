import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CloudUpload,
  Download,
  Lock,
  LogOut,
  Maximize2,
  Minimize2,
  Plus,
  Save,
  Search,
  Settings,
  Trophy,
  X,
} from 'lucide-react';
import { DuolingoModal } from './components/DuolingoModal';
import {
  LoginModal,
  SettingsModal,
  TaskEditModal,
  TaskViewModal,
} from './components/Modals';
import { SpreadsheetTable } from './components/SpreadsheetTable';
import {
  DEFAULT_PIN_HASH,
  DEFAULT_SETTINGS,
  hashPasscode,
  SUBJECTS,
  TRIMESTERS,
} from './data/initialData';
import { auth, googleProvider } from './firebase';
import {
  addStudentInCloud,
  addStudentsBulkInCloud,
  bootstrapCloudIfEmpty,
  checkCurrentUserIsAdmin,
  clearRosterInCloud,
  createTaskInCloud,
  deleteStudentInCloud,
  deleteTaskInCloud,
  formatCloudErrorMessage,
  getLocalPinHash,
  loadLocalCache,
  readCloudPinHash,
  sanitizeDuolingoEntry,
  sanitizeDuolingoRecords,
  sanitizeId,
  sanitizeSettings,
  saveCellGradeToCloud,
  saveCloudPinHash,
  saveDuolingoToCloud,
  saveLocalCache,
  saveSettingsToCloud,
  setLocalPinHash,
  subscribeToClassroom,
  syncFullStateToCloud,
  updateTaskMetadataInCloud,
} from './services/registerService';
import type {
  BackupPayload,
  DuolingoEntry,
  DuolingoRecordsMap,
  PublicSettings,
  Student,
  Subject,
  TaskItem,
  Trimester,
} from './types';
import {
  calcStudentSummary,
  exportTrimesterCsv,
  formatTimeHMS,
  getTodayISO,
} from './utils/calculations';

export default function App() {
  const initialCache = useMemo(() => loadLocalCache(), []);

  const [settings, setSettings] = useState<PublicSettings>(initialCache.settings);
  const [activeTrimester, setActiveTrimester] = useState<Trimester>(
    initialCache.settings.activeTrimester || 'Trimestre 2'
  );
  const [students, setStudents] = useState<Student[]>(initialCache.students);
  const [tasks, setTasks] = useState<TaskItem[]>(initialCache.tasks);
  const [duolingoRecords, setDuolingoRecords] = useState<DuolingoRecordsMap>(initialCache.duolingo);

  const [cloudInitialized, setCloudInitialized] = useState<boolean>(false);
  const [cloudUserEmail, setCloudUserEmail] = useState<string | null>(null);
  const [cloudAuthorized, setCloudAuthorized] = useState<boolean>(false);
  const [cloudSyncing, setCloudSyncing] = useState<boolean>(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);

  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [compactView, setCompactView] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [lastSavedTime, setLastSavedTime] = useState<string>(() => formatTimeHMS());

  // Modals
  const [loginOpen, setLoginOpen] = useState(false);
  const [viewingTaskId, setViewingTaskId] = useState<string | null>(null);
  const [taskEditOpen, setTaskEditOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [duolingoOpen, setDuolingoOpen] = useState(false);

  // Toast
  const [toastMessage, setToastMessage] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);

  // Refs for spreadsheet scroll & debounced cell writes
  const sheetContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pendingGradeTimersRef = useRef<Map<string, number>>(new Map());
  const pendingGradeOpsRef = useRef<Map<string, { taskId: string; studentId: number; value: number | null }>>(
    new Map()
  );
  const inFlightGradeOpsRef = useRef<Map<string, { taskId: string; studentId: number; value: number | null }>>(
    new Map()
  );
  const duolingoSaveTimerRef = useRef<number | null>(null);
  const duolingoPendingRef = useRef<DuolingoRecordsMap | null>(null);
  const duolingoInFlightRef = useRef<boolean>(false);
  const creatingTasksRef = useRef<Map<string, Promise<void>>>(new Map());
  const userPickedTrimesterRef = useRef<boolean>(false);
  const cloudInitializedRef = useRef<boolean>(false);
  const studentsSnapshotReceivedRef = useRef<boolean>(false);
  const tasksSnapshotReceivedRef = useRef<boolean>(false);
  const cloudStudentsRef = useRef<Student[]>([]);
  const cloudTasksRef = useRef<TaskItem[]>([]);
  const latestStateRef = useRef({ settings, students, tasks, duolingo: duolingoRecords });

  const getNextSafeStudentId = useCallback((curStudents: Student[], curTasks: TaskItem[]): number => {
    let maxId = 0;
    for (const s of curStudents) {
      if (s.id > maxId) maxId = s.id;
    }
    for (const t of curTasks) {
      for (const k of Object.keys(t.grades)) {
        const n = Number(k);
        if (Number.isInteger(n) && n > maxId && n < 10000) {
          maxId = n;
        }
      }
    }
    return Math.min(10000, maxId + 1);
  }, []);

  const cancelPendingGradeWrites = useCallback((filter?: { taskId?: string; studentId?: number }) => {
    for (const [key, op] of Array.from(pendingGradeOpsRef.current.entries())) {
      const matchTask = filter?.taskId === undefined || op.taskId === filter.taskId;
      const matchStudent = filter?.studentId === undefined || op.studentId === filter.studentId;
      if (matchTask && matchStudent) {
        const timer = pendingGradeTimersRef.current.get(key);
        if (timer !== undefined) window.clearTimeout(timer);
        pendingGradeTimersRef.current.delete(key);
        pendingGradeOpsRef.current.delete(key);
      }
    }
  }, []);

  const cancelPendingDuolingoWrite = useCallback(() => {
    if (duolingoSaveTimerRef.current !== null) {
      window.clearTimeout(duolingoSaveTimerRef.current);
      duolingoSaveTimerRef.current = null;
    }
    duolingoPendingRef.current = null;
  }, []);

  useEffect(() => {
    latestStateRef.current = { settings, students, tasks, duolingo: duolingoRecords };
  }, [settings, students, tasks, duolingoRecords]);

  useEffect(() => {
    cloudInitializedRef.current = cloudInitialized;
  }, [cloudInitialized]);

  const todayISO = getTodayISO();

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage('');
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Mirror state locally whenever it changes
  useEffect(() => {
    saveLocalCache({ settings, students, tasks, duolingo: duolingoRecords });
  }, [settings, students, tasks, duolingoRecords]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      try {
        if (user) {
          setCloudUserEmail(user.email);
          const authorized = await checkCurrentUserIsAdmin();
          setCloudAuthorized(authorized);
          if (authorized) {
            const remoteHash = await readCloudPinHash();
            if (remoteHash) setLocalPinHash(remoteHash);
          }
        } else {
          setCloudUserEmail(null);
          setCloudAuthorized(false);
        }
      } catch {
        setCloudAuthorized(false);
      }
    });
    return unsub;
  }, []);

  // Real-time Firestore subscriptions (public classroom view for parents & live sync for teacher)
  useEffect(() => {
    const applyRemoteTasksWithPending = (remoteTasks: TaskItem[]) => {
      const mergedOps = new Map<string, { taskId: string; studentId: number; value: number | null }>();
      for (const [k, op] of inFlightGradeOpsRef.current.entries()) {
        mergedOps.set(k, op);
      }
      for (const [k, op] of pendingGradeOpsRef.current.entries()) {
        mergedOps.set(k, op);
      }
      const activeOps = Array.from(mergedOps.values());
      if (activeOps.length === 0) {
        setTasks(remoteTasks);
        return;
      }
      const merged = remoteTasks.map((t) => {
        const matching = activeOps.filter((op) => op.taskId === t.id);
        if (matching.length === 0) return t;
        const nextGrades = { ...t.grades };
        for (const op of matching) {
          if (op.value === null) {
            delete nextGrades[String(op.studentId)];
          } else {
            nextGrades[String(op.studentId)] = op.value;
          }
        }
        return { ...t, grades: nextGrades };
      });
      setTasks(merged);
    };

    const sub = subscribeToClassroom({
      onSettings: (remoteSettings) => {
        if (remoteSettings && remoteSettings.initialized) {
          setCloudInitialized(true);
          cloudInitializedRef.current = true;
          setSettings(remoteSettings);
          if (!userPickedTrimesterRef.current) {
            setActiveTrimester(remoteSettings.activeTrimester);
          }
          if (studentsSnapshotReceivedRef.current) {
            setStudents(cloudStudentsRef.current);
          }
          if (tasksSnapshotReceivedRef.current) {
            applyRemoteTasksWithPending(cloudTasksRef.current);
          }
        } else {
          setCloudInitialized(false);
          cloudInitializedRef.current = false;
        }
      },
      onStudents: (remoteStudents) => {
        studentsSnapshotReceivedRef.current = true;
        cloudStudentsRef.current = remoteStudents;
        if (cloudInitializedRef.current || remoteStudents.length > 0) {
          setStudents(remoteStudents);
        }
      },
      onTasks: (remoteTasks) => {
        tasksSnapshotReceivedRef.current = true;
        cloudTasksRef.current = remoteTasks;
        if (cloudInitializedRef.current || remoteTasks.length > 0) {
          applyRemoteTasksWithPending(remoteTasks);
        }
      },
      onDuolingo: (remoteDuolingo) => {
        if (duolingoPendingRef.current !== null || duolingoInFlightRef.current) {
          return;
        }
        if (cloudInitializedRef.current || Object.keys(remoteDuolingo).length > 0) {
          setDuolingoRecords(remoteDuolingo);
        }
      },
      onError: (err) => {
        console.warn('Firestore subscription notice:', err);
      },
    });
    return () => sub.unsubscribe();
  }, []);

  const ensureCloudReadyForWrite = useCallback(async (): Promise<boolean> => {
    const authorized = await checkCurrentUserIsAdmin();
    setCloudAuthorized(authorized);
    if (!authorized) return false;
    if (!cloudInitializedRef.current) {
      const { settings: curSettings, students: curStudents, tasks: curTasks } = latestStateRef.current;
      const { ready } = await bootstrapCloudIfEmpty(curSettings, curStudents, curTasks);
      if (ready) {
        setCloudInitialized(true);
        cloudInitializedRef.current = true;
      }
      return ready;
    }
    return true;
  }, []);

  // Flush pending debounced grade writes to Firestore
  const flushPendingGradeWrites = useCallback(async () => {
    const ops = Array.from(pendingGradeOpsRef.current.entries());
    pendingGradeTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    pendingGradeTimersRef.current.clear();
    pendingGradeOpsRef.current.clear();

    if (ops.length === 0) return;
    const ready = await ensureCloudReadyForWrite();
    if (!ready) return;

    await Promise.all(
      ops.map(async ([opKey, op]) => {
        inFlightGradeOpsRef.current.set(opKey, op);
        try {
          const creating = creatingTasksRef.current.get(op.taskId);
          if (creating) await creating;
          const fallbackTask = latestStateRef.current.tasks.find((t) => t.id === op.taskId);
          await saveCellGradeToCloud(op.taskId, op.studentId, op.value, fallbackTask);
        } finally {
          if (inFlightGradeOpsRef.current.get(opKey) === op) {
            inFlightGradeOpsRef.current.delete(opKey);
          }
        }
      })
    );
  }, [ensureCloudReadyForWrite]);

  const flushPendingDuolingoWrite = useCallback(async () => {
    const pending = duolingoPendingRef.current;
    if (duolingoSaveTimerRef.current !== null) {
      window.clearTimeout(duolingoSaveTimerRef.current);
      duolingoSaveTimerRef.current = null;
    }
    duolingoPendingRef.current = null;
    if (!pending) return;

    const ready = await ensureCloudReadyForWrite();
    if (!ready) return;

    duolingoInFlightRef.current = true;
    try {
      await saveDuolingoToCloud(pending);
    } finally {
      duolingoInFlightRef.current = false;
    }
  }, [ensureCloudReadyForWrite]);

  // Derived data for active trimester
  const trimesterTasks = useMemo(() => {
    return tasks
      .filter((t) => t.trimester === activeTrimester)
      .sort((a, b) => (a.number || 0) - (b.number || 0));
  }, [tasks, activeTrimester]);

  const sortedStudents = useMemo(() => {
    return [...students].sort((a, b) => a.listNumber - b.listNumber);
  }, [students]);

  const visibleStudents = useMemo(() => {
    const normalizeText = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const q = normalizeText(searchQuery.trim());
    if (!q) return sortedStudents;
    return sortedStudents.filter(
      (st) =>
        String(st.listNumber) === q ||
        `#${st.listNumber}` === q ||
        normalizeText(st.name).includes(q)
    );
  }, [sortedStudents, searchQuery]);

  const viewingTask = useMemo(
    () => (viewingTaskId ? tasks.find((t) => t.id === viewingTaskId) || null : null),
    [tasks, viewingTaskId]
  );

  const nextTaskNumber = useMemo(() => {
    if (trimesterTasks.length === 0) return 1;
    return Math.max(...trimesterTasks.map((t) => t.number || 0)) + 1;
  }, [trimesterTasks]);

  const nextStudentNumber = useMemo(() => {
    if (students.length === 0) return 1;
    return Math.max(...students.map((s) => s.listNumber)) + 1;
  }, [students]);

  // Parent single-student summary & today alert
  const singleStudentInfo = useMemo(() => {
    if (isAdmin || visibleStudents.length !== 1 || trimesterTasks.length === 0) return null;
    const st = visibleStudents[0];
    const sum = calcStudentSummary(
      st.id,
      trimesterTasks,
      settings.maxPoints,
      settings.gradingMode,
      todayISO
    );
    return { student: st, summary: sum };
  }, [isAdmin, visibleStudents, trimesterTasks, settings.maxPoints, settings.gradingMode, todayISO]);

  // ==========================
  // ACTIONS
  // ==========================
  const scrollToLatestTask = useCallback(() => {
    const el = sheetContainerRef.current;
    if (!el) return;
    el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
  }, []);

  const handleFinishSearchGrade = useCallback(() => {
    setSearchQuery('');
    searchInputRef.current?.focus();
    window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  }, []);

  const connectGoogleForCloud = useCallback(async (): Promise<boolean> => {
    setCloudSyncError(null);
    setCloudSyncing(true);
    try {
      // Must be the first call inside the click handler so browsers never block the Google popup
      const cred = await signInWithPopup(auth, googleProvider);
      setCloudUserEmail(cred.user.email);
      const authorized = await checkCurrentUserIsAdmin();
      setCloudAuthorized(authorized);
      if (authorized) {
        const { settings: s, students: st, tasks: tk, duolingo: dl } = latestStateRef.current;
        const { ready, freshlySeeded } = await bootstrapCloudIfEmpty(s, st, tk);
        if (ready) {
          setCloudInitialized(true);
          cloudInitializedRef.current = true;
          if (!freshlySeeded) {
            await syncFullStateToCloud(s, st, tk, dl);
          } else if (Object.keys(dl).length > 0) {
            try {
              await saveDuolingoToCloud(dl);
            } catch {
              // Non-fatal if Firestore rules haven't added duolingo/classroom yet
            }
          }
          setLastSavedTime(formatTimeHMS());
          setCloudSyncError(null);
          showToast('✓ Sincronizado con Google. Los padres ya pueden ver los cambios.');
          return true;
        }
        return false;
      } else {
        const msg = `La cuenta ${cred.user.email || 'seleccionada'} no tiene permisos de maestro. Selecciona tu cuenta de maestro.`;
        setCloudSyncError(msg);
        showToast(msg);
        return false;
      }
    } catch (err) {
      const msg = formatCloudErrorMessage(err);
      setCloudSyncError(msg);
      showToast(msg);
      return false;
    } finally {
      setCloudSyncing(false);
    }
  }, [showToast]);

  const handleLoginWithGoogle = useCallback(async (): Promise<boolean> => {
    const ok = await connectGoogleForCloud();
    if (ok) {
      setLoginOpen(false);
      setIsAdmin(true);
    }
    return ok;
  }, [connectGoogleForCloud]);

  const handleDisconnectCloud = useCallback(async () => {
    try {
      await signOut(auth);
    } catch {
      // Clear local session state even if network signOut fails
    }
    setCloudUserEmail(null);
    setCloudAuthorized(false);
    setCloudSyncError(null);
    showToast('Sesión de Google cerrada.');
  }, [showToast]);

  const handleVerifyTeacherPassword = useCallback(
    async (entered: string): Promise<boolean> => {
      const enteredHash = await hashPasscode(entered);
      const storedLocal = getLocalPinHash();
      const expectedHash = storedLocal || DEFAULT_PIN_HASH;

      if (enteredHash !== expectedHash) {
        return false;
      }

      setLoginOpen(false);
      setIsAdmin(true);

      if (auth.currentUser) {
        const authorized = await checkCurrentUserIsAdmin();
        setCloudAuthorized(authorized);
        if (authorized) {
          showToast('Modo Maestro activado y sincronizado con la nube.');
          if (!cloudInitializedRef.current) {
            try {
              await ensureCloudReadyForWrite();
            } catch (err) {
              const msg = formatCloudErrorMessage(err);
              setCloudSyncError(msg);
              showToast(msg);
            }
          }
          return true;
        }
      }

      showToast('Modo Maestro activado. Haz clic en "Nube" para conectar Google.');
      return true;
    },
    [ensureCloudReadyForWrite, showToast]
  );

  const handleTrimesterChange = useCallback(
    async (nextTrimester: Trimester) => {
      userPickedTrimesterRef.current = true;
      setActiveTrimester(nextTrimester);
      if (isAdmin) {
        const nextSettings: PublicSettings = { ...settings, activeTrimester: nextTrimester };
        setSettings(nextSettings);
        setLastSavedTime(formatTimeHMS());
        try {
          if (await ensureCloudReadyForWrite()) {
            await saveSettingsToCloud(nextSettings);
          }
        } catch {
          showToast('Trimestre actualizado localmente.');
        }
      }
    },
    [isAdmin, settings, ensureCloudReadyForWrite, showToast]
  );

  const handleCommitGrade = useCallback(
    (taskId: string, studentId: number, value: number | null) => {
      const nextTasks = latestStateRef.current.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const nextGrades = { ...t.grades };
        if (value === null) {
          delete nextGrades[String(studentId)];
        } else {
          nextGrades[String(studentId)] = value;
        }
        return { ...t, grades: nextGrades };
      });
      latestStateRef.current = { ...latestStateRef.current, tasks: nextTasks };
      setTasks(nextTasks);
      setLastSavedTime(formatTimeHMS());

      const opKey = `${taskId}__${studentId}`;
      pendingGradeOpsRef.current.set(opKey, { taskId, studentId, value });
      const existingTimer = pendingGradeTimersRef.current.get(opKey);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }
      const timer = window.setTimeout(async () => {
        const op = pendingGradeOpsRef.current.get(opKey);
        pendingGradeOpsRef.current.delete(opKey);
        pendingGradeTimersRef.current.delete(opKey);
        if (!op) return;
        inFlightGradeOpsRef.current.set(opKey, op);
        try {
          if (await ensureCloudReadyForWrite()) {
            const creating = creatingTasksRef.current.get(op.taskId);
            if (creating) await creating;
            const fallbackTask = latestStateRef.current.tasks.find((t) => t.id === op.taskId);
            await saveCellGradeToCloud(op.taskId, op.studentId, op.value, fallbackTask);
            setLastSavedTime(formatTimeHMS());
          }
        } catch {
          showToast('Guardado localmente (revisa conexión a la nube).');
        } finally {
          if (inFlightGradeOpsRef.current.get(opKey) === op) {
            inFlightGradeOpsRef.current.delete(opKey);
          }
        }
      }, 650);
      pendingGradeTimersRef.current.set(opKey, timer);
    },
    [ensureCloudReadyForWrite, showToast]
  );

  const handleUpdateDuolingoEntry = useCallback(
    (studentId: number, patch: Partial<DuolingoEntry>) => {
      if (!isAdmin) return;
      const key = String(studentId);
      const currentMap = latestStateRef.current.duolingo;
      const prevEntry = currentMap[key] || {
        english: 0,
        math: 0,
        music: 0,
        chess: 0,
        manga: '',
        mangaCount: 0,
      };
      const merged = sanitizeDuolingoEntry({ ...prevEntry, ...patch });
      const nextMap: DuolingoRecordsMap = { ...currentMap };
      if (
        merged.english === 0 &&
        merged.math === 0 &&
        merged.music === 0 &&
        merged.chess === 0 &&
        merged.mangaCount === 0 &&
        merged.manga.length === 0
      ) {
        delete nextMap[key];
      } else {
        nextMap[key] = merged;
      }

      latestStateRef.current = { ...latestStateRef.current, duolingo: nextMap };
      setDuolingoRecords(nextMap);
      setLastSavedTime(formatTimeHMS());

      duolingoPendingRef.current = nextMap;
      if (duolingoSaveTimerRef.current !== null) {
        window.clearTimeout(duolingoSaveTimerRef.current);
      }
      duolingoSaveTimerRef.current = window.setTimeout(async () => {
        const snapshotToSave = duolingoPendingRef.current;
        duolingoPendingRef.current = null;
        duolingoSaveTimerRef.current = null;
        if (!snapshotToSave) return;

        duolingoInFlightRef.current = true;
        try {
          if (await ensureCloudReadyForWrite()) {
            await saveDuolingoToCloud(snapshotToSave);
            setLastSavedTime(formatTimeHMS());
          }
        } catch {
          showToast('Puntos Duolingo guardados localmente (revisa conexión o reglas de la nube).');
        } finally {
          duolingoInFlightRef.current = false;
        }
      }, 500);
    },
    [ensureCloudReadyForWrite, isAdmin, showToast]
  );

  const handleManualSave = useCallback(async () => {
    if (
      document.activeElement instanceof HTMLInputElement ||
      document.activeElement instanceof HTMLTextAreaElement
    ) {
      document.activeElement.blur();
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
    setCloudSyncing(true);
    try {
      const authorized = await checkCurrentUserIsAdmin();
      setCloudAuthorized(authorized);
      if (authorized) {
        // Cancel individual debounced cell timers because syncFullStateToCloud writes the complete latest state atomically
        cancelPendingGradeWrites();
        cancelPendingDuolingoWrite();
        await Promise.allSettled(Array.from(creatingTasksRef.current.values()));
        const { settings: s, students: st, tasks: tk, duolingo: dl } = latestStateRef.current;
        await syncFullStateToCloud(s, st, tk, dl);
        setCloudInitialized(true);
        cloudInitializedRef.current = true;
        setCloudSyncError(null);
        setLastSavedTime(formatTimeHMS());
        showToast('✓ Todos los cambios han sido guardados en la nube.');
      } else {
        setLastSavedTime(formatTimeHMS());
        showToast('✓ Guardado localmente. Pulsa "Nube" para conectar Google.');
      }
    } catch (err) {
      setLastSavedTime(formatTimeHMS());
      const msg = formatCloudErrorMessage(err);
      setCloudSyncError(msg);
      showToast(msg);
    } finally {
      setCloudSyncing(false);
    }
  }, [cancelPendingDuolingoWrite, cancelPendingGradeWrites, showToast]);

  const handleSaveTaskModal = useCallback(
    async (payload: {
      id?: string;
      title: string;
      date: string;
      subject: Subject;
      description: string;
    }) => {
      if (!isAdmin) return;
      setTaskEditOpen(false);

      if (payload.id) {
        const existing = latestStateRef.current.tasks.find((t) => t.id === payload.id);
        if (!existing) {
          setEditingTask(null);
          return;
        }
        const updatedTask: TaskItem = {
          ...existing,
          title: payload.title,
          date: payload.date,
          subject: payload.subject,
          description: payload.description,
        };
        setTasks((prev) => prev.map((t) => (t.id === updatedTask.id ? updatedTask : t)));
        setLastSavedTime(formatTimeHMS());
        showToast('Tarea actualizada.');
        try {
          if (await ensureCloudReadyForWrite()) {
            await updateTaskMetadataInCloud(updatedTask);
          }
        } catch {
          showToast('Tarea actualizada localmente (revisa conexión a la nube).');
        }
      } else {
        const newId = sanitizeId(`task_${Date.now()}_${Math.floor(Math.random() * 1000)}`, 'task');
        const newTask: TaskItem = {
          id: newId,
          number: nextTaskNumber,
          trimester: activeTrimester,
          date: payload.date,
          subject: payload.subject,
          title: payload.title,
          description: payload.description,
          grades: {}, // Always created completely empty
        };
        setTasks((prev) => [...prev, newTask]);
        setLastSavedTime(formatTimeHMS());
        showToast(`Columna T${newTask.number} agregada (vacía).`);
        window.setTimeout(scrollToLatestTask, 80);

        const createPromise = (async () => {
          if (await ensureCloudReadyForWrite()) {
            await createTaskInCloud(newTask);
          }
        })().finally(() => {
          creatingTasksRef.current.delete(newTask.id);
        });
        creatingTasksRef.current.set(newTask.id, createPromise);
        try {
          await createPromise;
        } catch {
          showToast('Columna agregada localmente (revisa conexión a la nube).');
        }
      }
      setEditingTask(null);
    },
    [activeTrimester, ensureCloudReadyForWrite, isAdmin, nextTaskNumber, scrollToLatestTask, showToast]
  );

  const handleDeleteTask = useCallback(
    async (task: TaskItem) => {
      if (!isAdmin) return;
      cancelPendingGradeWrites({ taskId: task.id });
      setViewingTaskId(null);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      setLastSavedTime(formatTimeHMS());
      showToast(`Columna T${task.number} eliminada.`);
      try {
        if (await ensureCloudReadyForWrite()) {
          await deleteTaskInCloud(task.id);
        }
      } catch {
        showToast('Columna eliminada localmente (revisa conexión a la nube).');
      }
    },
    [cancelPendingGradeWrites, ensureCloudReadyForWrite, isAdmin, showToast]
  );

  const handleSaveSettings = useCallback(
    async (
      updates: Pick<PublicSettings, 'groupName' | 'cycleName' | 'maxPoints' | 'gradingMode'>,
      newPassword: string
    ) => {
      if (!isAdmin) return;
      const nextSettings: PublicSettings = {
        ...settings,
        groupName: updates.groupName,
        cycleName: updates.cycleName,
        maxPoints: updates.maxPoints,
        gradingMode: updates.gradingMode,
        initialized: true,
      };
      setSettings(nextSettings);
      setLastSavedTime(formatTimeHMS());

      let nextPinHash: string | null = null;
      if (newPassword.length >= 4) {
        nextPinHash = await hashPasscode(newPassword);
        setLocalPinHash(nextPinHash);
      }

      try {
        if (await ensureCloudReadyForWrite()) {
          await saveSettingsToCloud(nextSettings);
          if (nextPinHash) {
            await saveCloudPinHash(nextPinHash);
          }
        }
        showToast('Ajustes guardados.');
      } catch {
        showToast('Ajustes guardados localmente (revisa conexión a la nube).');
      }
    },
    [ensureCloudReadyForWrite, isAdmin, settings, showToast]
  );

  const handleAddStudent = useCallback(
    async (listNumber: number, name: string) => {
      if (!isAdmin) return;
      if (students.length >= 200) {
        showToast('Se alcanzó el máximo de 200 alumnos.');
        return;
      }
      const nextId = getNextSafeStudentId(students, tasks);
      const newStudent: Student = {
        docId: `s_${nextId}`,
        id: nextId,
        listNumber,
        name,
      };
      setSettings((prev) => ({ ...prev, initialized: true }));
      setStudents((prev) => [...prev, newStudent]);
      setLastSavedTime(formatTimeHMS());
      showToast(`Alumno #${listNumber} ${name} agregado.`);
      try {
        if (await ensureCloudReadyForWrite()) {
          await addStudentInCloud(newStudent);
        }
      } catch {
        showToast('Alumno agregado localmente (revisa conexión a la nube).');
      }
    },
    [ensureCloudReadyForWrite, getNextSafeStudentId, isAdmin, showToast, students, tasks]
  );

  const handleAddStudentsBulk = useCallback(
    async (names: string[]) => {
      if (!isAdmin || names.length === 0) return;
      const firstId = getNextSafeStudentId(students, tasks);
      const maxListNum = students.length > 0 ? Math.max(...students.map((s) => s.listNumber)) : 0;
      const availableSlots = Math.max(0, 200 - students.length);
      const batchNames = names.slice(0, availableSlots);
      if (batchNames.length === 0) {
        showToast('Se alcanzó el máximo de 200 alumnos.');
        return;
      }

      const added: Student[] = batchNames.map((name, idx) => {
        const id = Math.min(10000, firstId + idx);
        return {
          docId: `s_${id}`,
          id,
          listNumber: Math.min(200, maxListNum + idx + 1),
          name,
        };
      });

      setSettings((prev) => ({ ...prev, initialized: true }));
      setStudents((prev) => [...prev, ...added]);
      setLastSavedTime(formatTimeHMS());
      showToast(`${added.length} alumnos agregados a la lista.`);

      try {
        if (await ensureCloudReadyForWrite()) {
          await addStudentsBulkInCloud(added);
        }
      } catch {
        showToast('Alumnos agregados localmente (revisa conexión a la nube).');
      }
    },
    [ensureCloudReadyForWrite, getNextSafeStudentId, isAdmin, showToast, students, tasks]
  );

  const handleDeleteStudent = useCallback(
    async (student: Student) => {
      if (!isAdmin) return;
      cancelPendingGradeWrites({ studentId: student.id });
      const studentKey = String(student.id);
      const hadDuolingo = Object.prototype.hasOwnProperty.call(
        latestStateRef.current.duolingo,
        studentKey
      );
      let nextDuolingo = latestStateRef.current.duolingo;
      if (hadDuolingo) {
        nextDuolingo = { ...latestStateRef.current.duolingo };
        delete nextDuolingo[studentKey];
        latestStateRef.current = { ...latestStateRef.current, duolingo: nextDuolingo };
        setDuolingoRecords(nextDuolingo);
      }
      setSettings((prev) => ({ ...prev, initialized: true }));
      setStudents((prev) => prev.filter((s) => s.docId !== student.docId));
      setLastSavedTime(formatTimeHMS());
      showToast(`Alumno #${student.listNumber} ${student.name} eliminado.`);
      try {
        if (await ensureCloudReadyForWrite()) {
          await deleteStudentInCloud(student.docId);
          if (hadDuolingo) {
            try {
              await saveDuolingoToCloud(nextDuolingo);
            } catch {
              // Non-fatal if duolingo rules aren't configured yet
            }
          }
        }
      } catch {
        showToast('Alumno eliminado localmente (revisa conexión a la nube).');
      }
    },
    [cancelPendingGradeWrites, ensureCloudReadyForWrite, isAdmin, showToast]
  );

  const handleClearAllStudents = useCallback(
    async (alsoClearTasks: boolean) => {
      if (!isAdmin) return;
      cancelPendingGradeWrites();
      cancelPendingDuolingoWrite();

      const studentDocIds = students.map((s) => s.docId);
      const taskIdsToDelete = alsoClearTasks ? tasks.map((t) => t.id) : [];
      const clearedTasks: TaskItem[] = alsoClearTasks
        ? []
        : tasks.map((t) => ({ ...t, grades: {} }));

      const nextSettings: PublicSettings = { ...settings, initialized: true };
      setSettings(nextSettings);
      setStudents([]);
      setTasks(clearedTasks);
      setDuolingoRecords({});
      setLastSavedTime(formatTimeHMS());
      showToast(
        alsoClearTasks
          ? 'Nuevo grupo iniciado: alumnos y tareas borrados.'
          : 'Lista de alumnos vaciada. Ya puedes agregar el nuevo grupo.'
      );

      try {
        if (await checkCurrentUserIsAdmin()) {
          if (alsoClearTasks) {
            if (!cloudInitializedRef.current) {
              await saveSettingsToCloud(nextSettings);
              setCloudInitialized(true);
              cloudInitializedRef.current = true;
            }
            const remoteStudentIds = Array.from(
              new Set([...studentDocIds, ...cloudStudentsRef.current.map((s) => s.docId)])
            );
            const remoteTaskIds = Array.from(
              new Set([...taskIdsToDelete, ...cloudTasksRef.current.map((t) => t.id)])
            );
            await clearRosterInCloud(remoteStudentIds, remoteTaskIds);
            try {
              await saveDuolingoToCloud({});
            } catch {
              // Ignore if duolingo rules aren't configured yet
            }
          } else {
            await syncFullStateToCloud(nextSettings, [], clearedTasks, {});
            setCloudInitialized(true);
            cloudInitializedRef.current = true;
          }
        }
      } catch (err) {
        const msg = formatCloudErrorMessage(err);
        setCloudSyncError(msg);
        showToast(msg);
      }
    },
    [cancelPendingDuolingoWrite, cancelPendingGradeWrites, isAdmin, settings, showToast, students, tasks]
  );

  const handleExportJson = useCallback(() => {
    const records: Record<string, Record<string, number>> = {};
    for (const t of tasks) {
      records[t.id] = { ...t.grades };
    }
    const backup: BackupPayload = {
      settings,
      students: students.map((s) => ({ id: s.id, listNumber: s.listNumber, name: s.name })),
      tasks: tasks.map((t) => ({
        id: t.id,
        number: t.number,
        trimester: t.trimester,
        date: t.date,
        subject: t.subject,
        title: t.title,
        description: t.description,
      })),
      records,
      duolingo: duolingoRecords,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `respaldo_tareas_${getTodayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Respaldo JSON descargado.');
  }, [duolingoRecords, settings, showToast, students, tasks]);

  const handleImportJson = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      if (!isAdmin) {
        return { ok: false, message: 'Solo el maestro puede importar respaldos.' };
      }
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as Partial<BackupPayload>;
        if (!parsed || !Array.isArray(parsed.students) || !Array.isArray(parsed.tasks)) {
          return { ok: false, message: 'El archivo no tiene el formato de respaldo válido.' };
        }

        cancelPendingGradeWrites();
        cancelPendingDuolingoWrite();

        const nextSettings = sanitizeSettings({
          ...DEFAULT_SETTINGS,
          ...(parsed.settings || {}),
          initialized: true,
        });

        const usedStudentIds = new Set<number>();
        const nextStudents: Student[] = parsed.students.slice(0, 200).map((s, idx) => {
          let id = Math.max(1, Math.min(10000, Math.round(Number(s.id) || idx + 1)));
          while (usedStudentIds.has(id) && id < 10000) id += 1;
          if (usedStudentIds.has(id)) {
            id = 1;
            while (usedStudentIds.has(id) && id < 10000) id += 1;
          }
          usedStudentIds.add(id);
          return {
            docId: `s_${id}`,
            id,
            listNumber: Math.max(1, Math.min(200, Math.round(Number(s.listNumber) || idx + 1))),
            name: String(s.name || 'ALUMNO').trim().slice(0, 100) || 'ALUMNO',
          };
        });

        const recordsMap = parsed.records || {};
        const usedTaskIds = new Set<string>();
        const nextTasks: TaskItem[] = parsed.tasks.slice(0, 400).map((t, idx) => {
          let id = sanitizeId(String(t.id || `task_${idx + 1}`), 'task');
          if (usedTaskIds.has(id)) {
            id = sanitizeId(`${id}_${idx + 1}`, 'task');
          }
          usedTaskIds.add(id);
          const rawGrades =
            (t as unknown as { grades?: Record<string, number> }).grades ||
            recordsMap[t.id] ||
            {};
          const cleanGrades: Record<string, number> = {};
          for (const [k, v] of Object.entries(rawGrades)) {
            const num = Number(v);
            if (!Number.isNaN(num) && num >= 0 && num <= 10) {
              cleanGrades[String(k)] = Math.round(num * 10) / 10;
            }
          }
          return {
            id,
            number: Math.max(1, Math.min(500, Math.round(Number(t.number) || idx + 1))),
            trimester: TRIMESTERS.includes(t.trimester as Trimester)
              ? (t.trimester as Trimester)
              : 'Trimestre 2',
            date: typeof t.date === 'string' && /^(|[0-9]{4}-[0-9]{2}-[0-9]{2})$/.test(t.date) ? t.date : '',
            subject: SUBJECTS.includes(t.subject as Subject) ? (t.subject as Subject) : 'General',
            title: String(t.title || `Tarea ${idx + 1}`).trim().slice(0, 100) || `Tarea ${idx + 1}`,
            description: String(t.description || '').trim().slice(0, 2000),
            grades: cleanGrades,
          };
        });

        const nextDuolingo = parsed.duolingo
          ? sanitizeDuolingoRecords(parsed.duolingo)
          : latestStateRef.current.duolingo;

        latestStateRef.current = {
          settings: nextSettings,
          students: nextStudents,
          tasks: nextTasks,
          duolingo: nextDuolingo,
        };
        setSettings(nextSettings);
        setActiveTrimester(nextSettings.activeTrimester);
        setStudents(nextStudents);
        setTasks(nextTasks);
        setDuolingoRecords(nextDuolingo);
        setLastSavedTime(formatTimeHMS());

        try {
          if (await checkCurrentUserIsAdmin()) {
            await syncFullStateToCloud(nextSettings, nextStudents, nextTasks, nextDuolingo);
            setCloudInitialized(true);
            cloudInitializedRef.current = true;
          }
        } catch (cloudErr) {
          const msg = formatCloudErrorMessage(cloudErr);
          setCloudSyncError(msg);
          showToast('Respaldo restaurado localmente (revisa conexión a la nube).');
          return {
            ok: true,
            message: 'Respaldo restaurado localmente. Pulsa "Guardar" cuando tengas conexión para subirlo a la nube.',
          };
        }

        showToast('Respaldo restaurado correctamente.');
        return { ok: true, message: 'Respaldo restaurado correctamente.' };
      } catch {
        return { ok: false, message: 'No se pudo leer el archivo JSON.' };
      }
    },
    [cancelPendingDuolingoWrite, cancelPendingGradeWrites, isAdmin, showToast]
  );

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-slate-100 text-slate-900">
      {/* Top Bar: Blue Gradient (#1e3a8a to #1d4ed8) */}
      <header className="no-print shrink-0 z-40 bg-gradient-to-br from-[#1e3a8a] to-[#1d4ed8] text-white px-3 sm:px-4 py-1.5 shadow-md">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-xs sm:text-sm font-bold tracking-tight leading-tight truncate">
              REGISTRO DE TAREAS — {settings.groupName}
            </h1>
            <p className="text-[10.5px] sm:text-[11px] text-blue-100/90 truncate">
              {settings.schoolName} · {settings.cycleName}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isAdmin) {
                void flushPendingGradeWrites().catch(() => {});
                void flushPendingDuolingoWrite().catch(() => {});
                setIsAdmin(false);
                showToast('Vista de padres activada.');
              } else {
                setLoginOpen(true);
              }
            }}
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-white text-[#1e3a8a] text-xs font-bold hover:bg-slate-100 active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer shadow-sm"
          >
            {isAdmin ? (
              <>
                <LogOut className="w-3.5 h-3.5" />
                Salir de Maestro
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                Acceso Maestro
              </>
            )}
          </button>
        </div>
      </header>

      {/* Toolbar (Single-Line Layout) */}
      <div className="no-print shrink-0 z-30 bg-white border-b border-slate-300 px-2 sm:px-3 py-1.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto">
        <div className="relative shrink-0 w-[135px] sm:w-[165px] xl:w-[205px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const el = sheetContainerRef.current;
                if (!el) return;
                el.scrollLeft = el.scrollWidth;
                if (visibleStudents.length > 0 && trimesterTasks.length > 0) {
                  const lastColIdx = trimesterTasks.length - 1;
                  const target = el.querySelector<HTMLElement>(
                    `[data-excel-row="0"][data-excel-col="${lastColIdx}"]`
                  );
                  if (target) {
                    target.focus({ preventScroll: true });
                    if (target instanceof HTMLInputElement) {
                      target.select();
                    }
                    el.scrollLeft = el.scrollWidth;
                  }
                }
              } else if (e.key === 'Escape' && searchQuery) {
                e.preventDefault();
                setSearchQuery('');
              }
            }}
            placeholder="Buscar alumno..."
            autoComplete="off"
            aria-label="Buscar alumno"
            className={`w-full pl-7 ${
              searchQuery ? 'pr-6' : 'pr-2'
            } py-1 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-blue-100`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                searchInputRef.current?.focus();
              }}
              title="Borrar búsqueda"
              aria-label="Borrar búsqueda"
              className="absolute right-1 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <select
          value={activeTrimester}
          onChange={(e) => void handleTrimesterChange(e.target.value as Trimester)}
          aria-label="Seleccionar trimestre"
          className="shrink-0 px-1.5 py-1 text-xs font-semibold bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-[#1d4ed8] cursor-pointer"
        >
          {TRIMESTERS.map((tri) => (
            <option key={tri} value={tri}>
              {tri}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={scrollToLatestTask}
          title="Ir a la última columna de tarea"
          className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
        >
          Última tarea
          <ArrowRight className="w-3 h-3" />
        </button>

        <button
          type="button"
          onClick={() => setCompactView((v) => !v)}
          title={compactView ? 'Cambiar a filas más amplias' : `Ver los ${students.length} alumnos en pantalla`}
          className="hidden md:inline-flex shrink-0 items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
        >
          {compactView ? (
            <>
              <Maximize2 className="w-3 h-3" />
              Ampliar filas
            </>
          ) : (
            <>
              <Minimize2 className="w-3 h-3" />
              Compactar
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => setDuolingoOpen(true)}
          title="Pasaporte Duolingo XP y Viernes de Lectura (ranking del grupo)"
          className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-xs font-bold text-[#15803d] bg-[#f0fdf4] border border-[#86efac] rounded-md hover:bg-[#dcfce7] transition-colors whitespace-nowrap cursor-pointer"
        >
          <Trophy className="w-3.5 h-3.5 text-[#58cc02]" />
          Duolingo XP
        </button>

        {/* Teacher-Only Controls (Same Line) */}
        {isAdmin && (
          <>
            <span className="h-4 w-px bg-slate-200 shrink-0 mx-0.5" aria-hidden="true" />

            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setTaskEditOpen(true);
              }}
              title="Agregar nueva columna de tarea"
              className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-white bg-[#1d4ed8] rounded-md hover:bg-[#1e40af] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              Nueva tarea
            </button>

            <button
              type="button"
              disabled={cloudSyncing}
              onClick={() => void handleManualSave()}
              title={`Guardar cambios (último guardado: ${lastSavedTime})`}
              className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold bg-[#dcfce7] border border-[#86efac] text-[#166534] rounded-md hover:bg-[#bbf7d0] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {cloudSyncing ? 'Guardando...' : 'Guardar'}
            </button>

            <span
              title={`Guardado a las ${lastSavedTime}`}
              className="hidden xl:inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#15803d] font-numeric whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              {lastSavedTime}
            </span>

            {!cloudAuthorized && (
              <button
                type="button"
                disabled={cloudSyncing}
                onClick={() => void connectGoogleForCloud()}
                title="Conectar cuenta Google de Maestro para publicar cambios a padres en vivo"
                className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-[#1e3a8a] bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                {cloudSyncing ? 'Conectando...' : 'Nube'}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                exportTrimesterCsv(
                  students,
                  trimesterTasks,
                  activeTrimester,
                  settings.maxPoints,
                  settings.gradingMode
                );
                showToast('Lista exportada para Excel (.csv).');
              }}
              title="Exportar lista a Excel (.csv)"
              className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Excel
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Ajustes del grupo, alumnos y respaldos"
              className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              Ajustes
            </button>
          </>
        )}
      </div>

      {/* Contextual Strip (Empty Trimester or Parent Single-Student Today Alert / Summary) */}
      {trimesterTasks.length === 0 ? (
        <div className="no-print shrink-0 bg-blue-50 border-b border-blue-200 text-[#1e3a8a] px-4 py-2 text-xs sm:text-[13px] flex flex-wrap items-center justify-between gap-2">
          {isAdmin ? (
            <span>
              Aún no hay columnas de tareas en <strong>{activeTrimester}</strong>. Haz clic en{' '}
              <strong>Nueva tarea</strong> para comenzar con la Tarea 1.
            </span>
          ) : (
            <span>
              Aún no hay tareas registradas en <strong>{activeTrimester}</strong>.
            </span>
          )}
        </div>
      ) : singleStudentInfo ? (
        singleStudentInfo.summary.missingTodayCount > 0 ? (
          <div className="no-print shrink-0 bg-[#fee2e2] border-b border-red-200 text-[#991b1b] px-4 py-2.5 text-xs sm:text-[13px] flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#b91c1c]" />
            <span>
              <strong>Atención:</strong> {singleStudentInfo.student.name} no entregó{' '}
              {singleStudentInfo.summary.missingTodayCount === 1
                ? 'la tarea de HOY'
                : `${singleStudentInfo.summary.missingTodayCount} tareas de HOY`}{' '}
              (calificación <strong>0</strong>).
            </span>
          </div>
        ) : (
          <div className="no-print shrink-0 bg-blue-50 border-b border-blue-200 text-[#1e3a8a] px-4 py-2 text-xs sm:text-[13px] flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <strong className="font-numeric">#{singleStudentInfo.student.listNumber}</strong>
            <strong>{singleStudentInfo.student.name}</strong>
            <span aria-hidden="true">·</span>
            <span className="font-numeric">
              {singleStudentInfo.summary.deliveredCount} de {singleStudentInfo.summary.total} tareas entregadas
            </span>
            <span aria-hidden="true">·</span>
            <strong className="font-numeric">
              {singleStudentInfo.summary.points.toFixed(1)} / {settings.maxPoints} pts
            </strong>
          </div>
        )
      ) : null}

      {/* Main Excel-like Spreadsheet */}
      <SpreadsheetTable
        containerRef={sheetContainerRef}
        students={visibleStudents}
        totalStudentCount={students.length}
        tasks={trimesterTasks}
        todayISO={todayISO}
        isAdmin={isAdmin}
        compactView={compactView}
        maxPoints={settings.maxPoints}
        gradingMode={settings.gradingMode}
        searchQuery={searchQuery}
        onViewTask={(taskId) => setViewingTaskId(taskId)}
        onOpenNewTask={() => {
          setEditingTask(null);
          setTaskEditOpen(true);
        }}
        onCommitGrade={handleCommitGrade}
        onInvalidGrade={(msg) => showToast(msg)}
        onFinishSearchGrade={handleFinishSearchGrade}
      />

      {/* Footer Legend */}
      <footer className="no-print shrink-0 bg-white border-t border-slate-300 px-3 sm:px-4 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#dcfce7] border border-[#15803d] inline-block" />
            <span className="font-numeric">8 – 10</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#fef3c7] border border-[#b45309] inline-block" />
            <span className="font-numeric">6 – 7.9</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#fee2e2] border border-[#b91c1c] inline-block" />
            <span className="font-numeric">0 – 5.9</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#fef9c3] border border-[#eab308] inline-block" />
            <span>Tarea de HOY</span>
          </span>
        </div>

        <div className="text-slate-500">
          {isAdmin
            ? `Modo Maestro · ${trimesterTasks.length} columnas en ${activeTrimester} · Escribe del 0 al 10 (Enter baja al siguiente alumno)`
            : `${trimesterTasks.length} tareas en ${activeTrimester} · Haz clic en cualquier columna (T1, T2...) para leer las indicaciones`}
        </div>
      </footer>

      {/* Modals */}
      <LoginModal
        open={loginOpen}
        onClose={() => {
          setLoginOpen(false);
          setCloudSyncError(null);
        }}
        onSubmitPassword={handleVerifyTeacherPassword}
        onLoginWithGoogle={handleLoginWithGoogle}
        cloudSyncing={cloudSyncing}
        cloudSyncError={cloudSyncError}
      />

      <TaskViewModal
        task={viewingTask}
        isAdmin={isAdmin}
        onClose={() => setViewingTaskId(null)}
        onEdit={(task) => {
          setViewingTaskId(null);
          setEditingTask(task);
          setTaskEditOpen(true);
        }}
        onDelete={(task) => void handleDeleteTask(task)}
      />

      <TaskEditModal
        open={taskEditOpen}
        editingTask={editingTask}
        nextTaskNumber={nextTaskNumber}
        onClose={() => {
          setTaskEditOpen(false);
          setEditingTask(null);
        }}
        onSave={(data) => void handleSaveTaskModal(data)}
      />

      <SettingsModal
        open={settingsOpen && isAdmin}
        settings={settings}
        students={students}
        nextStudentNumber={nextStudentNumber}
        cloudUserEmail={cloudUserEmail}
        cloudAuthorized={cloudAuthorized}
        cloudSyncing={cloudSyncing}
        cloudSyncError={cloudSyncError}
        onClose={() => setSettingsOpen(false)}
        onSaveSettings={handleSaveSettings}
        onAddStudent={handleAddStudent}
        onAddStudentsBulk={handleAddStudentsBulk}
        onDeleteStudent={handleDeleteStudent}
        onClearAllStudents={handleClearAllStudents}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onConnectCloud={async () => {
          await connectGoogleForCloud();
        }}
        onDisconnectCloud={handleDisconnectCloud}
      />

      <DuolingoModal
        open={duolingoOpen}
        onClose={() => setDuolingoOpen(false)}
        settings={settings}
        students={students}
        records={duolingoRecords}
        isAdmin={isAdmin}
        onUpdateEntry={handleUpdateDuolingoEntry}
        onExportSuccess={(msg) => showToast(msg)}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-12 right-4 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold shadow-lg transition-all"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
