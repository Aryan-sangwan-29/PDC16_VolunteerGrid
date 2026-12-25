const state = {
  user: null,
  view: 'landing',
  authRole: 'volunteer',
  events: [],
  selectedEventId: null,
  inspectData: null,
  applications: [],
  managerEvents: [],
  manageData: null,
  manageTab: 'requests', // requests | approvals | tasks
  certTarget: null,
  search: '',
  modeFilter: 'All'
};

const $ = (id) => document.getElementById(id);

function initTheme() {
  const saved = localStorage.getItem('vg_theme') || 'dark';
  document.body.classList.toggle('light-theme', saved === 'light');
  syncThemeButton();
}

function syncThemeButton() {
  const btn = $('themeToggleBtn');
  if (!btn) return;
  const isLight = document.body.classList.contains('light-theme');
  btn.textContent = isLight ? 'Dark Mode' : 'Light Mode';
  btn.onclick = () => {
    const nextLight = !document.body.classList.contains('light-theme');
    document.body.classList.toggle('light-theme', nextLight);
    localStorage.setItem('vg_theme', nextLight ? 'light' : 'dark');
    syncThemeButton();
  };
}

function showToast(msg, isError = false) {
  const el = $('toastBanner');
  el.textContent = msg;
  el.className = `toast ${isError ? 'error' : ''}`;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 3600);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function renderChrome() {
  const nav = $('navLinks');
  const authBox = $('authActions');
  const isLight = document.body.classList.contains('light-theme');
  const themeBtnHtml = `<button class="btn btn-ghost btn-sm" id="themeToggleBtn" type="button">${isLight ? 'Dark Mode' : 'Light Mode'}</button>`;

  if (!state.user) {
    nav.innerHTML = `<button class="nav-btn ${state.view === 'landing' ? 'active' : ''}" data-nav="landing">Home</button>`;
    authBox.innerHTML = `
      ${themeBtnHtml}
      <button class="btn btn-ghost btn-sm" id="topVolBtn">Volunteer Portal</button>
      <button class="btn btn-lime btn-sm" id="topMgrBtn">Manager Portal</button>
    `;
    $('topVolBtn').onclick = () => openAuth('volunteer');
    $('topMgrBtn').onclick = () => openAuth('manager');
  } else if (state.user.role === 'volunteer') {
    nav.innerHTML = `
      <button class="nav-btn ${state.view === 'events' ? 'active' : ''}" data-nav="events">Events Board</button>
      <button class="nav-btn ${state.view === 'my-apps' ? 'active' : ''}" data-nav="my-apps">My Applications</button>
      <button class="nav-btn ${state.view === 'accepted' ? 'active' : ''}" data-nav="accepted">Accepted / Hired</button>
      <button class="nav-btn ${state.view === 'profile' ? 'active' : ''}" data-nav="profile">Profile</button>
    `;
    authBox.innerHTML = `
      ${themeBtnHtml}
      <span class="pill pill-lime">${escapeHtml(state.user.name)} · Volunteer</span>
      <button class="btn btn-ghost btn-sm" id="logoutBtn">Logout</button>
    `;
    $('logoutBtn').onclick = logout;
  } else {
    nav.innerHTML = `
      <button class="nav-btn ${state.view === 'manager-dash' ? 'active' : ''}" data-nav="manager-dash">My Events</button>
      <button class="nav-btn ${state.view === 'create-event' ? 'active' : ''}" data-nav="create-event">+ Publish Event</button>
      <button class="nav-btn ${state.view === 'events' ? 'active' : ''}" data-nav="events">Live Board</button>
      <button class="nav-btn ${state.view === 'profile' ? 'active' : ''}" data-nav="profile">Profile</button>
    `;
    authBox.innerHTML = `
      ${themeBtnHtml}
      <span class="pill pill-coral">${escapeHtml(state.user.name)} · Manager</span>
      <button class="btn btn-ghost btn-sm" id="logoutBtn">Logout</button>
    `;
    $('logoutBtn').onclick = logout;
  }

  syncThemeButton();
  nav.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.onclick = () => navigate(btn.dataset.nav);
  });
}

async function logout() {
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  state.user = null;
  state.view = 'landing';
  state.certTarget = null;
  renderChrome();
  renderView();
  showToast('Logged out cleanly.');
}

function openAuth(role) {
  state.authRole = role;
  state.view = 'auth';
  renderChrome();
  renderView();
}

