(() => {
  const STORAGE_KEY = "portal_tareas_4b_v4";
  const FIRESTORE_DOC = "portal_tareas/estado_actual";

  let state = loadLocalState();
  let isAdmin = false;
  let viewingTaskId = null;

  // Firebase
  let db = null;
  let unsubscribeFirestore = null;
  let isSyncingFromRemote = false;

  // ==========================
  // PERSISTENCIA
  // ==========================
  function loadLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.students)) {
          parsed.settings = { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) };
          parsed.tasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];
          parsed.records = parsed.records || {};
          return parsed;
        }
      }
    } catch (e) {
      console.warn("Error leyendo localStorage:", e);
    }
    // Precarga los 35 alumnos y las 21 columnas vaciadas de las hojas físicas
    const clonedRecords = {};
    Object.keys(INITIAL_RECORDS).forEach((k) => {
      clonedRecords[k] = { ...INITIAL_RECORDS[k] };
    });
    return {
      settings: { ...DEFAULT_SETTINGS },
      students: INITIAL_STUDENTS.map((s) => ({ ...s })),
      tasks: INITIAL_TASKS.map((t) => ({ ...t })),
      records: clonedRecords
    };
  }

  function updateSaveStatusLabel() {
    const el = document.getElementById("saveStatusText");
    if (!el) return;
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    el.textContent = `✓ Guardado ${hh}:${mm}:${ss}`;
  }

  function saveState(skipCloud = false) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      updateSaveStatusLabel();
    } catch (e) {
      console.error("Error guardando localStorage:", e);
    }
    if (!skipCloud && db && !isSyncingFromRemote) {
      db.doc(FIRESTORE_DOC)
        .set({ payload: JSON.stringify(state), updatedAt: Date.now() })
        .catch(() => showToast("Guardado localmente (sin conexión a Firebase)."));
    }
  }

  function initFirebaseIfConfigured() {
    const publicCfg = typeof PUBLIC_FIREBASE_CONFIG !== "undefined" ? PUBLIC_FIREBASE_CONFIG : null;
    const cfg = publicCfg || state.settings.firebaseConfig;
    if (!cfg || !cfg.apiKey || !cfg.projectId || typeof firebase === "undefined") {
      updateSyncBadge(false);
      return;
    }
    try {
      const appName = "portalTareasSheetV2";
      const existing = firebase.apps.find((a) => a.name === appName);
      const fbApp = existing || firebase.initializeApp(cfg, appName);
      db = fbApp.firestore();

      if (unsubscribeFirestore) unsubscribeFirestore();
      unsubscribeFirestore = db.doc(FIRESTORE_DOC).onSnapshot(
        (snap) => {
          updateSyncBadge(true);
          if (snap.exists && snap.data()?.payload) {
            try {
              const remote = JSON.parse(snap.data().payload);
              isSyncingFromRemote = true;
              state = {
                settings: { ...DEFAULT_SETTINGS, ...(remote.settings || {}), firebaseConfig: cfg },
                students: remote.students || state.students,
                tasks: remote.tasks || [],
                records: remote.records || {}
              };
              saveState(true);
              render();
            } finally {
              isSyncingFromRemote = false;
            }
          } else {
            saveState(false);
          }
        },
        () => updateSyncBadge(false)
      );
    } catch {
      updateSyncBadge(false);
    }
  }

  function updateSyncBadge(connected) {
    document.getElementById("syncDot").classList.toggle("local", !connected);
    document.getElementById("syncText").textContent = connected ? "En línea (Firebase)" : "Modo local";
  }

  // ==========================
  // DATOS Y CÁLCULO 70 PTS
  // ==========================
  function getTrimesterTasks() {
    return state.tasks
      .filter((t) => t.trimester === state.settings.activeTrimester)
      .sort((a, b) => (a.number || 0) - (b.number || 0));
  }

  function getGrade(taskId, studentId) {
    const val = state.records[taskId]?.[studentId];
    if (val === "" || val === null || val === undefined) return "";
    return val;
  }

  function setGrade(taskId, studentId, rawVal) {
    if (!state.records[taskId]) state.records[taskId] = {};
    if (rawVal === "" || rawVal === null || rawVal === undefined) {
      delete state.records[taskId][studentId];
    } else {
      const num = Number(rawVal);
      if (isNaN(num)) return;
      const clamped = Math.max(0, Math.min(10, Math.round(num * 10) / 10));
      state.records[taskId][studentId] = clamped;
    }
    saveState();
  }

  function calcStudentSummary(studentId, tasks) {
    const total = tasks.length;
    const maxPts = Number(state.settings.maxPoints) || 70;
    const today = getTodayISO();

    let deliveredCount = 0;
    let gradeSum = 0;
    let missingTodayCount = 0;

    tasks.forEach((t) => {
      const g = getGrade(t.id, studentId);
      if (t.date === today && g === 0) {
        missingTodayCount++;
      }
      if (g !== "") {
        const num = Number(g);
        gradeSum += num;
        if (num > 0) deliveredCount++;
      }
    });

    let points = 0;
    if (total > 0) {
      if (state.settings.gradingMode === "completion") {
        points = (deliveredCount / total) * maxPts;
      } else {
        // Promedio de calificaciones (0-10) sobre el total de tareas escalado a 70 pts
        points = (gradeSum / (total * 10)) * maxPts;
      }
    }

    return {
      total,
      deliveredCount,
      missingTodayCount,
      points: Number(points.toFixed(1)),
      maxPts
    };
  }

  function gradeColorClass(g) {
    if (g === "" || g === null || g === undefined) return "grade-empty";
    const num = Number(g);
    if (num >= 8) return "grade-high";
    if (num >= 6) return "grade-mid";
    return "grade-low";
  }

  function pointsColorClass(pts, maxPts, totalTasks) {
    if (totalTasks === 0) return "pts-empty";
    const ratio = maxPts > 0 ? pts / maxPts : 0;
    if (ratio >= 0.8) return "pts-high";
    if (ratio >= 0.6) return "pts-mid";
    return "pts-low";
  }

  // ==========================
  // HELPERS
  // ==========================
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function shortDate(iso) {
    if (!iso) return "";
    const [, m, d] = iso.split("-").map(Number);
    const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
    return `${d} ${months[(m || 1) - 1]}`;
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 2300);
  }

  function openModal(id) {
    document.getElementById(id).classList.remove("hidden");
  }

  function closeModal(id) {
    document.getElementById(id).classList.add("hidden");
  }

  // Actualiza solo los totales de una fila al escribir una calificación (sin perder foco)
  function updateRowSummaryDOM(studentId) {
    const tasks = getTrimesterTasks();
    const sum = calcStudentSummary(studentId, tasks);
    const row = document.querySelector(`tr[data-row-sid="${studentId}"]`);
    if (!row) return;
    const countCell = row.querySelector(".col-summary-count");
    const ptsBadge = row.querySelector(".pts-badge");
    if (countCell) countCell.innerHTML = `<strong>${sum.deliveredCount}</strong>/${sum.total}`;
    if (ptsBadge) {
      ptsBadge.textContent = sum.points;
      ptsBadge.className = `pts-badge ${pointsColorClass(sum.points, sum.maxPts, sum.total)}`;
    }
  }

  // ==========================
  // RENDER DE LA HOJA EXCEL
  // ==========================
  function render() {
    const tasks = getTrimesterTasks();
    const today = getTodayISO();
    const maxPts = Number(state.settings.maxPoints) || 70;
    const q = document.getElementById("studentSearch").value.trim().toLowerCase();

    document.getElementById("headerTitle").textContent = `REGISTRO DE TAREAS — ${state.settings.groupName}`;
    document.getElementById("headerSub").textContent = `${state.settings.schoolName} · ${state.settings.cycleName}`;
    document.getElementById("trimesterSelect").value = state.settings.activeTrimester;
    document.getElementById("btnToggleAdmin").textContent = isAdmin ? "👨‍👩‍👧 Salir de Maestro" : "🔐 Acceso Maestro";
    document.getElementById("adminToolbar").classList.toggle("hidden", !isAdmin);

    const sortedStudents = [...state.students].sort((a, b) => a.listNumber - b.listNumber);
    const visibleStudents = sortedStudents.filter((st) => {
      if (!q) return true;
      return String(st.listNumber) === q || `#${st.listNumber}` === q || st.name.toLowerCase().includes(q);
    });

    // Barra informativa para padres (al filtrar un alumno) o aviso si aún no hay tareas
    const strip = document.getElementById("infoStrip");
    if (tasks.length === 0) {
      strip.className = "info-strip";
      strip.innerHTML = isAdmin
        ? `<span>Aún no hay columnas de tareas en <strong>${esc(state.settings.activeTrimester)}</strong>. Haz clic en <strong>➕ Nueva tarea (columna)</strong> para empezar con la Tarea 1.</span>`
        : `<span>Aún no hay tareas registradas en <strong>${esc(state.settings.activeTrimester)}</strong>.</span>`;
    } else if (!isAdmin && visibleStudents.length === 1) {
      const st = visibleStudents[0];
      const sum = calcStudentSummary(st.id, tasks);
      if (sum.missingTodayCount > 0) {
        strip.className = "info-strip alert-today";
        strip.innerHTML = `<span>⚠️ <strong>Atención:</strong> ${esc(st.name)} tiene calificación <strong>0</strong> en ${sum.missingTodayCount === 1 ? "una tarea de HOY" : `${sum.missingTodayCount} tareas de HOY`}.</span>`;
      } else {
        strip.className = "info-strip";
        strip.innerHTML = `<span>📌 <strong>#${st.listNumber} ${esc(st.name)}</strong> · ${sum.deliveredCount} de ${sum.total} tareas con calificación · <strong>${sum.points} / ${maxPts} pts</strong>.</span>`;
      }
    } else {
      strip.classList.add("hidden");
    }

    // THEAD
    const taskHeaders = tasks
      .map((t) => {
        const isToday = t.date === today;
        return `
          <th class="col-task ${isToday ? "is-today" : ""}">
            <div class="task-th-inner" data-view-task="${t.id}" title="${esc(t.title)} — Clic para ver descripción">
              <div class="task-th-top">
                <span class="task-th-num">T${t.number}</span>
                <span>${isToday ? '<span class="today-tag">HOY</span>' : shortDate(t.date)}</span>
              </div>
              <div class="task-th-title">${esc(t.title)}</div>
            </div>
          </th>`;
      })
      .join("");

    const addColHeader = isAdmin
      ? `<th class="col-add-task" title="Agregar nueva columna de tarea"><button type="button" class="btn-add-col" id="btnAddColInline">+</button></th>`
      : "";

    document.getElementById("sheetHead").innerHTML = `
      <tr>
        <th class="col-num"><div class="cell-num">#</div></th>
        <th class="col-name"><div class="cell-name">Nombre del Alumno</div></th>
        ${taskHeaders}
        ${addColHeader}
        <th class="col-summary-count"><div style="padding: 0.45rem 0.25rem; font-size: 0.74rem;">Entregas<br/>(${tasks.length})</div></th>
        <th class="col-summary-pts"><div style="padding: 0.45rem 0.25rem; font-size: 0.74rem;">Puntos<br/>(máx. ${maxPts})</div></th>
      </tr>`;

    if (isAdmin) {
      const inlineBtn = document.getElementById("btnAddColInline");
      if (inlineBtn) inlineBtn.addEventListener("click", () => openTaskEditModal(null));
    }

    // TBODY
    if (visibleStudents.length === 0) {
      document.getElementById("sheetBody").innerHTML = `
        <tr>
          <td colspan="${tasks.length + (isAdmin ? 5 : 4)}" style="padding: 2rem; text-align: center; color: var(--text-muted);">
            No se encontró ningún alumno con "${esc(q)}".
          </td>
        </tr>`;
    } else {
      document.getElementById("sheetBody").innerHTML = visibleStudents
        .map((st, rowIdx) => {
          const sum = calcStudentSummary(st.id, tasks);
          const ptsClass = pointsColorClass(sum.points, maxPts, sum.total);

          const cells = tasks
            .map((t, colIdx) => {
              const g = getGrade(t.id, st.id);
              const cls = gradeColorClass(g);

              if (isAdmin) {
                return `
                  <td class="${cls}">
                    <input
                      type="number"
                      class="grade-cell-input"
                      min="0"
                      max="10"
                      step="0.5"
                      inputmode="decimal"
                      value="${g}"
                      data-tid="${t.id}"
                      data-sid="${st.id}"
                      data-row="${rowIdx}"
                      data-col="${colIdx}"
                      aria-label="Calificación de ${esc(st.name)} en Tarea ${t.number}"
                    />
                  </td>`;
              }
              return `
                <td class="${cls}">
                  <div class="grade-cell-readonly" data-view-task="${t.id}" title="Clic para ver descripción de ${esc(t.title)}">
                    ${g === "" ? "" : g}
                  </div>
                </td>`;
            })
            .join("");

          const addColCell = isAdmin ? `<td class="col-add-task"></td>` : "";

          return `
            <tr data-row-sid="${st.id}">
              <td class="col-num"><div class="cell-num">${st.listNumber}</div></td>
              <td class="col-name"><div class="cell-name" title="${esc(st.name)}">${esc(st.name)}</div></td>
              ${cells}
              ${addColCell}
              <td class="col-summary-count"><strong>${sum.deliveredCount}</strong>/${sum.total}</td>
              <td class="col-summary-pts"><span class="pts-badge ${ptsClass}">${sum.points}</span></td>
            </tr>`;
        })
        .join("");
    }

    document.getElementById("footerHint").textContent = isAdmin
      ? `Modo Maestro · ${tasks.length} columnas en ${state.settings.activeTrimester} · Escribe números del 0 al 10 (Enter baja al siguiente alumno)`
      : `${tasks.length} tareas en ${state.settings.activeTrimester} · Haz clic en cualquier columna (T1, T2...) para ver la descripción de la tarea`;
  }

  // ==========================
  // MODALES DE TAREA
  // ==========================
  function openTaskViewModal(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    viewingTaskId = taskId;
    document.getElementById("viewTaskTitle").textContent = `Tarea #${task.number}: ${task.title}`;
    document.getElementById("viewTaskMeta").textContent = `${task.date ? `📅 ${task.date} · ` : ""}${task.subject} · ${task.trimester}`;
    document.getElementById("viewTaskDesc").textContent = task.description || "(Sin descripción registrada aún)";
    document.getElementById("btnEditFromView").classList.toggle("hidden", !isAdmin);
    document.getElementById("btnDeleteFromView").classList.toggle("hidden", !isAdmin);
    openModal("taskViewModal");
  }

  function openTaskEditModal(taskId = null) {
    const subjSelect = document.getElementById("taskSubject");
    if (subjSelect.options.length === 0) {
      SUBJECTS.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s;
        opt.textContent = s;
        subjSelect.appendChild(opt);
      });
    }

    if (taskId) {
      const t = state.tasks.find((x) => x.id === taskId);
      if (!t) return;
      document.getElementById("taskModalHeading").textContent = `✏️ Editar Tarea #${t.number}`;
      document.getElementById("editTaskId").value = t.id;
      document.getElementById("taskTitle").value = t.title;
      document.getElementById("taskDate").value = t.date;
      document.getElementById("taskSubject").value = t.subject;
      document.getElementById("taskDesc").value = t.description;
    } else {
      const current = getTrimesterTasks();
      const nextNum = current.length > 0 ? Math.max(...current.map((x) => x.number || 0)) + 1 : 1;
      document.getElementById("taskModalHeading").textContent = `➕ Nueva columna — Tarea #${nextNum}`;
      document.getElementById("editTaskId").value = "";
      document.getElementById("taskTitle").value = "";
      document.getElementById("taskDate").value = getTodayISO();
      document.getElementById("taskSubject").value = SUBJECTS[0];
      document.getElementById("taskDesc").value = "";
    }
    openModal("taskEditModal");
    setTimeout(() => document.getElementById("taskTitle").focus(), 40);
  }

  // ==========================
  // EXPORTAR EXCEL (CSV)
  // ==========================
  function exportExcelCsv() {
    const tasks = getTrimesterTasks();
    const maxPts = Number(state.settings.maxPoints) || 70;
    const sorted = [...state.students].sort((a, b) => a.listNumber - b.listNumber);
    const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

    const header = [
      "No. Lista",
      "Alumno",
      ...tasks.map((t) => `T${t.number} (${t.date}) ${t.title}`),
      "Entregas",
      `Puntos (Max ${maxPts})`
    ];

    const rows = sorted.map((st) => {
      const sum = calcStudentSummary(st.id, tasks);
      const vals = tasks.map((t) => getGrade(t.id, st.id));
      return [st.listNumber, st.name, ...vals, `${sum.deliveredCount}/${sum.total}`, sum.points];
    });

    const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Lista_Tareas_${state.settings.activeTrimester.replace(/\s+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Lista exportada para Excel.");
  }

  // ==========================
  // EVENTOS
  // ==========================
  function bindEvents() {
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });

    document.getElementById("studentSearch").addEventListener("input", render);

    document.getElementById("trimesterSelect").addEventListener("change", (e) => {
      state.settings.activeTrimester = e.target.value;
      saveState();
      render();
    });

    document.getElementById("btnJumpLatest").addEventListener("click", () => {
      const sc = document.getElementById("sheetContainer");
      sc.scrollTo({ left: sc.scrollWidth, behavior: "smooth" });
    });

    // Acceso Maestro
    document.getElementById("btnToggleAdmin").addEventListener("click", () => {
      if (isAdmin) {
        isAdmin = false;
        render();
      } else {
        document.getElementById("loginPin").value = "";
        document.getElementById("loginError").classList.add("hidden");
        openModal("loginModal");
        setTimeout(() => document.getElementById("loginPin").focus(), 40);
      }
    });

    document.getElementById("loginForm").addEventListener("submit", (e) => {
      e.preventDefault();
      if (document.getElementById("loginPin").value.trim() === String(state.settings.adminPin)) {
        closeModal("loginModal");
        isAdmin = true;
        render();
        showToast("Modo Maestro activado.");
      } else {
        document.getElementById("loginError").classList.remove("hidden");
      }
    });

    document.getElementById("btnNewTask").addEventListener("click", () => openTaskEditModal(null));
    document.getElementById("btnManualSave").addEventListener("click", () => {
      if (document.activeElement && document.activeElement.matches(".grade-cell-input")) {
        document.activeElement.dispatchEvent(new Event("change", { bubbles: true }));
      }
      saveState();
      showToast("✓ Todos los cambios han sido guardados.");
    });
    document.getElementById("btnExportCsv").addEventListener("click", exportExcelCsv);

    // Guardar columna de tarea (siempre vacía al crearla)
    document.getElementById("taskForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = document.getElementById("editTaskId").value;
      const title = document.getElementById("taskTitle").value.trim();
      const date = document.getElementById("taskDate").value;
      const subject = document.getElementById("taskSubject").value;
      const description = document.getElementById("taskDesc").value.trim();
      if (!title) return;

      if (id) {
        const t = state.tasks.find((x) => x.id === id);
        if (t) {
          t.title = title;
          t.date = date;
          t.subject = subject;
          t.description = description;
        }
        showToast("Tarea actualizada.");
      } else {
        const current = getTrimesterTasks();
        const nextNum = current.length > 0 ? Math.max(...current.map((x) => x.number || 0)) + 1 : 1;
        const newId = "task_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
        state.tasks.push({
          id: newId,
          number: nextNum,
          trimester: state.settings.activeTrimester,
          date,
          subject,
          title,
          description
        });
        state.records[newId] = {};
        showToast(`Columna T${nextNum} agregada (vacía).`);
      }

      closeModal("taskEditModal");
      saveState();
      render();
      const sc = document.getElementById("sheetContainer");
      sc.scrollTo({ left: sc.scrollWidth, behavior: "smooth" });
    });

    // Click en encabezado para ver/editar descripción
    document.getElementById("sheetHead").addEventListener("click", (e) => {
      const viewEl = e.target.closest("[data-view-task]");
      if (viewEl) openTaskViewModal(viewEl.dataset.viewTask);
    });

    // Click en celda en modo solo lectura (padres)
    document.getElementById("sheetBody").addEventListener("click", (e) => {
      if (isAdmin) return;
      const ro = e.target.closest("[data-view-task]");
      if (ro) openTaskViewModal(ro.dataset.viewTask);
    });

    // Edición numérica directa (0 a 10) en modo Maestro
    document.getElementById("sheetBody").addEventListener("change", (e) => {
      if (!isAdmin || !e.target.matches(".grade-cell-input")) return;
      const input = e.target;
      const tid = input.dataset.tid;
      const sid = Number(input.dataset.sid);
      const raw = input.value.trim();

      if (raw === "") {
        setGrade(tid, sid, "");
        input.parentElement.className = "grade-empty";
        updateRowSummaryDOM(sid);
        return;
      }

      const num = Number(raw);
      if (isNaN(num) || num < 0 || num > 10) {
        showToast("Solo se permiten números del 0 al 10.");
        const prev = getGrade(tid, sid);
        input.value = prev;
        return;
      }

      const clean = Math.round(num * 10) / 10;
      input.value = clean;
      setGrade(tid, sid, clean);
      input.parentElement.className = gradeColorClass(clean);
      updateRowSummaryDOM(sid);
    });

    // Navegación tipo Excel con Enter y flechas
    document.getElementById("sheetBody").addEventListener("keydown", (e) => {
      if (!isAdmin || !e.target.matches(".grade-cell-input")) return;
      const row = Number(e.target.dataset.row);
      const col = Number(e.target.dataset.col);
      let nextRow = row;
      let nextCol = col;

      if (e.key === "Enter" || e.key === "ArrowDown") {
        e.preventDefault();
        nextRow = row + 1;
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        nextRow = row - 1;
      } else if (e.key === "ArrowRight" && e.target.selectionStart === e.target.value.length) {
        nextCol = col + 1;
      } else if (e.key === "ArrowLeft" && e.target.selectionStart === 0) {
        nextCol = col - 1;
      } else {
        return;
      }

      const target = document.querySelector(`.grade-cell-input[data-row="${nextRow}"][data-col="${nextCol}"]`);
      if (target) {
        target.focus();
        target.select();
      }
    });

    // Acciones en modal ver tarea
    document.getElementById("btnEditFromView").addEventListener("click", () => {
      closeModal("taskViewModal");
      openTaskEditModal(viewingTaskId);
    });

    document.getElementById("btnDeleteFromView").addEventListener("click", () => {
      const t = state.tasks.find((x) => x.id === viewingTaskId);
      if (!t) return;
      if (confirm(`¿Eliminar la columna T${t.number} "${t.title}"?`)) {
        state.tasks = state.tasks.filter((x) => x.id !== viewingTaskId);
        delete state.records[viewingTaskId];
        closeModal("taskViewModal");
        saveState();
        render();
        showToast("Columna eliminada.");
      }
    });

    // Ajustes
    document.getElementById("btnOpenSettings").addEventListener("click", () => {
      document.getElementById("setGroupName").value = state.settings.groupName;
      document.getElementById("setMaxPoints").value = state.settings.maxPoints;
      document.getElementById("setGradingMode").value = state.settings.gradingMode;
      document.getElementById("setAdminPin").value = "";
      document.getElementById("firebaseConfigInput").value = state.settings.firebaseConfig
        ? JSON.stringify(state.settings.firebaseConfig, null, 2)
        : "";
      const maxNum = state.students.length > 0 ? Math.max(...state.students.map((s) => s.listNumber)) : 0;
      document.getElementById("newStudentNum").value = maxNum + 1;
      openModal("settingsModal");
    });

    document.getElementById("settingsForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.settings.groupName = document.getElementById("setGroupName").value.trim() || DEFAULT_SETTINGS.groupName;
      state.settings.maxPoints = Number(document.getElementById("setMaxPoints").value) || 70;
      state.settings.gradingMode = document.getElementById("setGradingMode").value;
      const newPin = document.getElementById("setAdminPin").value.trim();
      if (newPin.length >= 4) state.settings.adminPin = newPin;
      saveState();
      render();
      showToast("Ajustes guardados.");
    });

    document.getElementById("addStudentForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const num = Number(document.getElementById("newStudentNum").value);
      const name = document.getElementById("newStudentName").value.trim().toUpperCase();
      if (!num || !name) return;
      const newId = state.students.length > 0 ? Math.max(...state.students.map((s) => s.id)) + 1 : 1;
      state.students.push({ id: newId, listNumber: num, name });
      document.getElementById("newStudentName").value = "";
      document.getElementById("newStudentNum").value = num + 1;
      saveState();
      render();
      showToast(`Alumno #${num} ${name} agregado.`);
    });

    document.getElementById("btnExportJson").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `respaldo_tareas_${getTodayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Respaldo descargado.");
    });

    document.getElementById("importJsonInput").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!Array.isArray(parsed.students) || !Array.isArray(parsed.tasks)) throw new Error();
          state = {
            settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
            students: parsed.students,
            tasks: parsed.tasks,
            records: parsed.records || {}
          };
          saveState();
          render();
          showToast("Respaldo restaurado.");
        } catch {
          alert("El archivo no es un respaldo válido.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    document.getElementById("btnSaveFirebase").addEventListener("click", () => {
      try {
        const cfg = JSON.parse(document.getElementById("firebaseConfigInput").value.trim());
        if (!cfg.apiKey || !cfg.projectId) throw new Error();
        state.settings.firebaseConfig = cfg;
        saveState(true);
        initFirebaseIfConfigured();
        showToast("Firebase conectado.");
      } catch {
        alert("JSON de Firebase inválido.");
      }
    });

    document.getElementById("btnDisconnectFirebase").addEventListener("click", () => {
      if (unsubscribeFirestore) unsubscribeFirestore();
      db = null;
      state.settings.firebaseConfig = null;
      saveState(true);
      updateSyncBadge(false);
      showToast("Firebase desconectado.");
    });
  }

  bindEvents();
  render();
  initFirebaseIfConfigured();
})();
