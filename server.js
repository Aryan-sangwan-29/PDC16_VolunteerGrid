require('dotenv').config();
const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const { query, initDb } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-volunteergrid-secret-change-in-prod';
const COOKIE_NAME = 'vg_token';

app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

function requireAuth(req, res, next) {
  const token = req.cookies[COOKIE_NAME];
  if (!token) return res.status(401).json({ error: 'Please log in first.' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({ error: `This action requires a ${role} account.` });
    }
    next();
  };
}

// Health check
app.get('/api/health', async (req, res) => {
  try {
    await initDb();
    res.json({ ok: true, db: process.env.DATABASE_URL ? 'configured' : 'missing' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Auth routes
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, phone, password, role, org_name, skills, bio, availability } = req.body;
    if (!name || !email || !phone || !password || !role) {
      return res.status(400).json({ error: 'Name, email, phone, password, and role are required.' });
    }
    if (!['volunteer', 'manager'].includes(role)) {
      return res.status(400).json({ error: 'Role must be volunteer or manager.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const existing = await query('SELECT id FROM users WHERE email = $1', [cleanEmail]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    const hash = await bcrypt.hash(password, 10);
    const result = await query(
      `INSERT INTO users (name, email, phone, password_hash, role, org_name, skills, bio, availability)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, name, email, phone, role, org_name, skills, bio, availability, created_at`,
      [
        name.trim(),
        cleanEmail,
        phone.trim(),
        hash,
        role,
        (org_name || '').trim(),
        (skills || '').trim(),
        (bio || '').trim(),
        (availability || 'Weekends & Flexible').trim()
      ]
    );
    const user = result.rows[0];
    setAuthCookie(res, signToken(user));
    res.status(201).json({ user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password, role } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const result = await query('SELECT * FROM users WHERE email = $1', [cleanEmail]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const userRow = result.rows[0];
    if (role && userRow.role !== role) {
      return res.status(403).json({ error: `This account is registered as a ${userRow.role}. Please switch portal.` });
    }
    const ok = await bcrypt.compare(password, userRow.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const { password_hash, ...user } = userRow;
    setAuthCookie(res, signToken(user));
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  res.json({ ok: true });
});

app.get('/api/me', requireAuth, async (req, res) => {
  try {
    const result = await query(
      `SELECT id, name, email, phone, role, org_name, skills, bio, availability, created_at
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found.' });
    res.json({ user: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/me', requireAuth, async (req, res) => {
  try {
    const { name, phone, org_name, skills, bio, availability } = req.body;
    const result = await query(
      `UPDATE users
       SET name = COALESCE($1, name),
           phone = COALESCE($2, phone),
           org_name = COALESCE($3, org_name),
           skills = COALESCE($4, skills),
           bio = COALESCE($5, bio),
           availability = COALESCE($6, availability)
       WHERE id = $7
       RETURNING id, name, email, phone, role, org_name, skills, bio, availability, created_at`,
      [name, phone, org_name, skills, bio, availability, req.user.id]
    );
    res.json({ user: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Public / Volunteer event browsing
app.get('/api/events', requireAuth, async (req, res) => {
  try {
    const q = (req.query.q || '').trim().toLowerCase();
    const mode = (req.query.mode || '').trim();
    let sql = `
      SELECT e.*,
             u.name AS manager_name,
             (SELECT COUNT(*)::int FROM applications a WHERE a.event_id = e.id) AS interested_count,
             (SELECT COUNT(*)::int FROM applications a WHERE a.event_id = e.id AND a.status = 'hired') AS hired_count
      FROM events e
      JOIN users u ON u.id = e.manager_id
      WHERE 1=1
    `;
    const params = [];
    if (q) {
      params.push(`%${q}%`);
      sql += ` AND (LOWER(e.title) LIKE $${params.length} OR LOWER(e.org_name) LIKE $${params.length} OR LOWER(e.required_skills) LIKE $${params.length} OR LOWER(e.location) LIKE $${params.length})`;
    }
    if (mode && mode !== 'All') {
      params.push(mode);
      sql += ` AND e.mode = $${params.length}`;
    }
    sql += ' ORDER BY e.created_at DESC';
    const result = await query(sql, params);

    let myApps = {};
    if (req.user.role === 'volunteer') {
      const appsRes = await query(
        'SELECT event_id, status, manager_interested FROM applications WHERE volunteer_id = $1',
        [req.user.id]
      );
      for (const row of appsRes.rows) {
        myApps[row.event_id] = row;
      }
    }

    const events = result.rows.map((e) => ({
      ...e,
      my_application: myApps[e.id] || null
    }));
    res.json({ events });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Single event inspect detail
app.get('/api/events/:id', requireAuth, async (req, res) => {
  try {
    const eventId = Number(req.params.id);
    const evRes = await query(
      `SELECT e.*,
              u.name AS manager_name,
              u.phone AS manager_phone,
              u.email AS manager_email,
              (SELECT COUNT(*)::int FROM applications a WHERE a.event_id = e.id) AS interested_count,
              (SELECT COUNT(*)::int FROM applications a WHERE a.event_id = e.id AND a.status = 'hired') AS hired_count
       FROM events e
       JOIN users u ON u.id = e.manager_id
       WHERE e.id = $1`,
      [eventId]
    );
    if (evRes.rows.length === 0) return res.status(404).json({ error: 'Event not found.' });
    const ev = evRes.rows[0];

    let application = null;
    if (req.user.role === 'volunteer') {
      const appRes = await query(
        'SELECT * FROM applications WHERE event_id = $1 AND volunteer_id = $2',
        [eventId, req.user.id]
      );
      application = appRes.rows[0] || null;
      // Hide manager phone unless mutual interest or hired
      if (!application || (!application.manager_interested && application.status !== 'hired')) {
        ev.manager_phone = null;
        ev.manager_email = null;
      }
    }

    // Tasks for this event
    let tasks = [];
    const canSeeTasks =
      req.user.role === 'manager' && ev.manager_id === req.user.id ||
      (application && application.status === 'hired');

    if (canSeeTasks) {
      if (req.user.role === 'volunteer') {
        const tRes = await query(
          `SELECT t.*,
                  COALESCE(tc.completed, FALSE) AS completed
           FROM event_tasks t
           LEFT JOIN task_completions tc
             ON tc.task_id = t.id AND tc.volunteer_id = $2
           WHERE t.event_id = $1
           ORDER BY t.created_at ASC`,
          [eventId, req.user.id]
        );
        tasks = tRes.rows;
      } else {
        const tRes = await query(
          `SELECT t.*,
                  (SELECT COUNT(*)::int FROM task_completions tc WHERE tc.task_id = t.id AND tc.completed = TRUE) AS completed_count
           FROM event_tasks t
           WHERE t.event_id = $1
           ORDER BY t.created_at ASC`,
          [eventId]
        );
        tasks = tRes.rows;
      }
    }

    res.json({ event: ev, application, tasks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Volunteer expresses interest
app.post('/api/events/:id/interest', requireAuth, requireRole('volunteer'), async (req, res) => {
  try {
    const eventId = Number(req.params.id);
    const { note } = req.body || {};
    const evCheck = await query('SELECT id FROM events WHERE id = $1', [eventId]);
    if (evCheck.rows.length === 0) return res.status(404).json({ error: 'Event not found.' });

    const result = await query(
      `INSERT INTO applications (event_id, volunteer_id, volunteer_interested, note)
       VALUES ($1, $2, TRUE, $3)
       ON CONFLICT (event_id, volunteer_id)
       DO UPDATE SET volunteer_interested = TRUE, note = COALESCE(NULLIF($3, ''), applications.note), updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [eventId, req.user.id, (note || '').trim()]
    );
    res.status(201).json({ application: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Volunteer applications dashboard
app.get('/api/volunteer/applications', requireAuth, requireRole('volunteer'), async (req, res) => {
  try {
    const result = await query(
      `SELECT a.*,
              e.title, e.org_name, e.location, e.mode, e.pay_scale, e.event_date, e.volunteers_needed,
              u.name AS manager_name,
              CASE WHEN a.manager_interested OR a.status = 'hired' THEN u.phone ELSE NULL END AS manager_phone,
              CASE WHEN a.manager_interested OR a.status = 'hired' THEN u.email ELSE NULL END AS manager_email
       FROM applications a
       JOIN events e ON e.id = a.event_id
       JOIN users u ON u.id = e.manager_id
       WHERE a.volunteer_id = $1
       ORDER BY a.updated_at DESC`,
      [req.user.id]
    );
    res.json({ applications: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Volunteer toggles task checkbox
app.post('/api/tasks/:taskId/toggle', requireAuth, requireRole('volunteer'), async (req, res) => {
  try {
    const taskId = Number(req.params.taskId);
    const { completed } = req.body;
    const tRes = await query('SELECT event_id FROM event_tasks WHERE id = $1', [taskId]);
    if (tRes.rows.length === 0) return res.status(404).json({ error: 'Task not found.' });

    const appCheck = await query(
      `SELECT status FROM applications WHERE event_id = $1 AND volunteer_id = $2`,
      [tRes.rows[0].event_id, req.user.id]
    );
    if (appCheck.rows.length === 0 || appCheck.rows[0].status !== 'hired') {
      return res.status(403).json({ error: 'Only hired volunteers can update task status.' });
    }

    const result = await query(
      `INSERT INTO task_completions (task_id, volunteer_id, completed, updated_at)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
       ON CONFLICT (task_id, volunteer_id)
       DO UPDATE SET completed = $3, updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [taskId, req.user.id, Boolean(completed)]
    );
    res.json({ completion: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Manager creates event
app.post('/api/manager/events', requireAuth, requireRole('manager'), async (req, res) => {
  try {
    const { title, org_name, description, location, mode, pay_scale, volunteers_needed, event_date, timeline, required_skills } = req.body;
    if (!title || !org_name || !description || !location || !event_date) {
      return res.status(400).json({ error: 'Title, organization, description, location, and event date are required.' });
    }
    const result = await query(
      `INSERT INTO events
       (manager_id, title, org_name, description, location, mode, pay_scale, volunteers_needed, event_date, timeline, required_skills)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [
        req.user.id,
        title.trim(),
        org_name.trim(),
        description.trim(),
        location.trim(),
        mode || 'On-site',
        (pay_scale || 'Certificate + Perks').trim(),
        Math.max(1, Number(volunteers_needed) || 5),
        event_date.trim(),
        (timeline || '').trim(),
        (required_skills || '').trim()
      ]
    );
    res.status(201).json({ event: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Manager published events list
app.get('/api/manager/events', requireAuth, requireRole('manager'), async (req, res) => {
  try {
    const result = await query(
      `SELECT e.*,
              (SELECT COUNT(*)::int FROM applications a WHERE a.event_id = e.id) AS interested_count,
              (SELECT COUNT(*)::int FROM applications a WHERE a.event_id = e.id AND a.status = 'hired') AS hired_count,
              (SELECT COUNT(*)::int FROM event_tasks t WHERE t.event_id = e.id) AS task_count
       FROM events e
       WHERE e.manager_id = $1
       ORDER BY e.created_at DESC`,
      [req.user.id]
    );
    res.json({ events: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Manager gets interested volunteers + hired list + tasks for an event
app.get('/api/manager/events/:id/manage', requireAuth, requireRole('manager'), async (req, res) => {
  try {
    const eventId = Number(req.params.id);
    const evRes = await query('SELECT * FROM events WHERE id = $1 AND manager_id = $2', [eventId, req.user.id]);
    if (evRes.rows.length === 0) return res.status(404).json({ error: 'Event not found or unauthorized.' });

    const appsRes = await query(
      `SELECT a.*,
              u.name, u.email, u.skills, u.bio, u.availability,
              CASE WHEN a.manager_interested OR a.status = 'hired' THEN u.phone ELSE NULL END AS phone
       FROM applications a
       JOIN users u ON u.id = a.volunteer_id
       WHERE a.event_id = $1
       ORDER BY
         CASE a.status WHEN 'hired' THEN 1 WHEN 'shortlisted' THEN 2 WHEN 'pending' THEN 3 ELSE 4 END,
         a.updated_at DESC`,
      [eventId]
    );

    const tasksRes = await query(
      `SELECT t.*,
              (SELECT COUNT(*)::int FROM task_completions tc WHERE tc.task_id = t.id AND tc.completed = TRUE) AS completed_count
       FROM event_tasks t
       WHERE t.event_id = $1
       ORDER BY t.created_at ASC`,
      [eventId]
    );

    res.json({
      event: evRes.rows[0],
      applications: appsRes.rows,
      tasks: tasksRes.rows
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Manager updates volunteer application (mutual interest / hire / reject)
app.post('/api/manager/applications/:id/action', requireAuth, requireRole('manager'), async (req, res) => {
  try {
    const appId = Number(req.params.id);
    const { action } = req.body;
    if (!['interest', 'hire', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Invalid action.' });
    }

    const check = await query(
      `SELECT a.*, e.manager_id
       FROM applications a
       JOIN events e ON e.id = a.event_id
       WHERE a.id = $1`,
      [appId]
    );
    if (check.rows.length === 0 || check.rows[0].manager_id !== req.user.id) {
      return res.status(404).json({ error: 'Application not found or unauthorized.' });
    }

    let sql = '';
    if (action === 'interest') {
      sql = `UPDATE applications SET manager_interested = TRUE, status = CASE WHEN status = 'hired' THEN 'hired' ELSE 'shortlisted' END, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`;
    } else if (action === 'hire') {
      sql = `UPDATE applications SET manager_interested = TRUE, status = 'hired', updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`;
    } else {
      sql = `UPDATE applications SET status = 'rejected', updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`;
    }
    const updated = await query(sql, [appId]);
    res.json({ application: updated.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Manager adds task to event task sheet
app.post('/api/manager/events/:id/tasks', requireAuth, requireRole('manager'), async (req, res) => {
  try {
    const eventId = Number(req.params.id);
    const { title, description, deadline } = req.body;
    if (!title) return res.status(400).json({ error: 'Task title is required.' });

    const evCheck = await query('SELECT id FROM events WHERE id = $1 AND manager_id = $2', [eventId, req.user.id]);
    if (evCheck.rows.length === 0) return res.status(404).json({ error: 'Event not found or unauthorized.' });

    const result = await query(
      `INSERT INTO event_tasks (event_id, title, description, deadline)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [eventId, title.trim(), (description || '').trim(), (deadline || '').trim()]
    );
    res.status(201).json({ task: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Manager deletes task
app.delete('/api/manager/tasks/:taskId', requireAuth, requireRole('manager'), async (req, res) => {
  try {
    const taskId = Number(req.params.taskId);
    const check = await query(
      `SELECT t.id FROM event_tasks t JOIN events e ON e.id = t.event_id WHERE t.id = $1 AND e.manager_id = $2`,
      [taskId, req.user.id]
    );
    if (check.rows.length === 0) return res.status(404).json({ error: 'Task not found or unauthorized.' });
    await query('DELETE FROM event_tasks WHERE id = $1', [taskId]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
  initDb().catch((e) => console.error('DB init warning:', e.message));
  app.listen(PORT, () => console.log(`PDC16_VolunteerGrid running on http://localhost:${PORT}`));
}

module.exports = app;