async function navigate(view, id = null) {
  state.view = view;
  if (id !== null) state.selectedEventId = id;
  renderChrome();

  try {
    if (view === 'events') {
      const q = encodeURIComponent(state.search);
      const mode = encodeURIComponent(state.modeFilter);
      const data = await api(`/api/events?q=${q}&mode=${mode}`);
      state.events = data.events;
    } else if (view === 'inspect') {
      state.inspectData = await api(`/api/events/${state.selectedEventId}`);
    } else if (view === 'my-apps' || view === 'accepted') {
      const data = await api('/api/volunteer/applications');
      state.applications = data.applications;
    } else if (view === 'manager-dash') {
      const data = await api('/api/manager/events');
      state.managerEvents = data.events;
    } else if (view === 'manage-event') {
      state.manageData = await api(`/api/manager/events/${state.selectedEventId}/manage`);
    }
  } catch (err) {
    showToast(err.message, true);
  }
  renderView();
}

function statusPill(status) {
  if (status === 'hired') return '<span class="pill pill-lime">Accepted / Hired</span>';
  if (status === 'shortlisted') return '<span class="pill pill-cyan">Mutual Interest · Unlocked</span>';
  if (status === 'rejected') return '<span class="pill pill-coral">Rejected</span>';
  return '<span class="pill pill-amber">Pending</span>';
}

