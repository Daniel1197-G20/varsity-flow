const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");

const DATABASE_URL = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
let pool = null;
let usePostgres = false;

// Fallback JSON storage path when PostgreSQL is offline or unconfigured
const LOCAL_DATA_FILE = path.join(__dirname, "../uploads/local_db.json");

// In-memory / file fallback state
let fallbackData = {
  users: {},
  qa_sessions: [],
  documents: []
};

function loadFallbackData() {
  try {
    if (fs.existsSync(LOCAL_DATA_FILE)) {
      const raw = fs.readFileSync(LOCAL_DATA_FILE, "utf8");
      fallbackData = JSON.parse(raw);
    }
  } catch (e) {
    console.warn("Could not load local_db.json fallback data:", e.message);
  }
}

function saveFallbackData() {
  try {
    fs.writeFileSync(LOCAL_DATA_FILE, JSON.stringify(fallbackData, null, 2), "utf8");
  } catch (e) {
    console.error("Failed to save local fallback DB file:", e.message);
  }
}

loadFallbackData();

if (DATABASE_URL) {
  try {
    pool = new Pool({
      connectionString: DATABASE_URL,
      ssl: DATABASE_URL.includes("localhost") || DATABASE_URL.includes("127.0.0.1")
        ? false
        : { rejectUnauthorized: false }
    });
    usePostgres = true;
    console.log("🐘 PostgreSQL connection pool created for", DATABASE_URL.split("@")[1] || "database");
  } catch (err) {
    console.warn("⚠️ PostgreSQL pool creation error. Falling back to local file storage:", err.message);
    usePostgres = false;
  }
} else {
  console.log("ℹ️ No DATABASE_URL found in env. Running in local JSON storage mode.");
}

/**
 * Initialize PostgreSQL Schema automatically on startup
 */
async function initDatabase() {
  if (!usePostgres || !pool) return;

  const initSchemaSQL = `
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT UNIQUE NOT NULL,
      tier TEXT DEFAULT 'free',
      daily_query_count INT DEFAULT 0,
      last_query_reset TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS qa_sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      document_name TEXT,
      audio_url TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS documents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      extracted_text TEXT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );
  `;

  try {
    const client = await pool.connect();
    try {
      await client.query(initSchemaSQL);
      console.log("✅ PostgreSQL schema verified/initialized successfully.");
    } finally {
      client.release();
    }
  } catch (err) {
    console.error("⚠️ PostgreSQL schema initialization failed:", err.message);
    console.warn("Switching to local fallback database mode.");
    usePostgres = false;
  }
}

/**
 * Helper: Reset daily count if date has changed (24 hour window)
 */
function isNewDay(lastDate) {
  const last = new Date(lastDate);
  const now = new Date();
  return (
    last.getUTCFullYear() !== now.getUTCFullYear() ||
    last.getUTCMonth() !== now.getUTCMonth() ||
    last.getUTCDate() !== now.getUTCDate()
  );
}

/**
 * Get or create user record by email / ID
 */
