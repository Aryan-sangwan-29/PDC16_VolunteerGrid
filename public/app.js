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
      <button class="btn btn-ghost btn-sm" id="topVolBtn">Volunteer Portal</button>
      <button class="btn btn-lime btn-sm" id="topMgrBtn">Manager Portal</button>
    `;
    $('topVolBtn').onclick = () => openAuth('volunteer');
    $('topMgrBtn').onclick = () => openAuth('manager');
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
      <section class="hero-plain">
        <span class="pill pill-lime">VolunteerGrid · Event & Hiring Network</span>
        <h1>Match talent to missions. <span>Unlock numbers</span> on mutual interest.</h1>
        <p class="hero-copy">
          VolunteerGrid connects campus drives, NGOs, and event teams with volunteers who actually show up.
          Inspect full event briefs, mark interest, unlock phone numbers only after mutual confirmation, and track live task sheets.
        </p>
        <p class="hero-copy">
          Managers publish roles with mode, pay-scale, and headcount. Volunteers apply, get called after mutual interest, and toggle Completed / Not Completed tasks.
        </p>
        <hr class="hero-rule" />
        <div class="role-grid">
          <div class="role-box volunteer-box">
            <span class="pill pill-lime">Volunteer</span>
            <h2>Volunteer Access</h2>
            <p>Browse live events, inspect full briefs, mark Interested, check status, and update your hired task sheet.</p>
            <div class="inline-actions">
              <button class="btn btn-lime" id="heroVolOpen">Open Volunteer Login & Signup</button>
            </div>
          </div>
          <div class="role-box manager-box">
            <span class="pill pill-coral">Manager / Hirer</span>
            <h2>Hirer / Manager Access</h2>
            <p>Publish event cards, review interested volunteers, exchange numbers, hire or reject, and assign tasks.</p>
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
            <p class="prose-block" style="margin:6px 0 0;">Both boxes are separated below so existing ${roleLabel.toLowerCase()} logins and new account registrations stay isolated.</p>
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
            <p class="muted" style="margin:0 0 16px;font-size:0.9rem;">Sign in with your registered ${roleLabel.toLowerCase()} email and password.</p>
            <form id="loginForm" class="form-grid">
              <div class="field full"><label>Email</label><input name="email" type="email" required placeholder="you@example.com" /></div>
              <div class="field full"><label>Password</label><input name="password" type="password" required minlength="6" placeholder="Your password" /></div>
              <div class="field full">
                <button class="btn ${btnClass}" type="submit">Login as ${roleLabel}</button>
              </div>
            </form>
          </div>

          <div class="auth-box signup-box ${themeClass}">
            <span class="pill ${isManager ? 'pill-coral' : 'pill-lime'}">New Account</span>
            <h3>Create ${roleLabel} Account</h3>
            <p class="muted" style="margin:0 0 16px;font-size:0.9rem;">Register a dedicated ${roleLabel.toLowerCase()} profile with phone unlock support.</p>
            <form id="signupForm" class="form-grid">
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
              <div class="field full">
                <button class="btn ${btnClass}" type="submit">Create ${roleLabel} Account</button>
              </div>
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
      } catch (err) {
        showToast(err.message, true);
      }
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
      } catch (err) {
        showToast(err.message, true);
      }
    };
    return;
  }

  if (state.view === 'events') {
    root.innerHTML = `
      <div class="page-head">
        <div>
          <h2>Live Events</h2>
          <p class="prose-block" style="margin:6px 0 0;">Inspect any event card to read the full brief and express interest.</p>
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
              <span>👥 ${ev.hired_count}/${ev.volunteers_needed} Hired</span>
              <span>🔥 ${ev.interested_count} Interested</span>
            </div>
            ${ev.my_application ? `<div>${statusPill(ev.my_application.status)}</div>` : ''}
            <div class="card-actions">
              <button class="btn btn-lime btn-sm" data-inspect="${ev.id}">Inspect Event</button>
            </div>
          </article>
        `).join('') : `<p class="muted">No events published yet. Switch to a Manager account to publish the first card.</p>`}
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
          <span>👥 ${ev.hired_count}/${ev.volunteers_needed} Hired</span>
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
          <h3>Express Interest</h3>
          ${application ? `<div style="margin-bottom:10px;">Status: ${statusPill(application.status)}</div>` : ''}
          <div class="field">
            <label>Note (optional)</label>
            <textarea id="interestNote" rows="2" placeholder="Share your experience or arrival time...">${escapeHtml(application?.note || '')}</textarea>
          </div>
          <div class="inline-actions">
            <button class="btn btn-lime" id="interestedBtn">${application ? 'Update Interest' : "I'm Interested"}</button>
            <button class="btn btn-ghost" id="goMyAppsBtn">View My Applications</button>
          </div>
        ` : ''}

        ${isOwnerManager ? `
          <div class="inline-actions" style="margin-top:18px;">
            <button class="btn btn-coral" id="openManageBtn">Open Roster & Task Sheet</button>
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
            ${a.manager_phone
              ? `<div class="pill pill-cyan">📞 Manager Unlocked: ${escapeHtml(a.manager_name)} (${escapeHtml(a.manager_phone)})</div>`
              : `<div class="muted" style="font-size:0.85rem;">Waiting for manager mutual interest to unlock contact.</div>`}
            <div class="card-actions">
              <button class="btn btn-ghost btn-sm" data-inspect="${a.event_id}">
                ${a.status === 'hired' ? 'Open Task Sheet' : 'Inspect Event'}
              </button>
            </div>
          </article>
        `).join('') : `<p class="muted">You haven't marked interest in any events yet.</p>`}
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
      <div class="page-head">
        <div>
          <h2>My Published Events</h2>
          <p class="prose-block" style="margin:6px 0 0;">Open a card to review interested volunteers, unlock phone numbers, hire or reject, and edit tasks.</p>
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
        `).join('') : `<p class="muted">No events published yet. Click Publish New Event to create your first card.</p>`}
      </div>
    `;
    $('dashCreateBtn').onclick = () => navigate('create-event');
    root.querySelectorAll('[data-manage]').forEach((b) => b.onclick = () => navigate('manage-event', Number(b.dataset.manage)));
    root.querySelectorAll('[data-inspect]').forEach((b) => b.onclick = () => navigate('inspect', Number(b.dataset.inspect)));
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
      <div class="page-head">
        <div>
          <button class="btn btn-ghost btn-sm" id="backMgrBtn">← My Events</button>
          <h2 style="margin-top:10px;">${escapeHtml(ev.title)}</h2>
          <div class="meta-row" style="margin-top:6px;">
            <span class="pill pill-lime">Hired Roster: ${hired.length} / ${ev.volunteers_needed}</span>
            <span class="pill pill-cyan">Interested: ${applications.length}</span>
          </div>
        </div>
      </div>

      <h3>Hired Volunteers Roster</h3>
      <div class="grid-cards" style="margin-bottom:24px;">
        ${hired.length ? hired.map((v) => `
          <div class="card">
            <strong>${escapeHtml(v.name)}</strong>
            <div class="muted" style="font-size:0.86rem;">📞 ${escapeHtml(v.phone || 'Unlocked')} · ${escapeHtml(v.email)}</div>
            <div class="muted" style="font-size:0.85rem;">Skills: ${escapeHtml(v.skills || '—')}</div>
          </div>
        `).join('') : `<p class="muted">No volunteers hired yet.</p>`}
      </div>

      <hr class="hero-rule" />
      <h3>Interested Volunteers & Mutual Phone Unlock</h3>
      <div class="grid-cards" style="margin-bottom:24px;">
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
              : `<div class="muted" style="font-size:0.84rem;">Click Interested to exchange & unlock phone number.</div>`}
            <div class="card-actions">
              <button class="btn btn-cyan btn-sm" data-act="interest" data-app="${a.id}">Interested (Unlock)</button>
              <button class="btn btn-lime btn-sm" data-act="hire" data-app="${a.id}">Hire</button>
              <button class="btn btn-coral btn-sm" data-act="reject" data-app="${a.id}">Reject</button>
            </div>
          </div>
        `).join('') : `<p class="muted">No volunteers have marked interest yet.</p>`}
      </div>

      <hr class="hero-rule" />
      <h3>Event Task Sheet (Manager-Controlled)</h3>
      <form id="addTaskForm" class="form-grid" style="margin-bottom:14px;">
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