function drawCertificateCanvas({ volunteerName, eventTitle, orgName, eventDate, certId }) {
  const canvas = $('certCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0A0F0D');
  grad.addColorStop(1, '#14221C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#A3E635';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  ctx.strokeStyle = '#FF6B4A';
  ctx.lineWidth = 2;
  ctx.strokeRect(38, 38, w - 76, h - 76);

  ctx.fillStyle = '#A3E635';
  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('VOLUNTEERGRID · OFFICIAL CONTRIBUTION CERTIFICATE', w / 2, 105);

  ctx.fillStyle = '#F2F7F4';
  ctx.font = 'bold 46px "Space Grotesk", sans-serif';
  ctx.fillText('Certificate of Volunteering', w / 2, 175);

  ctx.fillStyle = '#93A89E';
  ctx.font = '22px "Space Grotesk", sans-serif';
  ctx.fillText('This proudly certifies that', w / 2, 235);

  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 42px "Space Grotesk", sans-serif';
  ctx.fillText(volunteerName || 'Volunteer', w / 2, 295);

  ctx.fillStyle = '#F2F7F4';
  ctx.font = '23px "Space Grotesk", sans-serif';
  ctx.fillText(`has completed volunteering for "${eventTitle}"`, w / 2, 355);

  ctx.fillStyle = '#FF6B4A';
  ctx.font = 'bold 24px "Space Grotesk", sans-serif';
  ctx.fillText(`Organization: ${orgName}`, w / 2, 405);

  ctx.fillStyle = '#93A89E';
  ctx.font = '18px "JetBrains Mono", monospace';
  ctx.fillText(`Event Date: ${eventDate || 'Completed'}   |   Certificate ID: ${certId}`, w / 2, 480);
}

function renderCertificateBlock() {
  if (!state.certTarget) return '';
  return `
    <div class="cert-preview">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div>
          <span class="pill pill-lime">Digital Certificate Ready</span>
          <strong style="margin-left:8px;">${escapeHtml(state.certTarget.eventTitle)}</strong>
        </div>
        <div class="inline-actions" style="margin:0;">
          <button class="btn btn-lime btn-sm" id="downloadCertBtn">Download PNG Certificate</button>
          <button class="btn btn-ghost btn-sm" id="closeCertBtn">Close</button>
        </div>
      </div>
      <canvas id="certCanvas" width="1120" height="560"></canvas>
    </div>
  `;
}

function bindCertificateBlock() {
  if (!state.certTarget) return;
  drawCertificateCanvas(state.certTarget);
  $('closeCertBtn').onclick = () => { state.certTarget = null; renderView(); };
  $('downloadCertBtn').onclick = () => {
    const canvas = $('certCanvas');
    const a = document.createElement('a');
    a.download = `VolunteerGrid-Certificate-${state.certTarget.certId}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
    showToast('Certificate downloaded!');
  };
}

function renderView() {
  const root = $('appRoot');

  if (!state.user && state.view !== 'auth') {
    root.innerHTML = `
      <section class="hero-plain">
        <span class="pill pill-lime">VolunteerGrid · Event & Hiring Network</span>
        <h1>Match talent to missions. <span>Unlock numbers</span> on mutual interest.</h1>
        <p class="hero-copy">
          VolunteerGrid connects campus drives, NGOs, and event teams with volunteers who actually show up.
          Inspect full event briefs, mark interest, unlock phone numbers only after mutual confirmation, and track live task sheets.
        </p>
        <p class="hero-copy">
          Managers publish roles with mode, pay-scale, and headcount. Volunteers apply, get called after mutual interest, toggle Completed / Not Completed tasks, and download certificates.
        </p>
        <hr class="hero-rule" />
        <div class="role-grid">
          <div class="role-box volunteer-box">
            <span class="pill pill-lime">Volunteer</span>
            <h2>Volunteer Access</h2>
            <p>Browse live events, inspect full briefs, mark Interested, view Accepted / Hired events, update task sheets, and download certificates.</p>
            <div class="inline-actions">
              <button class="btn btn-lime" id="heroVolOpen">Open Volunteer Login & Signup</button>
            </div>
          </div>
          <div class="role-box manager-box">
            <span class="pill pill-coral">Manager / Hirer</span>
            <h2>Hirer / Manager Access</h2>
            <p>Publish event cards, manage Requests, Approvals, and Task Manager tabs, and issue volunteering certificates.</p>
            <div class="inline-actions">
              <button class="btn btn-coral" id="heroMgrOpen">Open Manager Login & Signup</button>
            </div>
          </div>
        </div>
      </section>
    `;
    $('heroVolOpen').onclick = () => openAuth('volunteer');
    $('heroMgrOpen').onclick = () => openAuth('manager');
    return;
  }

  if (state.view === 'auth') {
    const isManager = state.authRole === 'manager';
    const roleLabel = isManager ? 'Manager / Hirer' : 'Volunteer';
    const btnClass = isManager ? 'btn-coral' : 'btn-lime';
    const themeClass = isManager ? 'manager-theme' : '';

    root.innerHTML = `
      <div>
        <div class="page-head">
          <div>
            <span class="pill ${isManager ? 'pill-coral' : 'pill-lime'}">${roleLabel} Gate</span>
            <h1 style="margin-top:8px;">${roleLabel} — Login & Create Account</h1>
            <p class="prose-block" style="margin:6px 0 0;">Separate boxes for existing login and new account creation.</p>
          </div>
          <div class="inline-actions" style="margin:0;">
            <button class="btn btn-sm ${!isManager ? 'btn-lime' : 'btn-ghost'}" id="switchVol">Volunteer Boxes</button>
            <button class="btn btn-sm ${isManager ? 'btn-coral' : 'btn-ghost'}" id="switchMgr">Manager Boxes</button>
            <button class="btn btn-ghost btn-sm" id="backLandingBtn">← Home</button>
          </div>
        </div>

        <div class="auth-split">
          <div class="auth-box login-box ${themeClass}">
            <span class="pill pill-cyan">Existing Account</span>
            <h3>${roleLabel} Login</h3>
            <form id="loginForm" class="form-grid" style="margin-top:12px;">
              <div class="field full"><label>Email</label><input name="email" type="email" required placeholder="you@example.com" /></div>
              <div class="field full"><label>Password</label><input name="password" type="password" required minlength="6" placeholder="Your password" /></div>
              <div class="field full"><button class="btn ${btnClass}" type="submit">Login as ${roleLabel}</button></div>
            </form>
          </div>

          <div class="auth-box signup-box ${themeClass}">
            <span class="pill ${isManager ? 'pill-coral' : 'pill-lime'}">New Account</span>
            <h3>Create ${roleLabel} Account</h3>
            <form id="signupForm" class="form-grid" style="margin-top:12px;">
              <div class="field"><label>Full Name</label><input name="name" required placeholder="Aryan Sangwan" /></div>
              <div class="field"><label>Phone Number</label><input name="phone" required placeholder="+91 98765 43210" /></div>
              ${isManager
                ? `<div class="field full"><label>Organization / Team Name</label><input name="org_name" placeholder="Prera / Campus Collective" /></div>`
                : `
                  <div class="field"><label>Core Skills</label><input name="skills" placeholder="Photography, Stage Ops, Design" /></div>
                  <div class="field"><label>Availability</label><input name="availability" placeholder="Weekends & Evenings" /></div>
                `}
              <div class="field"><label>Email</label><input name="email" type="email" required placeholder="you@example.com" /></div>
              <div class="field"><label>Password</label><input name="password" type="password" required minlength="6" placeholder="Min 6 characters" /></div>
              <div class="field full"><button class="btn ${btnClass}" type="submit">Create ${roleLabel} Account</button></div>
            </form>
          </div>
        </div>
      </div>
    `;
    $('backLandingBtn').onclick = () => { state.view = 'landing'; renderChrome(); renderView(); };
    $('switchVol').onclick = () => openAuth('volunteer');
    $('switchMgr').onclick = () => openAuth('manager');

    $('loginForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      fd.role = state.authRole;
      try {
        const res = await api('/api/auth/login', { method: 'POST', body: JSON.stringify(fd) });
        state.user = res.user;
        showToast(`Signed in as ${state.user.name}`);
        await navigate(state.user.role === 'manager' ? 'manager-dash' : 'events');
      } catch (err) { showToast(err.message, true); }
    };

    $('signupForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      fd.role = state.authRole;
      try {
        const res = await api('/api/auth/signup', { method: 'POST', body: JSON.stringify(fd) });
        state.user = res.user;
        showToast(`Account created for ${state.user.name}`);
        await navigate(state.user.role === 'manager' ? 'manager-dash' : 'events');
      } catch (err) { showToast(err.message, true); }
    };
    return;
  }

  if (state.view === 'events') {
    root.innerHTML = `
      <div class="page-head">
        <div>
          <h2>Live Events</h2>
          <p class="prose-block" style="margin:6px 0 0;">Inspect any event card to read the full brief and click I'm Interested.</p>
        </div>
        <div class="inline-actions" style="margin:0;">
          <input id="searchInput" value="${escapeHtml(state.search)}" placeholder="Search role, org, skill..." style="background:var(--surface);border:1px solid var(--border);color:var(--text);padding:9px 12px;border-radius:10px;" />
          <select id="modeSelect" style="background:var(--surface);border:1px solid var(--border);color:var(--text);padding:9px 12px;border-radius:10px;">
            ${['All', 'On-site', 'Remote', 'Hybrid'].map((m) => `<option ${state.modeFilter === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="grid-cards">
        ${state.events.length ? state.events.map((ev) => `
          <article class="card">
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
              <span class="pill pill-cyan">${escapeHtml(ev.mode)}</span>
              <span class="pill">${escapeHtml(ev.pay_scale)}</span>
            </div>
            <h3 class="card-title">${escapeHtml(ev.title)}</h3>
            <div class="muted" style="font-size:0.9rem;">by <strong>${escapeHtml(ev.org_name)}</strong> · ${escapeHtml(ev.location)}</div>
            <p class="muted" style="margin:0;font-size:0.9rem;">${escapeHtml(ev.description.slice(0, 130))}${ev.description.length > 130 ? '…' : ''}</p>
            <div class="meta-row">
              <span>📅 ${escapeHtml(ev.event_date)}</span>
              <span>👥 ${ev.hired_count}/${ev.volunteers_needed} Accepted</span>
              <span>🔥 ${ev.interested_count} Interested</span>
            </div>
            ${ev.my_application ? `<div>${statusPill(ev.my_application.status)}</div>` : ''}
            <div class="card-actions">
              <button class="btn btn-lime btn-sm" data-inspect="${ev.id}">Inspect Event</button>
            </div>
          </article>
        `).join('') : `<p class="muted">No events published yet.</p>`}
      </div>
    `;
    $('searchInput').oninput = (e) => { state.search = e.target.value; navigate('events'); };
    $('modeSelect').onchange = (e) => { state.modeFilter = e.target.value; navigate('events'); };
    root.querySelectorAll('[data-inspect]').forEach((b) => b.onclick = () => navigate('inspect', Number(b.dataset.inspect)));
    return;
  }

  if (state.view === 'inspect' && state.inspectData) {
    const { event: ev, application, tasks } = state.inspectData;
    const isVol = state.user.role === 'volunteer';
    const isOwnerManager = state.user.role === 'manager' && ev.manager_id === state.user.id;
    root.innerHTML = `
      <div class="form-plain">
        <div class="page-head">
          <button class="btn btn-ghost btn-sm" id="backEventsBtn">← Back to Events</button>
          <div style="display:flex;gap:8px;">
            <span class="pill pill-cyan">${escapeHtml(ev.mode)}</span>
            <span class="pill pill-lime">${escapeHtml(ev.pay_scale)}</span>
          </div>
        </div>
        <h1 style="margin:0 0 8px;">${escapeHtml(ev.title)}</h1>
        <div class="meta-row" style="margin-bottom:14px;">
          <span>🏢 <strong>${escapeHtml(ev.org_name)}</strong></span>
          <span>📍 ${escapeHtml(ev.location)}</span>
          <span>📅 ${escapeHtml(ev.event_date)}</span>
          <span>👥 ${ev.hired_count}/${ev.volunteers_needed} Accepted</span>
        </div>
        <p class="prose-block" style="color:var(--text);">${escapeHtml(ev.description)}</p>
        ${ev.timeline ? `<p class="prose-block"><strong>Timeline:</strong> ${escapeHtml(ev.timeline)}</p>` : ''}
        ${ev.required_skills ? `<p class="prose-block"><strong>Required Skills:</strong> ${escapeHtml(ev.required_skills)}</p>` : ''}

        <hr class="hero-rule" />
        <h3>Organizer Contact</h3>
        ${ev.manager_phone
          ? `<div class="pill pill-cyan">📞 ${escapeHtml(ev.manager_name)} · ${escapeHtml(ev.manager_phone)} (${escapeHtml(ev.manager_email)})</div>`
          : `<p class="prose-block" style="margin:4px 0 0;">Phone number stays locked until mutual interest or hiring.</p>`}

        ${isVol ? `
          <hr class="hero-rule" />
          <h3>Interest & Application</h3>
          ${application ? `<div style="margin-bottom:10px;">Status: ${statusPill(application.status)}</div>` : ''}
          <div class="field">
            <label>Your Note (optional)</label>
            <textarea id="interestNote" rows="2" placeholder="Share your experience or arrival time...">${escapeHtml(application?.note || '')}</textarea>
          </div>
          <div class="inline-actions">
            <button class="btn btn-lime" id="interestedBtn">${application ? 'Update Interest' : "I'm Interested"}</button>
            <button class="btn btn-ghost" id="goMyAppsBtn">My Applications</button>
            ${application?.status === 'hired' ? `<button class="btn btn-cyan" id="goAcceptedBtn">Accepted / Certificate</button>` : ''}
          </div>
        ` : ''}

        ${isOwnerManager ? `
          <div class="inline-actions" style="margin-top:18px;">
            <button class="btn btn-coral" id="openManageBtn">Manage</button>
          </div>
        ` : ''}

        ${tasks && tasks.length ? `
          <hr class="hero-rule" />
          <h3>Event Task Sheet</h3>
          <div class="task-list">
            ${tasks.map((t) => `
              <div class="task-row">
                <div>
                  <strong>${escapeHtml(t.title)}</strong>
                  ${t.description ? `<div class="muted" style="font-size:0.86rem;">${escapeHtml(t.description)}</div>` : ''}
                  ${t.deadline ? `<div class="pill" style="margin-top:6px;">⏰ ${escapeHtml(t.deadline)}</div>` : ''}
                </div>
                ${isVol && application?.status === 'hired' ? `
                  <label class="task-check">
                    <input type="checkbox" data-task="${t.id}" ${t.completed ? 'checked' : ''} />
                    <span>${t.completed ? 'Completed' : 'Not Completed'}</span>
                  </label>
                ` : `<span class="pill">${t.completed_count ?? 0} completed</span>`}
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
    $('backEventsBtn').onclick = () => navigate('events');
    if ($('goMyAppsBtn')) $('goMyAppsBtn').onclick = () => navigate('my-apps');
    if ($('goAcceptedBtn')) $('goAcceptedBtn').onclick = () => navigate('accepted');
    if ($('openManageBtn')) $('openManageBtn').onclick = () => navigate('manage-event', ev.id);
    if ($('interestedBtn')) {
      $('interestedBtn').onclick = async () => {
        try {
          await api(`/api/events/${ev.id}/interest`, {
            method: 'POST',
            body: JSON.stringify({ note: $('interestNote').value })
          });
          showToast("I'm Interested recorded!");
          navigate('inspect', ev.id);
        } catch (err) { showToast(err.message, true); }
      };
    }
    root.querySelectorAll('[data-task]').forEach((cb) => {
      cb.onchange = async () => {
        try {
          await api(`/api/tasks/${cb.dataset.task}/toggle`, {
            method: 'POST',
            body: JSON.stringify({ completed: cb.checked })
          });
          showToast(cb.checked ? 'Marked Completed' : 'Marked Not Completed');
          navigate('inspect', ev.id);
        } catch (err) { showToast(err.message, true); }
      };
    });
    return;
  }

  if (state.view === 'my-apps') {
    root.innerHTML = `
      <div class="page-head">
        <h2>My Applications</h2>
        <button class="btn btn-lime btn-sm" id="browseMoreBtn">Browse Events</button>
      </div>
      <div class="grid-cards">
        ${state.applications.length ? state.applications.map((a) => `
          <article class="card">
            <div style="display:flex;justify-content:space-between;gap:8px;">
              ${statusPill(a.status)}
              <span class="muted" style="font-size:0.84rem;">${escapeHtml(a.event_date)}</span>
            </div>
            <h3 class="card-title">${escapeHtml(a.title)}</h3>
            <div class="muted">${escapeHtml(a.org_name)} · ${escapeHtml(a.location)}</div>
            ${a.manager_phone ? `<div class="pill pill-cyan">📞 ${escapeHtml(a.manager_name)} (${escapeHtml(a.manager_phone)})</div>` : ''}
            <div class="card-actions">
              <button class="btn btn-ghost btn-sm" data-inspect="${a.event_id}">Inspect Event</button>
            </div>
          </article>
        `).join('') : `<p class="muted">No applications yet.</p>`}
      </div>
    `;
    $('browseMoreBtn').onclick = () => navigate('events');
    root.querySelectorAll('[data-inspect]').forEach((b) => b.onclick = () => navigate('inspect', Number(b.dataset.inspect)));
    return;
  }

  if (state.view === 'accepted') {
    const hiredApps = state.applications.filter((a) => a.status === 'hired');
    root.innerHTML = `
      <div class="page-head">
        <div>
          <h2>Accepted / Hired Events</h2>
          <p class="prose-block" style="margin:6px 0 0;">Open your Task Sheet and download your Digital Certificate once volunteering is complete.</p>
        </div>
      </div>
      ${renderCertificateBlock()}
      <div class="grid-cards" style="margin-top:16px;">
        ${hiredApps.length ? hiredApps.map((a) => `
          <article class="card">
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <span class="pill pill-lime">Accepted</span>
              <span class="muted" style="font-size:0.84rem;">${escapeHtml(a.event_date)}</span>
            </div>
            <h3 class="card-title">${escapeHtml(a.title)}</h3>
            <div class="muted">${escapeHtml(a.org_name)} · ${escapeHtml(a.location)}</div>
            ${a.manager_phone ? `<div class="pill pill-cyan">📞 ${escapeHtml(a.manager_name)} · ${escapeHtml(a.manager_phone)}</div>` : ''}
            <div class="card-actions">
              <button class="btn btn-ghost btn-sm" data-inspect="${a.event_id}">Open Task Sheet</button>
              <button class="btn btn-lime btn-sm" data-cert="${a.event_id}">Digital Certificate</button>
            </div>
          </article>
        `).join('') : `<p class="muted">No accepted/hired events yet.</p>`}
      </div>
    `;
    bindCertificateBlock();
    root.querySelectorAll('[data-inspect]').forEach((b) => b.onclick = () => navigate('inspect', Number(b.dataset.inspect)));
    root.querySelectorAll('[data-cert]').forEach((b) => {
      b.onclick = () => {
        const app = hiredApps.find((x) => x.event_id === Number(b.dataset.cert));
        if (!app) return;
        state.certTarget = {
          volunteerName: state.user.name,
          eventTitle: app.title,
          orgName: app.org_name,
          eventDate: app.event_date,
          certId: `VG-${app.event_id}-${state.user.id}`
        };
        renderView();
      };
    });
    return;
  }

  if (state.view === 'manager-dash') {
    root.innerHTML = `
      <div class="page-head">
        <div>
          <h2>My Published Events</h2>
          <p class="prose-block" style="margin:6px 0 0;">Click <strong>Manage</strong> on any event to review Requests, Approvals, and Task Manager.</p>
        </div>
        <button class="btn btn-coral" id="dashCreateBtn">+ Publish New Event</button>
      </div>
      <div class="grid-cards">
        ${state.managerEvents.length ? state.managerEvents.map((ev) => `
          <article class="card">
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <span class="pill pill-lime">${ev.hired_count} / ${ev.volunteers_needed} Approved</span>
              <span class="pill pill-cyan">${ev.interested_count} Requests</span>
            </div>
            <h3 class="card-title">${escapeHtml(ev.title)}</h3>
            <div class="muted">${escapeHtml(ev.org_name)} · ${escapeHtml(ev.mode)} · ${escapeHtml(ev.event_date)}</div>
            <div class="muted" style="font-size:0.86rem;">Tasks in sheet: ${ev.task_count}</div>
            <div class="card-actions">
              <button class="btn btn-lime btn-sm" data-manage="${ev.id}">Manage</button>
            </div>
          </article>
        `).join('') : `<p class="muted">No events published yet.</p>`}
      </div>
    `;
    $('dashCreateBtn').onclick = () => navigate('create-event');
    root.querySelectorAll('[data-manage]').forEach((b) => {
      b.onclick = () => { state.manageTab = 'requests'; navigate('manage-event', Number(b.dataset.manage)); };
    });
    return;
  }

  if (state.view === 'create-event') {
    root.innerHTML = `
      <div class="form-plain">
        <div class="page-head">
          <h2>Publish Event Card</h2>
          <button class="btn btn-ghost btn-sm" id="cancelCreateBtn">← Back</button>
        </div>
        <form id="createEventForm" class="form-grid">
          <div class="field"><label>Event Title</label><input name="title" required placeholder="Tech Summit Stage & Hospitality" /></div>
          <div class="field"><label>Organization / Team</label><input name="org_name" required value="${escapeHtml(state.user.org_name || '')}" placeholder="Prera Events" /></div>
          <div class="field"><label>Location</label><input name="location" required placeholder="Sonipat / Hybrid" /></div>
          <div class="field"><label>Mode of Work</label><select name="mode"><option>On-site</option><option>Hybrid</option><option>Remote</option></select></div>
          <div class="field"><label>Pay-Scale / Stipend</label><input name="pay_scale" value="₹1,000/day + Cert" placeholder="Stipend / Certificate" /></div>
          <div class="field"><label>Volunteers Needed</label><input name="volunteers_needed" type="number" min="1" value="10" required /></div>
          <div class="field"><label>Event Date</label><input name="event_date" required placeholder="2027-01-18" /></div>
          <div class="field"><label>Timeline</label><input name="timeline" placeholder="9 AM – 6 PM, 2 days" /></div>
          <div class="field full"><label>Required Skills</label><input name="required_skills" placeholder="Crowd control, Registration, AV support" /></div>
          <div class="field full"><label>Full Details & Responsibilities</label><textarea name="description" rows="4" required placeholder="Describe what volunteers will do, arrival instructions, perks..."></textarea></div>
          <div class="field full"><button class="btn btn-coral" type="submit">Publish Card to Live Board</button></div>
        </form>
      </div>
    `;
    $('cancelCreateBtn').onclick = () => navigate('manager-dash');
    $('createEventForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      try {
        await api('/api/manager/events', { method: 'POST', body: JSON.stringify(fd) });
        showToast('Event published!');
        navigate('manager-dash');
      } catch (err) { showToast(err.message, true); }
    };
    return;
  }

  if (state.view === 'manage-event' && state.manageData) {
    const { event: ev, applications, tasks } = state.manageData;
    const hired = applications.filter((a) => a.status === 'hired');

    root.innerHTML = `
      <div class="page-head">
        <div>
          <button class="btn btn-ghost btn-sm" id="backMgrBtn">← My Events</button>
          <h2 style="margin-top:10px;">${escapeHtml(ev.title)}</h2>
          <div class="meta-row" style="margin-top:6px;">
            <span class="pill pill-cyan">Requests: ${applications.length}</span>
            <span class="pill pill-lime">Approvals: ${hired.length} / ${ev.volunteers_needed}</span>
            <span class="pill">Tasks: ${tasks.length}</span>
          </div>
        </div>
      </div>

      <div class="tab-bar">
        <button class="tab-btn ${state.manageTab === 'requests' ? 'active' : ''}" data-tab="requests">Requests (${applications.length})</button>
        <button class="tab-btn ${state.manageTab === 'approvals' ? 'active' : ''}" data-tab="approvals">Approvals (${hired.length})</button>
        <button class="tab-btn ${state.manageTab === 'tasks' ? 'active' : ''}" data-tab="tasks">Task Manager (${tasks.length})</button>
      </div>

      ${renderCertificateBlock()}

      ${state.manageTab === 'requests' ? `
        <div class="grid-cards">
          ${applications.length ? applications.map((a) => `
            <div class="card">
              <div style="display:flex;justify-content:space-between;gap:8px;">
                <strong>${escapeHtml(a.name)}</strong>
                ${statusPill(a.status)}
              </div>
              <div class="muted" style="font-size:0.86rem;">Skills: ${escapeHtml(a.skills || '—')} · ${escapeHtml(a.availability || '')}</div>
              ${a.note ? `<div class="muted" style="font-size:0.85rem;">Note: "${escapeHtml(a.note)}"</div>` : ''}
              ${a.phone
                ? `<div class="pill pill-cyan">📞 Unlocked Phone: ${escapeHtml(a.phone)}</div>`
                : `<div class="muted" style="font-size:0.84rem;">Click Interested to unlock phone number.</div>`}
              <div class="card-actions">
                <button class="btn btn-cyan btn-sm" data-act="interest" data-app="${a.id}">Interested (Unlock)</button>
                <button class="btn btn-lime btn-sm" data-act="hire" data-app="${a.id}">Approve / Hire</button>
                <button class="btn btn-coral btn-sm" data-act="reject" data-app="${a.id}">Reject</button>
              </div>
            </div>
          `).join('') : `<p class="muted">No volunteer requests yet.</p>`}
        </div>
      ` : ''}

      ${state.manageTab === 'approvals' ? `
        <div class="grid-cards">
          ${hired.length ? hired.map((v) => `
            <div class="card">
              <strong>${escapeHtml(v.name)}</strong>
              <div class="muted" style="font-size:0.86rem;">📞 ${escapeHtml(v.phone || 'Unlocked')} · ${escapeHtml(v.email)}</div>
              <div class="muted" style="font-size:0.85rem;">Skills: ${escapeHtml(v.skills || '—')}</div>
              <div class="card-actions">
                <button class="btn btn-lime btn-sm" data-issue-cert="${v.volunteer_id}">Generate Certificate</button>
                <button class="btn btn-coral btn-sm" data-act="reject" data-app="${v.id}">Un-hire / Reject</button>
              </div>
            </div>
          `).join('') : `<p class="muted">No approved volunteers yet.</p>`}
        </div>
      ` : ''}

      ${state.manageTab === 'tasks' ? `
        <form id="addTaskForm" class="form-grid" style="margin-bottom:16px;">
          <div class="field"><label>Task Title</label><input name="title" required placeholder="Set up registration desk" /></div>
          <div class="field"><label>Deadline / Slot</label><input name="deadline" placeholder="8:30 AM" /></div>
          <div class="field full"><label>Description</label><input name="description" placeholder="Verify IDs and hand out badges" /></div>
          <div class="field full"><button class="btn btn-lime btn-sm" type="submit">+ Add Task to Sheet</button></div>
        </form>
        <div class="task-list">
          ${tasks.length ? tasks.map((t) => `
            <div class="task-row">
              <div>
                <strong>${escapeHtml(t.title)}</strong>
                ${t.description ? `<div class="muted" style="font-size:0.85rem;">${escapeHtml(t.description)}</div>` : ''}
                <span class="pill" style="margin-top:6px;">${escapeHtml(t.deadline || 'No deadline')} · ${t.completed_count}/${hired.length || 0} Completed</span>
              </div>
              <button class="btn btn-ghost btn-sm" data-del-task="${t.id}">Delete</button>
            </div>
          `).join('') : `<p class="muted">No tasks added yet.</p>`}
        </div>
      ` : ''}
    `;

    bindCertificateBlock();
    $('backMgrBtn').onclick = () => navigate('manager-dash');
    root.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.onclick = () => { state.manageTab = btn.dataset.tab; renderView(); };
    });
    root.querySelectorAll('[data-act]').forEach((b) => {
      b.onclick = async () => {
        try {
          await api(`/api/manager/applications/${b.dataset.app}/action`, {
            method: 'POST',
            body: JSON.stringify({ action: b.dataset.act })
          });
          showToast(`Updated: ${b.dataset.act}`);
          navigate('manage-event', ev.id);
        } catch (err) { showToast(err.message, true); }
      };
    });
    root.querySelectorAll('[data-issue-cert]').forEach((b) => {
      b.onclick = () => {
        const v = hired.find((x) => x.volunteer_id === Number(b.dataset.issueCert));
        if (!v) return;
        state.certTarget = {
          volunteerName: v.name,
          eventTitle: ev.title,
          orgName: ev.org_name,
          eventDate: ev.event_date,
          certId: `VG-${ev.id}-${v.volunteer_id}`
        };
        renderView();
      };
    });
    if ($('addTaskForm')) {
      $('addTaskForm').onsubmit = async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        try {
          await api(`/api/manager/events/${ev.id}/tasks`, { method: 'POST', body: JSON.stringify(fd) });
          showToast('Task added!');
          navigate('manage-event', ev.id);
        } catch (err) { showToast(err.message, true); }
      };
    }
    root.querySelectorAll('[data-del-task]').forEach((b) => {
      b.onclick = async () => {
        try {
          await api(`/api/manager/tasks/${b.dataset.delTask}`, { method: 'DELETE' });
          showToast('Task deleted.');
          navigate('manage-event', ev.id);
        } catch (err) { showToast(err.message, true); }
      };
    });
    return;
  }

  if (state.view === 'profile') {
    const u = state.user;
    root.innerHTML = `
      <div class="form-plain">
        <div class="page-head">
          <h2>Profile Settings</h2>
          <span class="pill ${u.role === 'manager' ? 'pill-coral' : 'pill-lime'}">${escapeHtml(u.role)}</span>
        </div>
        <form id="profileForm" class="form-grid">
          <div class="field"><label>Name</label><input name="name" value="${escapeHtml(u.name)}" required /></div>
          <div class="field"><label>Phone</label><input name="phone" value="${escapeHtml(u.phone)}" required /></div>
          <div class="field"><label>Organization</label><input name="org_name" value="${escapeHtml(u.org_name || '')}" /></div>
          <div class="field"><label>Availability</label><input name="availability" value="${escapeHtml(u.availability || '')}" /></div>
          <div class="field full"><label>Skills</label><input name="skills" value="${escapeHtml(u.skills || '')}" /></div>
          <div class="field full"><label>Bio</label><textarea name="bio" rows="3">${escapeHtml(u.bio || '')}</textarea></div>
          <div class="field full"><button class="btn btn-lime" type="submit">Save Profile</button></div>
        </form>
      </div>
    `;
    $('profileForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      try {
        const res = await api('/api/me', { method: 'PUT', body: JSON.stringify(fd) });
        state.user = res.user;
        renderChrome();
        showToast('Profile updated.');
      } catch (err) { showToast(err.message, true); }
    };
  }
}

$('brandHomeBtn').onclick = () => {
  if (!state.user) { state.view = 'landing'; renderChrome(); renderView(); }
  else navigate(state.user.role === 'manager' ? 'manager-dash' : 'events');
};

initTheme();
renderChrome();
renderView();
