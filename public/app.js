const state = {
  user: null,
  view: 'landing', // landing | auth | events | inspect | my-apps | profile | manager-dash | create-event | manage-event
  authRole: 'volunteer',
  authMode: 'login',
  events: [],
  selectedEventId: null,
  inspectData: null,
  applications: [],
  managerEvents: [],
  manageData: null,
  search: '',
  modeFilter: 'All'
};

const $ = (id) => document.getElementById(id);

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

  if (!state.user) {
    nav.innerHTML = `<button class="nav-btn ${state.view === 'landing' ? 'active' : ''}" data-nav="landing">Home</button>`;
    authBox.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="topVolBtn">Volunteer Login</button>
      <button class="btn btn-lime btn-sm" id="topMgrBtn">Manager Login</button>
    `;
    $('topVolBtn').onclick = () => openAuth('volunteer', 'login');
    $('topMgrBtn').onclick = () => openAuth('manager', 'login');
  } else if (state.user.role === 'volunteer') {
    nav.innerHTML = `
      <button class="nav-btn ${state.view === 'events' ? 'active' : ''}" data-nav="events">Events Board</button>
      <button class="nav-btn ${state.view === 'my-apps' ? 'active' : ''}" data-nav="my-apps">My Applications</button>
      <button class="nav-btn ${state.view === 'profile' ? 'active' : ''}" data-nav="profile">Profile</button>
    `;
    authBox.innerHTML = `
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
      <span class="pill pill-coral">${escapeHtml(state.user.name)} · Manager</span>
      <button class="btn btn-ghost btn-sm" id="logoutBtn">Logout</button>
    `;
    $('logoutBtn').onclick = logout;
  }

  nav.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.onclick = () => navigate(btn.dataset.nav);
  });
}

async function logout() {
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  state.user = null;
  state.view = 'landing';
  renderChrome();
  renderView();
  showToast('Logged out cleanly.');
}

function openAuth(role, mode = 'login') {
  state.authRole = role;
  state.authMode = mode;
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
    } else if (view === 'my-apps') {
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
  if (status === 'hired') return '<span class="pill pill-lime">Hired</span>';
  if (status === 'shortlisted') return '<span class="pill pill-cyan">Mutual Interest · Unlocked</span>';
  if (status === 'rejected') return '<span class="pill pill-coral">Rejected</span>';
  return '<span class="pill pill-amber">Pending</span>';
}

function renderView() {
  const root = $('appRoot');

  if (!state.user && state.view !== 'auth') {
    root.innerHTML = `
      <section class="hero">
        <span class="pill pill-lime">⚡ Dual-Role Volunteer & Hiring Infrastructure</span>
        <h1>Match talent to missions. <span>Unlock numbers</span> on mutual interest.</h1>
        <p>
          VolunteerGrid connects campus drives, NGOs, and event managers with high-intent volunteers.
          Inspect full event briefs, mark interest, unlock phone numbers only after mutual confirmation,
          hire top applicants, and track live task sheets with simple Completed / Not Completed checkboxes.
        </p>
        <div class="role-grid">
          <div class="role-card">
            <span class="pill pill-lime">Volunteer Portal</span>
            <h3>Log in as a Volunteer</h3>
            <p>Browse published events, inspect full briefs, mark Interested, track application status, and check off hired task sheets.</p>
            <div class="card-actions">
              <button class="btn btn-lime" id="heroVolLogin">Login as Volunteer</button>
              <button class="btn btn-ghost" id="heroVolSignup">Create Account</button>
            </div>
          </div>
          <div class="role-card manager">
            <span class="pill pill-coral">Manager / Hirer Portal</span>
            <h3>Log in as a Hirer or Manager</h3>
            <p>Publish events with pay-scale & mode, review interested volunteers, exchange numbers, hire/reject, and assign live tasks.</p>
            <div class="card-actions">
              <button class="btn btn-coral" id="heroMgrLogin">Login as Manager</button>
              <button class="btn btn-ghost" id="heroMgrSignup">Create Account</button>
            </div>
          </div>
        </div>
      </section>
    `;
    $('heroVolLogin').onclick = () => openAuth('volunteer', 'login');
    $('heroVolSignup').onclick = () => openAuth('volunteer', 'signup');
    $('heroMgrLogin').onclick = () => openAuth('manager', 'login');
    $('heroMgrSignup').onclick = () => openAuth('manager', 'signup');
    return;
  }

  if (state.view === 'auth') {
    const isSignup = state.authMode === 'signup';
    const isManager = state.authRole === 'manager';
    root.innerHTML = `
      <div class="panel">
        <div class="section-head">
          <div>
            <span class="pill ${isManager ? 'pill-coral' : 'pill-lime'}">${isManager ? 'Manager / Hirer' : 'Volunteer'} Portal</span>
            <h2 style="margin-top:8px;">${isSignup ? 'Create Account' : 'Welcome Back'}</h2>
          </div>
          <button class="btn btn-ghost btn-sm" id="backLandingBtn">← Home</button>
        </div>
        <div class="card-actions" style="margin-bottom:18px;">
          <button class="btn btn-sm ${!isManager ? 'btn-lime' : 'btn-ghost'}" id="switchVol">Volunteer</button>
          <button class="btn btn-sm ${isManager ? 'btn-coral' : 'btn-ghost'}" id="switchMgr">Manager / Hirer</button>
          <button class="btn btn-sm btn-ghost" id="toggleAuthMode">${isSignup ? 'Already have an account? Login' : 'Need an account? Sign up'}</button>
        </div>
        <form id="authForm" class="form-grid">
          ${isSignup ? `
            <div class="field"><label>Full Name</label><input name="name" required placeholder="Aryan Sangwan" /></div>
            <div class="field"><label>Phone Number (for mutual unlock)</label><input name="phone" required placeholder="+91 98765 43210" /></div>
            ${isManager ? `<div class="field full"><label>Organization / Team Name</label><input name="org_name" placeholder="Prera / Campus Collective" /></div>` : ''}
            ${!isManager ? `
              <div class="field"><label>Core Skills</label><input name="skills" placeholder="Photography, Stage Ops, Design" /></div>
              <div class="field"><label>Availability</label><input name="availability" placeholder="Weekends & Evenings" /></div>
            ` : ''}
          ` : ''}
          <div class="field"><label>Email</label><input name="email" type="email" required placeholder="you@example.com" /></div>
          <div class="field"><label>Password</label><input name="password" type="password" required minlength="6" placeholder="Min 6 characters" /></div>
          <div class="field full">
            <button class="btn ${isManager ? 'btn-coral' : 'btn-lime'}" type="submit">${isSignup ? 'Create Account & Enter' : 'Login to Portal'}</button>
          </div>
        </form>
      </div>
    `;
    $('backLandingBtn').onclick = () => { state.view = 'landing'; renderChrome(); renderView(); };
    $('switchVol').onclick = () => openAuth('volunteer', state.authMode);
    $('switchMgr').onclick = () => openAuth('manager', state.authMode);
    $('toggleAuthMode').onclick = () => openAuth(state.authRole, isSignup ? 'login' : 'signup');
    $('authForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      fd.role = state.authRole;
      try {
        const res = await api(isSignup ? '/api/auth/signup' : '/api/auth/login', {
          method: 'POST',
          body: JSON.stringify(fd)
        });
        state.user = res.user;
        showToast(`Signed in as ${state.user.name}`);
        await navigate(state.user.role === 'manager' ? 'manager-dash' : 'events');
      } catch (err) {
        showToast(err.message, true);
      }
    };
    return;
  }

  if (state.view === 'events') {
    root.innerHTML = `
      <div class="section-head">
        <div>
          <h2>Live Events & Opportunities</h2>
          <p class="muted" style="margin:4px 0 0;">Click <strong>Inspect</strong> on any card to read the full brief and express interest.</p>
        </div>
        <div class="card-actions" style="margin:0;">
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
              <span>👥 ${ev.hired_count}/${ev.volunteers_needed} Hired</span>
              <span>🔥 ${ev.interested_count} Interested</span>
            </div>
            ${ev.my_application ? `<div>${statusPill(ev.my_application.status)}</div>` : ''}
            <div class="card-actions">
              <button class="btn btn-lime btn-sm" data-inspect="${ev.id}">Inspect Event</button>
            </div>
          </article>
        `).join('') : `<div class="card"><p class="muted" style="margin:0;">No events published yet. Switch to a Manager account to publish the first card.</p></div>`}
      </div>
    `;
    $('searchInput').oninput = (e) => { state.search = e.target.value; navigate('events'); };
    $('modeSelect').onchange = (e) => { state.modeFilter = e.target.value; navigate('events'); };
    root.querySelectorAll('[data-inspect]').forEach((b) => {
      b.onclick = () => navigate('inspect', Number(b.dataset.inspect));
    });
    return;
  }

  if (state.view === 'inspect' && state.inspectData) {
    const { event: ev, application, tasks } = state.inspectData;
    const isVol = state.user.role === 'volunteer';
    const isOwnerManager = state.user.role === 'manager' && ev.manager_id === state.user.id;
    root.innerHTML = `
      <div class="panel" style="max-width:860px;">
        <div class="section-head">
          <button class="btn btn-ghost btn-sm" id="backEventsBtn">← Back to Events</button>
          <div style="display:flex;gap:8px;">
            <span class="pill pill-cyan">${escapeHtml(ev.mode)}</span>
            <span class="pill pill-lime">${escapeHtml(ev.pay_scale)}</span>
          </div>
        </div>
        <h2 style="margin:0 0 6px;font-size:1.85rem;">${escapeHtml(ev.title)}</h2>
        <div class="meta-row" style="margin-bottom:16px;">
          <span>🏢 <strong>${escapeHtml(ev.org_name)}</strong></span>
          <span>📍 ${escapeHtml(ev.location)}</span>
          <span>📅 ${escapeHtml(ev.event_date)}</span>
          <span>👥 ${ev.hired_count}/${ev.volunteers_needed} Hired</span>
        </div>
        <p style="line-height:1.7;color:var(--text);">${escapeHtml(ev.description)}</p>
        ${ev.timeline ? `<p class="muted"><strong>Timeline:</strong> ${escapeHtml(ev.timeline)}</p>` : ''}
        ${ev.required_skills ? `<p class="muted"><strong>Required Skills:</strong> ${escapeHtml(ev.required_skills)}</p>` : ''}

        <div class="card" style="background:var(--surface-2);margin-top:16px;">
          <strong>Organizer Contact</strong>
          ${ev.manager_phone
            ? `<div class="pill pill-cyan">📞 ${escapeHtml(ev.manager_name)} · ${escapeHtml(ev.manager_phone)} (${escapeHtml(ev.manager_email)})</div>`
            : `<span class="muted" style="font-size:0.9rem;">Phone number stays locked until mutual interest or hiring.</span>`}
        </div>

        ${isVol ? `
          <div class="card" style="margin-top:16px;">
            <strong>Express Interest</strong>
            ${application ? `<div>Current Status: ${statusPill(application.status)}</div>` : ''}
            <textarea id="interestNote" rows="2" placeholder="Optional note about your experience or arrival time..." style="background:var(--bg);border:1px solid var(--border);color:var(--text);border-radius:10px;padding:10px;">${escapeHtml(application?.note || '')}</textarea>
            <div class="card-actions">
              <button class="btn btn-lime" id="interestedBtn">${application ? 'Update Interest' : "I'm Interested"}</button>
              <button class="btn btn-ghost" id="goMyAppsBtn">View My Applications</button>
            </div>
          </div>
        ` : ''}

        ${isOwnerManager ? `
          <div class="card-actions" style="margin-top:16px;">
            <button class="btn btn-coral" id="openManageBtn">Open Manager Roster & Task Sheet</button>
          </div>
        ` : ''}

        ${tasks && tasks.length ? `
          <div style="margin-top:24px;">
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
          </div>
        ` : ''}
      </div>
    `;
    $('backEventsBtn').onclick = () => navigate('events');
    if ($('goMyAppsBtn')) $('goMyAppsBtn').onclick = () => navigate('my-apps');
    if ($('openManageBtn')) $('openManageBtn').onclick = () => navigate('manage-event', ev.id);
    if ($('interestedBtn')) {
      $('interestedBtn').onclick = async () => {
        try {
          await api(`/api/events/${ev.id}/interest`, {
            method: 'POST',
            body: JSON.stringify({ note: $('interestNote').value })
          });
          showToast('Interest recorded! Manager can now review your card.');
          navigate('inspect', ev.id);
        } catch (err) {
          showToast(err.message, true);
        }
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
        } catch (err) {
          showToast(err.message, true);
        }
      };
    });
    return;
  }

  if (state.view === 'my-apps') {
    root.innerHTML = `
      <div class="section-head">
        <h2>My Applications & Hired Events</h2>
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
            ${a.manager_phone
              ? `<div class="pill pill-cyan">📞 Manager Unlocked: ${escapeHtml(a.manager_name)} (${escapeHtml(a.manager_phone)})</div>`
              : `<div class="muted" style="font-size:0.85rem;">Waiting for manager mutual interest to unlock contact.</div>`}
            <div class="card-actions">
              <button class="btn btn-ghost btn-sm" data-inspect="${a.event_id}">
                ${a.status === 'hired' ? 'Open Task Sheet' : 'Inspect Event'}
              </button>
            </div>
          </article>
        `).join('') : `<div class="card"><p class="muted" style="margin:0;">You haven't marked interest in any events yet.</p></div>`}
      </div>
    `;
    $('browseMoreBtn').onclick = () => navigate('events');
    root.querySelectorAll('[data-inspect]').forEach((b) => {
      b.onclick = () => navigate('inspect', Number(b.dataset.inspect));
    });
    return;
  }

  if (state.view === 'manager-dash') {
    root.innerHTML = `
      <div class="section-head">
        <div>
          <h2>My Published Events</h2>
          <p class="muted" style="margin:4px 0 0;">Open any card to review interested volunteers, unlock numbers, hire/reject, and edit tasks.</p>
        </div>
        <button class="btn btn-coral" id="dashCreateBtn">+ Publish New Event</button>
      </div>
      <div class="grid-cards">
        ${state.managerEvents.length ? state.managerEvents.map((ev) => `
          <article class="card">
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <span class="pill pill-lime">${ev.hired_count} / ${ev.volunteers_needed} Hired</span>
              <span class="pill pill-cyan">${ev.interested_count} Interested</span>
            </div>
            <h3 class="card-title">${escapeHtml(ev.title)}</h3>
            <div class="muted">${escapeHtml(ev.org_name)} · ${escapeHtml(ev.mode)} · ${escapeHtml(ev.event_date)}</div>
            <div class="muted" style="font-size:0.86rem;">Tasks in sheet: ${ev.task_count}</div>
            <div class="card-actions">
              <button class="btn btn-lime btn-sm" data-manage="${ev.id}">Manage Roster & Tasks</button>
              <button class="btn btn-ghost btn-sm" data-inspect="${ev.id}">Inspect Card</button>
            </div>
          </article>
        `).join('') : `<div class="card"><p class="muted" style="margin:0;">No events published yet. Click <strong>+ Publish New Event</strong> to create your first card.</p></div>`}
      </div>
    `;
    $('dashCreateBtn').onclick = () => navigate('create-event');
    root.querySelectorAll('[data-manage]').forEach((b) => b.onclick = () => navigate('manage-event', Number(b.dataset.manage)));
    root.querySelectorAll('[data-inspect]').forEach((b) => b.onclick = () => navigate('inspect', Number(b.dataset.inspect)));
    return;
  }

  if (state.view === 'create-event') {
    root.innerHTML = `
      <div class="panel" style="max-width:780px;">
        <div class="section-head">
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
        showToast('Event published to the live board!');
        navigate('manager-dash');
      } catch (err) {
        showToast(err.message, true);
      }
    };
    return;
  }

  if (state.view === 'manage-event' && state.manageData) {
    const { event: ev, applications, tasks } = state.manageData;
    const hired = applications.filter((a) => a.status === 'hired');
    root.innerHTML = `
      <div class="section-head">
        <div>
          <button class="btn btn-ghost btn-sm" id="backMgrBtn">← My Events</button>
          <h2 style="margin-top:10px;">${escapeHtml(ev.title)}</h2>
          <div class="meta-row">
            <span class="pill pill-lime">Hired Roster: ${hired.length} / ${ev.volunteers_needed}</span>
            <span class="pill pill-cyan">Interested: ${applications.length}</span>
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:20px;">
        <h3 style="margin:0 0 8px;">Hired Volunteers Roster</h3>
        ${hired.length ? `
          <div class="grid-cards">
            ${hired.map((v) => `
              <div class="card" style="background:var(--surface-2);">
                <strong>${escapeHtml(v.name)}</strong>
                <div class="muted" style="font-size:0.86rem;">📞 ${escapeHtml(v.phone || 'Unlocked')} · ${escapeHtml(v.email)}</div>
                <div class="muted" style="font-size:0.85rem;">Skills: ${escapeHtml(v.skills || '—')}</div>
              </div>
            `).join('')}
          </div>
        ` : `<p class="muted" style="margin:0;">No volunteers hired yet.</p>`}
      </div>

      <div class="card" style="margin-bottom:20px;">
        <h3 style="margin:0 0 8px;">Interested Volunteers & Mutual Phone Unlock</h3>
        ${applications.length ? `
          <div class="grid-cards">
            ${applications.map((a) => `
              <div class="card" style="background:var(--surface-2);">
                <div style="display:flex;justify-content:space-between;gap:8px;">
                  <strong>${escapeHtml(a.name)}</strong>
                  ${statusPill(a.status)}
                </div>
                <div class="muted" style="font-size:0.86rem;">Skills: ${escapeHtml(a.skills || '—')} · ${escapeHtml(a.availability || '')}</div>
                ${a.note ? `<div class="muted" style="font-size:0.85rem;">Note: "${escapeHtml(a.note)}"</div>` : ''}
                ${a.phone
                  ? `<div class="pill pill-cyan">📞 Unlocked Phone: ${escapeHtml(a.phone)}</div>`
                  : `<div class="muted" style="font-size:0.84rem;">Click <strong>Interested</strong> to exchange & unlock phone number.</div>`}
                <div class="card-actions">
                  <button class="btn btn-cyan btn-sm" data-act="interest" data-app="${a.id}">Interested (Unlock)</button>
                  <button class="btn btn-lime btn-sm" data-act="hire" data-app="${a.id}">Hire</button>
                  <button class="btn btn-coral btn-sm" data-act="reject" data-app="${a.id}">Reject</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<p class="muted" style="margin:0;">No volunteers have marked interest yet.</p>`}
      </div>

      <div class="card">
        <h3 style="margin:0 0 8px;">Event Task Sheet (Manager-Controlled)</h3>
        <form id="addTaskForm" class="form-grid" style="margin-bottom:12px;">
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
                <span class="pill" style="margin-top:6px;">${escapeHtml(t.deadline || 'No deadline')} · ${t.completed_count} hired completed</span>
              </div>
              <button class="btn btn-ghost btn-sm" data-del-task="${t.id}">Delete</button>
            </div>
          `).join('') : `<p class="muted">No tasks added yet.</p>`}
        </div>
      </div>
    `;
    $('backMgrBtn').onclick = () => navigate('manager-dash');
    root.querySelectorAll('[data-act]').forEach((b) => {
      b.onclick = async () => {
        try {
          await api(`/api/manager/applications/${b.dataset.app}/action`, {
            method: 'POST',
            body: JSON.stringify({ action: b.dataset.act })
          });
          showToast(`Updated: ${b.dataset.act}`);
          navigate('manage-event', ev.id);
        } catch (err) {
          showToast(err.message, true);
        }
      };
    });
    $('addTaskForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      try {
        await api(`/api/manager/events/${ev.id}/tasks`, { method: 'POST', body: JSON.stringify(fd) });
        showToast('Task added to sheet.');
        navigate('manage-event', ev.id);
      } catch (err) {
        showToast(err.message, true);
      }
    };
    root.querySelectorAll('[data-del-task]').forEach((b) => {
      b.onclick = async () => {
        try {
          await api(`/api/manager/tasks/${b.dataset.delTask}`, { method: 'DELETE' });
          showToast('Task removed.');
          navigate('manage-event', ev.id);
        } catch (err) {
          showToast(err.message, true);
        }
      };
    });
    return;
  }

  if (state.view === 'profile') {
    const u = state.user;
    root.innerHTML = `
      <div class="panel">
        <div class="section-head">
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
      } catch (err) {
        showToast(err.message, true);
      }
    };
  }
}

$('brandHomeBtn').onclick = () => {
  if (!state.user) { state.view = 'landing'; renderChrome(); renderView(); }
  else navigate(state.user.role === 'manager' ? 'manager-dash' : 'events');
};

// Always start on Landing/Login view (no auto-redirect)
renderChrome();
renderView();
