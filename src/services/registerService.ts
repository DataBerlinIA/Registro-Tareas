import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_SETTINGS,
  INITIAL_STUDENTS,
  INITIAL_TASKS,
  SUBJECTS,
  TRIMESTERS,
} from '../data/initialData';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type {
  GradingMode,
  PublicSettings,
  Student,
  Subject,
  TaskItem,
  Trimester,
} from '../types';

const LOCAL_STORAGE_KEY = 'registro_tareas_4b_cache_v1';
const LOCAL_PIN_HASH_KEY = 'registro_tareas_4b_pinhash_v1';
const DATE_REGEX = /^(|[0-9]{4}-[0-9]{2}-[0-9]{2})$/;
const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export interface LocalCacheState {
  settings: PublicSettings;
  students: Student[];
  tasks: TaskItem[];
}

export function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  if (ID_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

export function sanitizeSettings(input: Partial<PublicSettings>): PublicSettings {
  const trimester: Trimester = TRIMESTERS.includes(input.activeTrimester as Trimester)
    ? (input.activeTrimester as Trimester)
    : DEFAULT_SETTINGS.activeTrimester;
  const gradingMode: GradingMode =
    input.gradingMode === 'grade' || input.gradingMode === 'completion'
      ? input.gradingMode
      : DEFAULT_SETTINGS.gradingMode;
  const rawMax = Number(input.maxPoints);
  const maxPoints =
    !Number.isNaN(rawMax) && rawMax >= 10 && rawMax <= 100 ? rawMax : DEFAULT_SETTINGS.maxPoints;

  return {
    schoolName: (input.schoolName || DEFAULT_SETTINGS.schoolName).trim().slice(0, 120) || DEFAULT_SETTINGS.schoolName,
    groupName: (input.groupName || DEFAULT_SETTINGS.groupName).trim().slice(0, 80) || DEFAULT_SETTINGS.groupName,
    cycleName: (input.cycleName || DEFAULT_SETTINGS.cycleName).trim().slice(0, 80) || DEFAULT_SETTINGS.cycleName,
    activeTrimester: trimester,
    maxPoints,
    gradingMode,
    initialized: Boolean(input.initialized),
  };
}

export function sanitizeTaskPayload(task: TaskItem) {
  const trimester: Trimester = TRIMESTERS.includes(task.trimester) ? task.trimester : 'Trimestre 2';
  const subject: Subject = SUBJECTS.includes(task.subject) ? task.subject : 'General';
  const date = DATE_REGEX.test(task.date || '') ? (task.date || '') : '';
  const title = (task.title || 'Tarea').trim().slice(0, 100) || 'Tarea';
  const description = (task.description || '').trim().slice(0, 2000);
  const num = Math.max(1, Math.min(500, Math.round(Number(task.number) || 1)));

  const cleanGrades: Record<string, number> = {};
  const entries = Object.entries(task.grades || {}).slice(0, 200);
  for (const [k, v] of entries) {
    const numeric = Number(v);
    if (!Number.isNaN(numeric) && numeric >= 0 && numeric <= 10) {
      cleanGrades[String(k)] = Math.round(numeric * 10) / 10;
    }
  }

  return {
    number: num,
    trimester,
    date,
    subject,
    title,
    description,
    grades: cleanGrades,
  };
}

export function loadLocalCache(): LocalCacheState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalCacheState>;
      if (
        parsed &&
        Array.isArray(parsed.students) &&
        (parsed.students.length > 0 || parsed.settings?.initialized)
      ) {
        return {
          settings: sanitizeSettings(parsed.settings || {}),
          students: parsed.students,
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        };
      }
    }
  } catch {
    // Fallback to initial preloaded data
  }
  return {
    settings: { ...DEFAULT_SETTINGS },
    students: INITIAL_STUDENTS.map((s) => ({ ...s })),
    tasks: INITIAL_TASKS.map((t) => ({ ...t, grades: { ...t.grades } })),
  };
}

export function saveLocalCache(cache: LocalCacheState): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota issues silently
  }
}

export function getLocalPinHash(): string | null {
  try {
    return localStorage.getItem(LOCAL_PIN_HASH_KEY);
  } catch {
    return null;
  }
}

