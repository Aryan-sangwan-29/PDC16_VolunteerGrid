const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.warn('Warning: DATABASE_URL is not set yet. Set it in Vercel Environment Variables (Neon Postgres) before running API requests.');
}

const pool = connectionString
  ? new Pool({
      connectionString,
      ssl: connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false }
    })
  : null;

let initPromise = null;

async function query(text, params = []) {
  if (!pool) {
    throw new Error('DATABASE_URL is required for Postgres');
  }
  await initDb();
  return pool.query(text, params);
}

async function initDb() {
  if (!pool) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        email VARCHAR(160) UNIQUE NOT NULL,
        phone VARCHAR(30) NOT NULL,
        password_hash TEXT NOT NULL,
        role VARCHAR(20) NOT NULL CHECK (role IN ('volunteer', 'manager')),
        org_name VARCHAR(140) DEFAULT '',
        skills TEXT DEFAULT '',
        bio TEXT DEFAULT '',
        availability VARCHAR(120) DEFAULT 'Weekends & Flexible',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS events (
        id SERIAL PRIMARY KEY,
        manager_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(180) NOT NULL,
        org_name VARCHAR(140) NOT NULL,
        description TEXT NOT NULL,
        location VARCHAR(160) NOT NULL,
        mode VARCHAR(30) NOT NULL DEFAULT 'On-site',
        pay_scale VARCHAR(80) NOT NULL DEFAULT 'Certificate + Perks',
        volunteers_needed INTEGER NOT NULL DEFAULT 5,
        event_date VARCHAR(80) NOT NULL,
        timeline VARCHAR(160) DEFAULT '',
        required_skills TEXT DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'open',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS applications (
        id SERIAL PRIMARY KEY,
        event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        volunteer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        volunteer_interested BOOLEAN NOT NULL DEFAULT TRUE,
        manager_interested BOOLEAN NOT NULL DEFAULT FALSE,
        status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'shortlisted', 'hired', 'rejected')),
        note TEXT DEFAULT '',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (event_id, volunteer_id)
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS event_tasks (
        id SERIAL PRIMARY KEY,
        event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        title VARCHAR(180) NOT NULL,
        description TEXT DEFAULT '',
        deadline VARCHAR(80) DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS task_completions (
        id SERIAL PRIMARY KEY,
        task_id INTEGER NOT NULL REFERENCES event_tasks(id) ON DELETE CASCADE,
        volunteer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        completed BOOLEAN NOT NULL DEFAULT FALSE,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (task_id, volunteer_id)
      );
    `);
  })();

  try {
    await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

module.exports = { pool, query, initDb };
