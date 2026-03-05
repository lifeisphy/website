const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const options = require('../options.js').options;

let dbInstance = null;

function initSchema(db) {
    db.exec(`
CREATE TABLE IF NOT EXISTS articles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    path TEXT NOT NULL UNIQUE,
    parent_path TEXT NOT NULL,
    basename TEXT NOT NULL,
    title TEXT,
    tags_json TEXT,
    created_at TEXT,
    updated_at TEXT,
    weight INTEGER DEFAULT 0,
    is_published INTEGER NOT NULL DEFAULT 1,
    summary TEXT,
    content_hash TEXT
);

CREATE INDEX IF NOT EXISTS idx_articles_parent_path ON articles(parent_path);
CREATE INDEX IF NOT EXISTS idx_articles_created_at ON articles(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_updated_at ON articles(updated_at DESC);

CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_path TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('plain', 'markdown')),
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    ip_hash TEXT,
    status TEXT NOT NULL DEFAULT 'published'
);

CREATE INDEX IF NOT EXISTS idx_comments_post_path_created_at ON comments(post_path, created_at DESC);

CREATE TABLE IF NOT EXISTS sync_state (
    key TEXT PRIMARY KEY,
    last_scan_at TEXT,
    last_success_at TEXT,
    last_error TEXT
);
`);
}

function getDb() {
    if (dbInstance) {
        return dbInstance;
    }
    const dbPath = path.resolve(options.db_path);
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema(db);
    dbInstance = db;
    return dbInstance;
}

module.exports = { getDb };
