(() => {
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const KEYS = {
    USERS: 'sae_users_v3',
    SESSION: 'sae_session_v3',
    STUDENTS: 'sae_estudiantes_v2',
    TEACHERS: 'sae_docentes_v3',
    ATTENDANCE: 'sae_asistencia_v2'
  };

  const todayISO = () => new Date().toLocaleDateString('en-CA');

  const esc = (str) =>
    String(str ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));

  // Hash SHA-256 con Web Crypto API (o respaldo determinístico si se abre sin contexto seguro)
  async function hashPassword(password, salt) {
    const raw = `${salt}:${password}`;
    if (window.crypto && window.crypto.subtle) {
      const enc = new TextEncoder().encode(raw);
      const buf = await window.crypto.subtle.digest('SHA-256', enc);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  let state = {
    users: [],
    session: null,
    students: [],
    teachers: [],
    attendance: []
  };

  function saveState() {
    localStorage.setItem(KEYS.USERS, JSON.stringify(state.users));
    localStorage.setItem(KEYS.STUDENTS, JSON.stringify(state.students));
    localStorage.setItem(KEYS.TEACHERS, JSON.stringify(state.teachers));
    localStorage.setItem(KEYS.ATTENDANCE, JSON.stringify(state.attendance));
    if (state.session) {
      sessionStorage.setItem(KEYS.SESSION, JSON.stringify(state.session));
    } else {
      sessionStorage.removeItem(KEYS.SESSION);
    }
  }

  async function seedInitialData() {
    const existingUsers = JSON.parse(localStorage.getItem(KEYS.USERS) || 'null');
    if (!existingUsers || existingUsers.length === 0) {
      state.users = [
        {
          id: 'u-admin',
          name: 'Administrador General',
          username: 'admin',
          role: 'admin',
          salt: 'sae_salt_01',
          passHash: await hashPassword('Admin2026*', 'sae_salt_01')
        },
        {
          id: 'u-docente',
          name: 'Msc. Jhony Velasco',
          username: 'docente',
          role: 'docente',
          salt: 'sae_salt_02',
          passHash: await hashPassword('Docente2026*', 'sae_salt_02')
        },
        {
          id: 'u-est1',
          name: 'Diego Merelo',
          username: 'diego.merelo',
          role: 'estudiante',
          salt: 'sae_salt_03',
          passHash: await hashPassword('Est2026*', 'sae_salt_03')
        }
      ];
    } else {
      state.users = existingUsers;
    }

    // Conserva estudiantes previos si ya existían en localStorage (compatibilidad v2)
    const existingStudents = JSON.parse(localStorage.getItem(KEYS.STUDENTS) || 'null');
    if (!existingStudents || existingStudents.length === 0) {
      state.students = [
        { id: 'est-1', name: 'Diego Merelo', course: '3.º Informática', parallel: 'A', username: 'diego.merelo' },
        { id: 'est-2', name: 'Paula Merelo', course: '3.º Informática', parallel: 'A', username: 'paula.merelo' },
        { id: 'est-3', name: 'Ana Pérez', course: '3.º Informática', parallel: 'B', username: 'ana.perez' }
      ];
    } else {
      state.students = existingStudents.map((s) => ({
        ...s,
        parallel: s.parallel || 'A',
        username: s.username || ''
      }));
    }

    const existingTeachers = JSON.parse(localStorage.getItem(KEYS.TEACHERS) || 'null');
    if (!existingTeachers || existingTeachers.length === 0) {
      state.teachers = [
        { id: 'doc-1', name: 'Msc. Jhony Velasco', subject: 'Aplicaciones Ofimáticas', course: '3.º Informática - A' },
        { id: 'doc-2', name: 'Ing. María Torres', subject: 'Programación y Bases de Datos', course: '3.º Informática - B' }
      ];
    } else {
      state.teachers = existingTeachers;
    }

    const existingAtt = JSON.parse(localStorage.getItem(KEYS.ATTENDANCE) || 'null');
    if (!existingAtt || existingAtt.length === 0) {
      const d = todayISO();
      state.attendance = [
        { id: 'est-1', date: d, status: 'Presente' },
        { id: 'est-2', date: d, status: 'Atrasado' },
        { id: 'est-3', date: d, status: 'Justificado' }
      ];
    } else {
      state.attendance = existingAtt.map((a) => ({
        ...a,
        status: normalizeStatus(a.status)
      }));
    }

    const savedSession = JSON.parse(sessionStorage.getItem(KEYS.SESSION) || 'null');
    if (savedSession) state.session = savedSession;

    saveState();
  }

  function normalizeStatus(st) {
    if (st === 'Atraso') return 'Atrasado';
    if (st === 'Falta') return 'Ausente';
    return st;
  }

  function badgeClass(status) {
    if (status === 'Presente') return 'badge-green';
    if (status === 'Atrasado') return 'badge-amber';
    if (status === 'Justificado') return 'badge-sky';
    if (status === 'Ausente') return 'badge-red';
    return 'badge-gray';
  }

  function roleLabel(role) {
    if (role === 'admin') return 'Administrador';
    if (role === 'docente') return 'Docente';
    return 'Estudiante';
  }

  // --- AUTENTICACIÓN ---
  function initAuthEvents() {
    $$('.auth-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        $$('.auth-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        const target = tab.dataset.authTab;
        $('#loginForm').classList.toggle('hidden', target !== 'login');
        $('#registerForm').classList.toggle('hidden', target !== 'register');
        $('#authError').classList.add('hidden');
        $('#regMsg').classList.add('hidden');
      });
    });

    $('#regRole').addEventListener('change', (e) => {
      $('#regCourseGroup').classList.toggle('hidden', e.target.value !== 'estudiante');
    });

    $('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const role = $('#loginRole').value;
      const username = $('#loginUser').value.trim().toLowerCase();
      const pass = $('#loginPass').value;

      const user = state.users.find(
        (u) => u.username.toLowerCase() === username && u.role === role
      );

      if (!user) {
        showAuthError('Usuario no encontrado para el perfil seleccionado.');
        return;
      }

      const computed = await hashPassword(pass, user.salt);
      if (computed !== user.passHash) {
        showAuthError('Contraseña incorrecta. Verifique sus datos.');
        return;
      }

      state.session = {
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role
      };
      saveState();
      enterApp();
    });

    $('#registerForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('#regName').value.trim();
      const role = $('#regRole').value;
      const courseRaw = $('#regCourse').value.trim() || '3.º Informática - A';
      const username = $('#regUser').value.trim().toLowerCase();
      const pass = $('#regPass').value;

      if (state.users.some((u) => u.username.toLowerCase() === username)) {
        showRegMsg('Ese nombre de usuario ya está registrado.', true);
        return;
      }

      const salt = 'salt_' + Date.now();
      const passHash = await hashPassword(pass, salt);
      const newUser = {
        id: 'u-' + Date.now(),
        name,
        username,
        role,
        salt,
        passHash
      };
      state.users.push(newUser);

      if (role === 'estudiante') {
        const parts = courseRaw.split('-');
        const cName = (parts[0] || '3.º Informática').trim();
        const pName = (parts[1] || 'A').trim().toUpperCase();
        state.students.push({
          id: 'est-' + Date.now(),
          name,
          course: cName,
          parallel: pName,
          username
        });
      }

      saveState();
      e.target.reset();
      showRegMsg('Cuenta creada correctamente. Ya puede iniciar sesión.', false);
    });

    $('#logoutBtn').addEventListener('click', () => {
      state.session = null;
      saveState();
      $('#appShell').classList.add('hidden');
      $('#authScreen').classList.remove('hidden');
      $('#loginPass').value = '';
    });
  }

  function showAuthError(msg) {
    const el = $('#authError');
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function showRegMsg(msg, isErr) {
    const el = $('#regMsg');
    el.textContent = msg;
    el.className = 'alert ' + (isErr ? 'alert-danger' : 'alert-success');
    el.classList.remove('hidden');
  }

  // --- NAVEGACIÓN Y ROLES ---
  function enterApp() {
    $('#authScreen').classList.add('hidden');
    $('#appShell').classList.remove('hidden');

    const { name, role } = state.session;
    $('#userDisplayName').textContent = name;
    $('#userRoleBadge').textContent = roleLabel(role);
    $('#userAvatar').textContent = name.charAt(0).toUpperCase();

    // Control de visibilidad de menú según rol
    $$('#sidebarNav .nav-item').forEach((btn) => {
      const allowed = btn.dataset.roles;
      if (!allowed) {
        btn.classList.remove('hidden');
      } else {
        btn.classList.toggle('hidden', !allowed.split(',').includes(role));
      }
    });

    switchView('dashboard');
    renderAll();
  }

  const VIEW_META = {
    dashboard: ['Panel Principal', 'Resumen general y estadísticas de asistencia'],
    attendance: ['Registro de Asistencia', 'Control diario por curso, paralelo y fecha'],
    students: ['Administración de Estudiantes', 'Registro, edición y asignación de curso y paralelo'],
    teachers: ['Docentes y Usuarios', 'Gestión de planta docente institucional'],
    reports: ['Reportes y Exportación CSV', 'Consolidado diario, semanal, mensual y porcentajes'],
    backup: ['Respaldo y Datos', 'Copias de seguridad locales en formato JSON']
  };

  function switchView(viewId) {
    $$('.view-section').forEach((sec) => sec.classList.add('hidden'));
    const target = $(`#view-${viewId}`);
    if (target) target.classList.remove('hidden');

    $$('#sidebarNav .nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewId);
    });

    const [title, sub] = VIEW_META[viewId] || ['SAE', ''];
    $('#viewTitle').textContent = title;
    $('#viewSubtitle').textContent = sub;
    $('#sidebar').classList.remove('open');
  }

  // --- RENDERIZADO GLOBAL ---
  function getCourseList() {
    const set = new Set(state.students.map((s) => `${s.course} - ${s.parallel}`));
    return Array.from(set).sort();
  }

  function populateCourseFilters() {
    const courses = getCourseList();
    ['#attFilterCourse', '#stuFilterCourse', '#repCourse'].forEach((selId) => {
      const el = $(selId);
      if (!el) return;
      const current = el.value;
      const firstLabel = selId === '#stuFilterCourse' ? 'Todos los cursos' : 'Todos los cursos y paralelos';
      el.innerHTML = `<option value="">${firstLabel}</option>` +
        courses.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
      if (courses.includes(current)) el.value = current;
    });
  }

  function getStatusFor(studentId, date) {
    const rec = state.attendance.find((a) => a.id === studentId && a.date === date);
    return rec ? rec.status : '';
  }

  function renderDashboard() {
    const date = $('#globalDate').value;
    const totalStu = state.students.length;
    const totalTch = state.teachers.length;

    const dailyStatuses = state.students.map((s) => getStatusFor(s.id, date));
    const present = dailyStatuses.filter((x) => x === 'Presente').length;
    const absent = dailyStatuses.filter((x) => x === 'Ausente').length;
    const late = dailyStatuses.filter((x) => x === 'Atrasado').length;
    const justified = dailyStatuses.filter((x) => x === 'Justificado').length;

    $('#kpiStudents').textContent = totalStu;
    $('#kpiTeachers').textContent = totalTch;
    $('#kpiPresent').textContent = present;
    $('#kpiAbsent').textContent = absent;
    $('#kpiLate').textContent = late;
    $('#kpiJustified').textContent = justified;

    const pct = (n) => (totalStu > 0 ? Math.round((n / totalStu) * 100) : 0);
    const pPres = pct(present);
    const pLate = pct(late);
    const pJust = pct(justified);
    const pAbs = pct(absent);

    $('#pctPresent').textContent = `${pPres}%`;
    $('#pctLate').textContent = `${pLate}%`;
    $('#pctJustified').textContent = `${pJust}%`;
    $('#pctAbsent').textContent = `${pAbs}%`;

    $('#barPresent').style.width = `${pPres}%`;
    $('#barLate').style.width = `${pLate}%`;
    $('#barJustified').style.width = `${pJust}%`;
    $('#barAbsent').style.width = `${pAbs}%`;

    const effectivePct = totalStu > 0 ? Math.round(((present + late + justified) / totalStu) * 100) : 0;
    $('#dashRateBadge').textContent = `${effectivePct}% Efectividad`;

    // Resumen por curso y paralelo
    const courses = getCourseList();
    $('#courseSummaryBody').innerHTML = courses.length
      ? courses.map((cp) => {
          const group = state.students.filter((s) => `${s.course} - ${s.parallel}` === cp);
          const presGroup = group.filter((s) => getStatusFor(s.id, date) === 'Presente').length;
          const rate = group.length ? Math.round((presGroup / group.length) * 100) : 0;
          return `<tr>
            <td><strong>${esc(cp)}</strong></td>
            <td>${group.length}</td>
            <td>${presGroup}</td>
            <td><span class="badge badge-blue">${rate}%</span></td>
          </tr>`;
        }).join('')
      : `<tr><td colspan="4" class="empty-state">Sin cursos registrados</td></tr>`;

    // Vista individual si el usuario logueado es Estudiante
    const isStudent = state.session?.role === 'estudiante';
    $('#studentPersonalCard').classList.toggle('hidden', !isStudent);
    if (isStudent) {
      const stuProfile = state.students.find(
        (s) =>
          (s.username && s.username.toLowerCase() === state.session.username.toLowerCase()) ||
          s.name.toLowerCase() === state.session.name.toLowerCase()
      );
      if (stuProfile) {
        const myRecords = state.attendance
          .filter((a) => a.id === stuProfile.id)
          .sort((a, b) => b.date.localeCompare(a.date));
        const valid = myRecords.filter((r) => r.status !== 'Ausente').length;
        const myRate = myRecords.length ? Math.round((valid / myRecords.length) * 100) : 100;
        $('#studentPersonalRate').textContent = `${myRate}% Asistencia acumulada`;
        $('#studentPersonalBody').innerHTML = myRecords.length
          ? myRecords.map((r) => `<tr>
              <td>${esc(r.date)}</td>
              <td>${esc(stuProfile.course)} - ${esc(stuProfile.parallel)}</td>
              <td><span class="badge ${badgeClass(r.status)}">${esc(r.status)}</span></td>
              <td>Registro verificado por docente</td>
            </tr>`).join('')
          : `<tr><td colspan="4" class="empty-state">Aún no tienes registros de asistencia.</td></tr>`;
      } else {
        $('#studentPersonalBody').innerHTML = `<tr><td colspan="4" class="empty-state">Tu cuenta aún no está vinculada a una ficha de estudiante. Solicita al administrador vincular tu usuario (${esc(state.session.username)}).</td></tr>`;
      }
    }
  }

  function renderAttendanceTable() {
    const date = $('#globalDate').value;
    const courseFilter = $('#attFilterCourse').value;
    const query = $('#attSearchInput').value.trim().toLowerCase();

    const list = state.students.filter((s) => {
      const cp = `${s.course} - ${s.parallel}`;
      const matchCourse = !courseFilter || cp === courseFilter;
      const matchText = !query || `${s.name} ${cp}`.toLowerCase().includes(query);
      return matchCourse && matchText;
    });

    $('#attendanceEmpty').classList.toggle('hidden', list.length > 0);
    $('#attendanceTableBody').innerHTML = list.map((s) => {
      const st = getStatusFor(s.id, date);
      return `<tr>
        <td><strong>${esc(s.name)}</strong></td>
        <td>${esc(s.course)}</td>
        <td><span class="badge badge-blue">${esc(s.parallel)}</span></td>
        <td><span class="badge ${badgeClass(st)}">${st || 'Sin registrar'}</span></td>
        <td>
          <div class="action-group">
            <button class="btn btn-mini btn-present" data-att="Presente" data-id="${s.id}">Presente</button>
            <button class="btn btn-mini btn-absent" data-att="Ausente" data-id="${s.id}">Ausente</button>
            <button class="btn btn-mini btn-late" data-att="Atrasado" data-id="${s.id}">Atrasado</button>
            <button class="btn btn-mini btn-justified" data-att="Justificado" data-id="${s.id}">Justificado</button>
          </div>
        </td>
      </tr>`;
    }).join('');
  }

  function renderStudentsTable() {
    const courseFilter = $('#stuFilterCourse').value;
    const query = $('#stuSearchInput').value.trim().toLowerCase();

    const list = state.students.filter((s) => {
      const cp = `${s.course} - ${s.parallel}`;
      const matchCourse = !courseFilter || cp === courseFilter;
      const matchText = !query || `${s.name} ${cp} ${s.username}`.toLowerCase().includes(query);
      return matchCourse && matchText;
    });

    $('#studentsEmpty').classList.toggle('hidden', list.length > 0);
    $('#studentsTableBody').innerHTML = list.map((s) => `<tr>
      <td><strong>${esc(s.name)}</strong></td>
      <td>${esc(s.course)}</td>
      <td><span class="badge badge-blue">Paralelo ${esc(s.parallel)}</span></td>
      <td><code>${esc(s.username || '—')}</code></td>
      <td>
        <div class="action-group">
          <button class="btn btn-mini btn-soft" data-edit-stu="${s.id}">Editar</button>
          <button class="btn btn-mini btn-danger-soft" data-del-stu="${s.id}">Eliminar</button>
        </div>
      </td>
    </tr>`).join('');
  }

  function renderTeachersTable() {
    $('#teachersTableBody').innerHTML = state.teachers.length
      ? state.teachers.map((t) => `<tr>
          <td><strong>${esc(t.name)}</strong></td>
          <td>${esc(t.subject)}</td>
          <td>${esc(t.course)}</td>
          <td><button class="btn btn-mini btn-danger-soft" data-del-tch="${t.id}">Eliminar</button></td>
        </tr>`).join('')
      : `<tr><td colspan="4" class="empty-state">No hay docentes registrados.</td></tr>`;
  }

  function getFilteredReportRecords() {
    const period = $('#repPeriod').value;
    const courseFilter = $('#repCourse').value;
    const activeDate = $('#globalDate').value;

    const baseDate = new Date(activeDate + 'T00:00:00');
    const weekStart = new Date(baseDate);
    weekStart.setDate(baseDate.getDate() - 6);
    const weekStartISO = weekStart.toLocaleDateString('en-CA');
    const monthPrefix = activeDate.slice(0, 7);

    return state.attendance
      .map((a) => {
        const stu = state.students.find((s) => s.id === a.id);
        return stu ? { ...a, student: stu } : null;
      })
      .filter(Boolean)
      .filter((rec) => {
        const cp = `${rec.student.course} - ${rec.student.parallel}`;
        if (courseFilter && cp !== courseFilter) return false;
        if (period === 'daily') return rec.date === activeDate;
        if (period === 'weekly') return rec.date >= weekStartISO && rec.date <= activeDate;
        if (period === 'monthly') return rec.date.startsWith(monthPrefix);
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  function renderReports() {
    const records = getFilteredReportRecords();
    const courseFilter = $('#repCourse').value;

    const total = records.length;
    const pres = records.filter((r) => r.status === 'Presente').length;
    const late = records.filter((r) => r.status === 'Atrasado').length;
    const just = records.filter((r) => r.status === 'Justificado').length;
    const abs = records.filter((r) => r.status === 'Ausente').length;
    const pct = total > 0 ? Math.round(((pres + late + just) / total) * 100) : 0;

    $('#repTotalRec').textContent = total;
    $('#repPres').textContent = pres;
    $('#repLate').textContent = late;
    $('#repJust').textContent = just;
    $('#repAbs').textContent = abs;
    $('#repPct').textContent = `${pct}%`;

    // Tabla de porcentajes por estudiante
    const targetStudents = state.students.filter((s) => {
      const cp = `${s.course} - ${s.parallel}`;
      return !courseFilter || cp === courseFilter;
    });

    $('#reportSummaryBody').innerHTML = targetStudents.map((s) => {
      const sRecs = records.filter((r) => r.id === s.id);
      const sp = sRecs.filter((r) => r.status === 'Presente').length;
      const sl = sRecs.filter((r) => r.status === 'Atrasado').length;
      const sj = sRecs.filter((r) => r.status === 'Justificado').length;
      const sa = sRecs.filter((r) => r.status === 'Ausente').length;
      const rate = sRecs.length ? Math.round(((sp + sl + sj) / sRecs.length) * 100) : 0;
      return `<tr>
        <td><strong>${esc(s.name)}</strong></td>
        <td>${esc(s.course)} - ${esc(s.parallel)}</td>
        <td>${sp}</td>
        <td>${sl}</td>
        <td>${sj}</td>
        <td>${sa}</td>
        <td><span class="badge ${rate >= 80 ? 'badge-green' : rate >= 60 ? 'badge-amber' : 'badge-red'}">${rate}%</span></td>
      </tr>`;
    }).join('');

    // Tabla detalle
    const canDelete = state.session?.role === 'admin' || state.session?.role === 'docente';
    $('#reportEmpty').classList.toggle('hidden', records.length > 0);
    $('#reportDetailBody').innerHTML = records.map((r) => `<tr>
      <td>${esc(r.date)}</td>
      <td><strong>${esc(r.student.name)}</strong></td>
      <td>${esc(r.student.course)}</td>
      <td>${esc(r.student.parallel)}</td>
      <td><span class="badge ${badgeClass(r.status)}">${esc(r.status)}</span></td>
      <td>${canDelete ? `<button class="btn btn-mini btn-danger-soft" data-del-att="${r.id}" data-date="${r.date}">Eliminar</button>` : '—'}</td>
    </tr>`).join('');
  }

  function renderAll() {
    populateCourseFilters();
    renderDashboard();
    renderAttendanceTable();
    renderStudentsTable();
    renderTeachersTable();
    renderReports();
  }

  // --- EXPORTACIÓN CSV Y RESPALDOS ---
  function downloadCSV(rows, filename) {
    const csvContent = '﻿' + rows.map((r) =>
      r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')
    ).join('
');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // --- EVENTOS DE NEGOCIO ---
  function initAppEvents() {
    $('#globalDate').value = todayISO();
    $('#globalDate').addEventListener('change', renderAll);

    // Menú lateral móvil y navegación
    $('#openSidebarBtn').addEventListener('click', () => $('#sidebar').classList.add('open'));
    $('#closeSidebarBtn').addEventListener('click', () => $('#sidebar').classList.remove('open'));
    $$('#sidebarNav .nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchView(btn.dataset.view);
        renderAll();
      });
    });

    // Registro de asistencia individual
    $('#attendanceTableBody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-att]');
      if (!btn) return;
      const id = btn.dataset.id;
      const status = btn.dataset.att;
      const date = $('#globalDate').value;

      const existing = state.attendance.find((a) => a.id === id && a.date === date);
      if (existing) {
        existing.status = status;
      } else {
        state.attendance.push({ id, date, status });
      }
      saveState();
      renderAll();
    });

    $('#attFilterCourse').addEventListener('change', renderAttendanceTable);
    $('#attSearchInput').addEventListener('input', renderAttendanceTable);

    $('#markAllPresentBtn').addEventListener('click', () => {
      const date = $('#globalDate').value;
      const courseFilter = $('#attFilterCourse').value;
      state.students.forEach((s) => {
        const cp = `${s.course} - ${s.parallel}`;
        if (courseFilter && cp !== courseFilter) return;
        const existing = state.attendance.find((a) => a.id === s.id && a.date === date);
        if (existing) existing.status = 'Presente';
        else state.attendance.push({ id: s.id, date, status: 'Presente' });
      });
      saveState();
      renderAll();
    });

    $('#clearDayAttBtn').addEventListener('click', () => {
      const date = $('#globalDate').value;
      if (confirm(`¿Desea borrar todos los registros de asistencia del ${date}?`)) {
        state.attendance = state.attendance.filter((a) => a.date !== date);
        saveState();
        renderAll();
      }
    });

    // Administración de Estudiantes (Crear / Editar / Eliminar)
    $('#studentForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const editId = $('#editStudentId').value;
      const name = $('#stuName').value.trim();
      const course = $('#stuCourse').value;
      const parallel = $('#stuParallel').value;
      const username = $('#stuUserLink').value.trim().toLowerCase();

      if (editId) {
        const stu = state.students.find((s) => s.id === editId);
        if (stu) {
          stu.name = name;
          stu.course = course;
          stu.parallel = parallel;
          stu.username = username;
        }
      } else {
        state.students.push({
          id: 'est-' + Date.now(),
          name,
          course,
          parallel,
          username
        });
      }

      resetStudentForm();
      saveState();
      renderAll();
    });

    $('#cancelEditStudentBtn').addEventListener('click', resetStudentForm);

    function resetStudentForm() {
      $('#studentForm').reset();
      $('#editStudentId').value = '';
      $('#studentFormTitle').textContent = 'Registrar Estudiante';
      $('#saveStudentBtn').textContent = 'Guardar Estudiante';
      $('#cancelEditStudentBtn').classList.add('hidden');
    }

    $('#studentsTableBody').addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-edit-stu]');
      if (editBtn) {
        const stu = state.students.find((s) => s.id === editBtn.dataset.editStu);
        if (!stu) return;
        $('#editStudentId').value = stu.id;
        $('#stuName').value = stu.name;
        $('#stuCourse').value = stu.course;
        $('#stuParallel').value = stu.parallel;
        $('#stuUserLink').value = stu.username || '';
        $('#studentFormTitle').textContent = 'Editar Estudiante';
        $('#saveStudentBtn').textContent = 'Actualizar Estudiante';
        $('#cancelEditStudentBtn').classList.remove('hidden');
        return;
      }

      const delBtn = e.target.closest('[data-del-stu]');
      if (delBtn) {
        const stu = state.students.find((s) => s.id === delBtn.dataset.delStu);
        if (stu && confirm(`¿Eliminar a ${stu.name} y todo su historial de asistencia?`)) {
          state.students = state.students.filter((s) => s.id !== stu.id);
          state.attendance = state.attendance.filter((a) => a.id !== stu.id);
          saveState();
          renderAll();
        }
      }
    });

    $('#stuFilterCourse').addEventListener('change', renderStudentsTable);
    $('#stuSearchInput').addEventListener('input', renderStudentsTable);

    // Docentes
    $('#teacherForm').addEventListener('submit', (e) => {
      e.preventDefault();
      state.teachers.push({
        id: 'doc-' + Date.now(),
        name: $('#tchName').value.trim(),
        subject: $('#tchSubject').value.trim(),
        course: $('#tchCourse').value.trim()
      });
      e.target.reset();
      saveState();
      renderAll();
    });

    $('#teachersTableBody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-del-tch]');
      if (!btn) return;
      if (confirm('¿Eliminar este registro docente?')) {
        state.teachers = state.teachers.filter((t) => t.id !== btn.dataset.delTch);
        saveState();
        renderAll();
      }
    });

    // Reportes y exportación CSV
    $('#repPeriod').addEventListener('change', renderReports);
    $('#repCourse').addEventListener('change', renderReports);

    $('#reportDetailBody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-del-att]');
      if (!btn) return;
      if (confirm('¿Eliminar este registro de asistencia?')) {
        state.attendance = state.attendance.filter(
          (a) => !(a.id === btn.dataset.delAtt && a.date === btn.dataset.date)
        );
        saveState();
        renderAll();
      }
    });

    $('#exportReportCsvBtn').addEventListener('click', () => {
      const recs = getFilteredReportRecords();
      const rows = [
        ['Fecha', 'Estudiante', 'Curso', 'Paralelo', 'Estado'],
        ...recs.map((r) => [r.date, r.student.name, r.student.course, r.student.parallel, r.status])
      ];
      downloadCSV(rows, `SAE_Reporte_${$('#repPeriod').value}_${$('#globalDate').value}.csv`);
    });

    $('#exportSummaryCsvBtn').addEventListener('click', () => {
      const recs = getFilteredReportRecords();
      const rows = [
        ['Estudiante', 'Curso', 'Paralelo', 'Presentes', 'Atrasados', 'Justificados', 'Ausentes', 'Porcentaje Asistencia'],
        ...state.students.map((s) => {
          const sr = recs.filter((r) => r.id === s.id);
          const p = sr.filter((r) => r.status === 'Presente').length;
          const l = sr.filter((r) => r.status === 'Atrasado').length;
          const j = sr.filter((r) => r.status === 'Justificado').length;
          const a = sr.filter((r) => r.status === 'Ausente').length;
          const pct = sr.length ? Math.round(((p + l + j) / sr.length) * 100) + '%' : '0%';
          return [s.name, s.course, s.parallel, p, l, j, a, pct];
        })
      ];
      downloadCSV(rows, `SAE_Porcentajes_${$('#globalDate').value}.csv`);
    });

    // Respaldo JSON
    $('#downloadJsonBtn').addEventListener('click', () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        students: state.students,
        teachers: state.teachers,
        attendance: state.attendance
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SAE_Respaldo_${todayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    $('#restoreJsonInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          if (Array.isArray(data.students)) state.students = data.students;
          if (Array.isArray(data.teachers)) state.teachers = data.teachers;
          if (Array.isArray(data.attendance)) state.attendance = data.attendance;
          saveState();
          renderAll();
          alert('Respaldo restaurado correctamente.');
        } catch {
          alert('El archivo seleccionado no es un respaldo JSON válido.');
        }
      };
      reader.readAsText(file);
    });

    $('#resetDemoBtn').addEventListener('click', async () => {
      if (confirm('¿Restaurar todos los datos iniciales de demostración?')) {
        Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
        await seedInitialData();
        renderAll();
      }
    });
  }

  // Arranque
  (async function bootstrap() {
    await seedInitialData();
    initAuthEvents();
    initAppEvents();
    if (state.session) {
      enterApp();
    }
  })();
})();