export function setLocalPinHash(hash: string): void {
  try {
    localStorage.setItem(LOCAL_PIN_HASH_KEY, hash);
  } catch {
    // Ignore storage errors
  }
}

export async function checkCurrentUserIsAdmin(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if (user.email === BOOTSTRAP_ADMIN_EMAIL) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists() && snap.data()?.role === 'admin';
  } catch {
    return false;
  }
}

export interface RealtimeSubscriptions {
  unsubscribe: () => void;
}

export function subscribeToClassroom(callbacks: {
  onSettings: (settings: PublicSettings | null) => void;
  onStudents: (students: Student[]) => void;
  onTasks: (tasks: TaskItem[]) => void;
  onError: (err: unknown) => void;
}): RealtimeSubscriptions {
  const unsubs: Unsubscribe[] = [];

  const settingsRef = doc(db, 'settings', 'public');
  unsubs.push(
    onSnapshot(
      settingsRef,
      (snap) => {
        if (snap.exists()) {
          callbacks.onSettings(sanitizeSettings(snap.data() as Partial<PublicSettings>));
        } else {
          callbacks.onSettings(null);
        }
      },
      (error) => {
        callbacks.onError(error);
      }
    )
  );

  const studentsQ = query(
    collection(db, 'students'),
    where('listNumber', '>=', 1),
    orderBy('listNumber', 'asc'),
    limit(200)
  );
  unsubs.push(
    onSnapshot(
      studentsQ,
      (snap) => {
        const list: Student[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            docId: d.id,
            id: Number(data.id) || 1,
            listNumber: Number(data.listNumber) || 1,
            name: String(data.name || ''),
          };
        });
        callbacks.onStudents(list);
      },
      (error) => {
        callbacks.onError(error);
      }
    )
  );

  const tasksQ = query(
    collection(db, 'tasks'),
    where('trimester', 'in', TRIMESTERS),
    limit(500)
  );
  unsubs.push(
    onSnapshot(
      tasksQ,
      (snap) => {
        const list: TaskItem[] = snap.docs.map((d) => {
          const data = d.data();
          const rawGrades = (data.grades && typeof data.grades === 'object' ? data.grades : {}) as Record<string, unknown>;
          const cleanGrades: Record<string, number> = {};
          for (const [k, v] of Object.entries(rawGrades)) {
            const num = Number(v);
            if (!Number.isNaN(num)) cleanGrades[k] = num;
          }
          return {
            id: d.id,
            number: Number(data.number) || 1,
            trimester: TRIMESTERS.includes(data.trimester) ? data.trimester : 'Trimestre 2',
            date: typeof data.date === 'string' ? data.date : '',
            subject: SUBJECTS.includes(data.subject) ? data.subject : 'General',
            title: String(data.title || ''),
            description: typeof data.description === 'string' ? data.description : '',
            grades: cleanGrades,
          };
        });
        callbacks.onTasks(list);
      },
      (error) => {
        callbacks.onError(error);
      }
    )
  );

  return {
    unsubscribe: () => {
      unsubs.forEach((u) => u());
    },
  };
}

type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;

async function commitInChunks(ops: BatchOp[], chunkSize: number = 400): Promise<void> {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + chunkSize);
    for (const applyOp of slice) {
      applyOp(batch);
    }
    await batch.commit();
  }
}

/**
 * Guarded one-time bootstrap: uploads the preloaded 35 students, 21 tasks, and settings
 * to Firestore when an authenticated teacher saves for the first time.
 */