async function getOrCreateUser(email = "guest@varsity.ai") {
  const cleanEmail = email.toLowerCase().trim();

  if (usePostgres && pool) {
    try {
      let res = await pool.query("SELECT * FROM users WHERE email = $1", [cleanEmail]);
      if (res.rows.length === 0) {
        res = await pool.query(
          "INSERT INTO users (email, tier, daily_query_count, last_query_reset) VALUES ($1, 'free', 0, NOW()) RETURNING *",
          [cleanEmail]
        );
      }

      let user = res.rows[0];

      // Reset daily counter if a new day
      if (isNewDay(user.last_query_reset)) {
        const resetRes = await pool.query(
          "UPDATE users SET daily_query_count = 0, last_query_reset = NOW() WHERE id = $1 RETURNING *",
          [user.id]
        );
        user = resetRes.rows[0];
      }

      return user;
    } catch (e) {
      console.error("Postgres getOrCreateUser error:", e.message);
    }
  }

  // Fallback JSON DB mode
  let user = fallbackData.users[cleanEmail];
  if (!user) {
    user = {
      id: `user-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      email: cleanEmail,
      tier: "free",
      daily_query_count: 0,
      last_query_reset: new Date().toISOString(),
      created_at: new Date().toISOString()
    };
    fallbackData.users[cleanEmail] = user;
    saveFallbackData();
  } else if (isNewDay(user.last_query_reset)) {
    user.daily_query_count = 0;
    user.last_query_reset = new Date().toISOString();
    saveFallbackData();
  }

  return user;
}

/**
 * Check and enforce usage limit for user before AI query execution
 * Free tier: 5 queries/day. Pro tier: 100 queries/day.
 */
async function checkAndUpdateUsageLimit(email = "guest@varsity.ai") {
  const user = await getOrCreateUser(email);
  const maxLimit = user.tier === "pro" ? 100 : 5;

  if (user.daily_query_count >= maxLimit) {
    return {
      allowed: false,
      tier: user.tier,
      used: user.daily_query_count,
      max: maxLimit,
      message: `Daily limit reached (${user.daily_query_count}/${maxLimit} queries today). Upgrade to Pro for 100 queries/day.`
    };
  }

  // Increment usage count
  if (usePostgres && pool) {
    try {
      const res = await pool.query(
        "UPDATE users SET daily_query_count = daily_query_count + 1 WHERE id = $1 RETURNING *",
        [user.id]
      );
      const updatedUser = res.rows[0];
      return {
        allowed: true,
        tier: updatedUser.tier,
        used: updatedUser.daily_query_count,
        max: maxLimit
      };
    } catch (e) {
      console.error("Postgres increment usage error:", e.message);
    }
  }

  // Fallback DB increment
  user.daily_query_count += 1;
  saveFallbackData();

  return {
    allowed: true,
    tier: user.tier,
    used: user.daily_query_count,
    max: maxLimit
  };
}

/**
 * Save Q&A Session entry
 */
async function saveQASession(email = "guest@varsity.ai", question, answer, documentName = null, audioUrl = null) {
  const user = await getOrCreateUser(email);

  if (usePostgres && pool) {
    try {
      const res = await pool.query(
        "INSERT INTO qa_sessions (user_id, question, answer, document_name, audio_url) VALUES ($1, $2, $3, $4, $5) RETURNING *",
        [user.id, question, answer, documentName, audioUrl]
      );
      return res.rows[0];
    } catch (e) {
      console.error("Postgres saveQASession error:", e.message);
    }
  }

  // Fallback DB save
  const session = {
    id: `qa-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    user_id: user.id,
    question,
    answer,
    document_name: documentName,
    audio_url: audioUrl,
    created_at: new Date().toISOString()
  };

  fallbackData.qa_sessions.unshift(session);
  if (fallbackData.qa_sessions.length > 100) {
    fallbackData.qa_sessions = fallbackData.qa_sessions.slice(0, 100);
  }
  saveFallbackData();
  return session;
}

/**
 * Get Q&A Sessions for User
 */
async function getQASessions(email = "guest@varsity.ai", limit = 100) {
  const user = await getOrCreateUser(email);

  if (usePostgres && pool) {
    try {
      const res = await pool.query(
        "SELECT * FROM qa_sessions WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2",
        [user.id, limit]
      );
      return res.rows;
    } catch (e) {
      console.error("Postgres getQASessions error:", e.message);
    }
  }

  // Fallback DB read
  return fallbackData.qa_sessions
    .filter((s) => s.user_id === user.id)
    .slice(0, limit);
}

/**
 * Clear User Q&A History
 */
async function clearQASessions(email = "guest@varsity.ai") {
  const user = await getOrCreateUser(email);

  if (usePostgres && pool) {
    try {
      await pool.query("DELETE FROM qa_sessions WHERE user_id = $1", [user.id]);
      return true;
    } catch (e) {
      console.error("Postgres clearQASessions error:", e.message);
    }
  }

  // Fallback DB clear
  fallbackData.qa_sessions = fallbackData.qa_sessions.filter((s) => s.user_id !== user.id);
  saveFallbackData();
  return true;
}

// Auto-run schema setup
initDatabase();

module.exports = {
  initDatabase,
  getOrCreateUser,
  checkAndUpdateUsageLimit,
  saveQASession,
  getQASessions,
  clearQASessions
};