export async function bootstrapCloudIfEmpty(
  settings: PublicSettings,
  students: Student[],
  tasks: TaskItem[]
): Promise<boolean> {
  const isAdmin = await checkCurrentUserIsAdmin();
  if (!isAdmin) return false;

  const settingsRef = doc(db, 'settings', 'public');
  try {
    const existingSnap = await getDoc(settingsRef);
    if (existingSnap.exists() && existingSnap.data()?.initialized === true) {
      return true;
    }

    const ops: BatchOp[] = [];
    const cleanSettings = sanitizeSettings({ ...settings, initialized: true });
    ops.push((batch) =>
      batch.set(settingsRef, {
        ...cleanSettings,
        updatedAt: serverTimestamp(),
      })
    );

    for (const st of students.slice(0, 200)) {
      const docId = sanitizeId(st.docId || `s_${st.id}`, 's');
      ops.push((batch) =>
        batch.set(doc(db, 'students', docId), {
          id: Math.max(1, Math.round(st.id)),
          listNumber: Math.max(1, Math.min(200, Math.round(st.listNumber))),
          name: st.name.trim().slice(0, 100) || 'ALUMNO',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    for (const t of tasks.slice(0, 400)) {
      const docId = sanitizeId(t.id, 'task');
      const payload = sanitizeTaskPayload(t);
      ops.push((batch) =>
        batch.set(doc(db, 'tasks', docId), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    await commitInChunks(ops);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/public');
  }
}

export async function saveSettingsToCloud(settings: PublicSettings): Promise<void> {
  const isAdmin = await checkCurrentUserIsAdmin();
  if (!isAdmin) return;
  const clean = sanitizeSettings({ ...settings, initialized: true });
  try {
    await setDoc(doc(db, 'settings', 'public'), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/public');
  }
}

export async function readCloudPinHash(): Promise<string | null> {
  const isAdmin = await checkCurrentUserIsAdmin();
  if (!isAdmin) return null;
  try {
    const snap = await getDoc(doc(db, 'settings', 'security'));
    if (snap.exists() && typeof snap.data()?.pinHash === 'string') {
      return snap.data().pinHash;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveCloudPinHash(pinHash: string): Promise<void> {
  const isAdmin = await checkCurrentUserIsAdmin();
  if (!isAdmin) return;
  if (!/^[a-f0-9]{64}$/.test(pinHash)) return;
  try {
    await setDoc(doc(db, 'settings', 'security'), {
      pinHash,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/security');
  }
}

export async function saveCellGradeToCloud(
  taskId: string,
  studentId: number,
  grade: number | null
): Promise<void> {
  const isAdmin = await checkCurrentUserIsAdmin();
  if (!isAdmin) return;
  const safeTaskId = sanitizeId(taskId, 'task');
  const taskRef = doc(db, 'tasks', safeTaskId);
  try {
    await updateDoc(taskRef, {
      [`grades.${studentId}`]: grade === null ? deleteField() : grade,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tasks/${safeTaskId}`);
  }
}

export async function createTaskInCloud(task: TaskItem): Promise<void> {
  const isAdmin = await checkCurrentUserIsAdmin();
  if (!isAdmin) return;
  const safeId = sanitizeId(task.id, 'task');
  const payload = sanitizeTaskPayload(task);
  try {
    await setDoc(doc(db, 'tasks', safeId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tasks/${safeId}`);
  }
}

export async function updateTaskMetadataInCloud(task: TaskItem): Promise<void> {
  const isAdmin = await checkCurrentUserIsAdmin();
  if (!isAdmin) return;
  const safeId = sanitizeId(task.id, 'task');
  const payload = sanitizeTaskPayload(task);
  try {
    await updateDoc(doc(db, 'tasks', safeId), {
      number: payload.number,
      trimester: payload.trimester,
      date: payload.date,
      subject: payload.subject,
      title: payload.title,
      description: payload.description,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tasks/${safeId}`);
  }
}

export async function deleteTaskInCloud(taskId: string): Promise<void> {
  const isAdmin = await checkCurrentUserIsAdmin();
  if (!isAdmin) return;
  const safeId = sanitizeId(taskId, 'task');
  try {
    await deleteDoc(doc(db, 'tasks', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tasks/${safeId}`);
  }
}

export async function addStudentInCloud(student: Student): Promise<void> {
  const isAdmin = await checkCurrentUserIsAdmin();
  if (!isAdmin) return;
  const safeId = sanitizeId(student.docId || `s_${student.id}`, 's');
  try {
    await setDoc(doc(db, 'students', safeId), {
      id: Math.max(1, Math.round(student.id)),
      listNumber: Math.max(1, Math.min(200, Math.round(student.listNumber))),
      name: student.name.trim().slice(0, 100) || 'ALUMNO',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `students/${safeId}`);
  }
}

export async function addStudentsBulkInCloud(newStudents: Student[]): Promise<void> {
  const isAdmin = await checkCurrentUserIsAdmin();
  if (!isAdmin || newStudents.length === 0) return;
  try {
    const ops: BatchOp[] = newStudents.slice(0, 200).map((st) => {
      const safeId = sanitizeId(st.docId || `s_${st.id}`, 's');
      return (batch) =>
        batch.set(doc(db, 'students', safeId), {
          id: Math.max(1, Math.round(st.id)),
          listNumber: Math.max(1, Math.min(200, Math.round(st.listNumber))),
          name: st.name.trim().slice(0, 100) || 'ALUMNO',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
    });
    await commitInChunks(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students');
  }
}

export async function deleteStudentInCloud(studentDocId: string): Promise<void> {
  const isAdmin = await checkCurrentUserIsAdmin();
  if (!isAdmin) return;
  const safeId = sanitizeId(studentDocId, 's');
  try {
    await deleteDoc(doc(db, 'students', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `students/${safeId}`);
  }
}

export async function clearRosterInCloud(
  studentDocIds: string[],
  taskIdsToDelete: string[] = []
): Promise<void> {
  const isAdmin = await checkCurrentUserIsAdmin();
  if (!isAdmin) return;
  try {
    const ops: BatchOp[] = [];
    for (const sId of studentDocIds) {
      const safeId = sanitizeId(sId, 's');
      ops.push((batch) => batch.delete(doc(db, 'students', safeId)));
    }
    for (const tId of taskIdsToDelete) {
      const safeId = sanitizeId(tId, 'task');
      ops.push((batch) => batch.delete(doc(db, 'tasks', safeId)));
    }
    if (ops.length > 0) {
      await commitInChunks(ops);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'clearRosterInCloud');
  }
}

export async function syncFullStateToCloud(
  settings: PublicSettings,
  students: Student[],
  tasks: TaskItem[],
  existingTaskIds: string[],
  existingStudentDocIds: string[]
): Promise<void> {
  const isAdmin = await checkCurrentUserIsAdmin();
  if (!isAdmin) return;

  try {
    const ops: BatchOp[] = [];
    const cleanSettings = sanitizeSettings({ ...settings, initialized: true });
    ops.push((batch) =>
      batch.set(doc(db, 'settings', 'public'), {
        ...cleanSettings,
        updatedAt: serverTimestamp(),
      })
    );

    const existingStudentSet = new Set(existingStudentDocIds);
    const nextStudentIds = new Set<string>();
    for (const st of students.slice(0, 200)) {
      const docId = sanitizeId(st.docId || `s_${st.id}`, 's');
      nextStudentIds.add(docId);
      const ref = doc(db, 'students', docId);
      if (existingStudentSet.has(docId)) {
        ops.push((batch) =>
          batch.update(ref, {
            listNumber: Math.max(1, Math.min(200, Math.round(st.listNumber))),
            name: st.name.trim().slice(0, 100) || 'ALUMNO',
            updatedAt: serverTimestamp(),
          })
        );
      } else {
        ops.push((batch) =>
          batch.set(ref, {
            id: Math.max(1, Math.round(st.id)),
            listNumber: Math.max(1, Math.min(200, Math.round(st.listNumber))),
            name: st.name.trim().slice(0, 100) || 'ALUMNO',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
    }
    for (const oldId of existingStudentDocIds) {
      if (!nextStudentIds.has(oldId)) {
        ops.push((batch) => batch.delete(doc(db, 'students', oldId)));
      }
    }

    const existingTaskSet = new Set(existingTaskIds);
    const nextTaskIds = new Set<string>();
    for (const t of tasks.slice(0, 400)) {
      const docId = sanitizeId(t.id, 'task');
      nextTaskIds.add(docId);
      const payload = sanitizeTaskPayload(t);
      const ref = doc(db, 'tasks', docId);
      if (existingTaskSet.has(docId)) {
        ops.push((batch) =>
          batch.update(ref, {
            ...payload,
            updatedAt: serverTimestamp(),
          })
        );
      } else {
        ops.push((batch) =>
          batch.set(ref, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
    }
    for (const oldId of existingTaskIds) {
      if (!nextTaskIds.has(oldId)) {
        ops.push((batch) => batch.delete(doc(db, 'tasks', oldId)));
      }
    }

    await commitInChunks(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'syncFullStateToCloud');
  }
}
