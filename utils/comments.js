const fs = require('fs');
const path = require('path');
const options = require('../options.js').options;
const { getDb } = require('./db.js');

function normalize_post_path(postPath) {
    if (typeof postPath !== 'string') {
        return null;
    }
    const trimmed = postPath.trim();
    if (!trimmed || trimmed.includes('\0')) {
        return null;
    }
    const normalized = path.posix.normalize(trimmed.replace(/\\/g, '/')).replace(/^\/+/, '');
    if (!normalized || normalized === '.' || normalized.startsWith('..')) {
        return null;
    }
    return normalized;
}

function canonical_post_path(postPath) {
    const normalized = normalize_post_path(postPath);
    if (!normalized) {
        return null;
    }
    return '/' + normalized;
}

function get_comment_path(postPath) {
    const safePostPath = normalize_post_path(postPath);
    if (!safePostPath) {
        return null;
    }
    const baseDir = path.resolve(options.comments_dir);
    const targetPath = path.resolve(path.join(baseDir, safePostPath + '.jsonl'));
    if (targetPath !== baseDir && !targetPath.startsWith(baseDir + path.sep)) {
        return null;
    }
    return targetPath;
}
function comment_exists(postPath) {
    const canonicalPath = canonical_post_path(postPath);
    if (!canonicalPath) {
        return false;
    }
    const db = getDb();
    const row = db.prepare("SELECT 1 AS found FROM comments WHERE post_path = ? AND status = 'published' LIMIT 1").get(canonicalPath);
    return !!row;
}
function ensure_post_exists(postPath){
    const safePostPath = normalize_post_path(postPath);
    if (!safePostPath) {
        return false;
    }
    const baseDir = path.resolve(options.md_base);
    const fs_path = path.resolve(path.join(baseDir, safePostPath));
    if (fs_path !== baseDir && !fs_path.startsWith(baseDir + path.sep)) {
        return false;
    }
    return fs.existsSync(fs_path);
}
function get_comments_count(postPath) {
    const canonicalPath = canonical_post_path(postPath);
    if (!canonicalPath) {
        return 0;
    }
    const db = getDb();
    const row = db.prepare("SELECT COUNT(1) AS cnt FROM comments WHERE post_path = ? AND status = 'published'").get(canonicalPath);
    return row ? row.cnt : 0;
}


function get_comments(postPath, start=0, limit=options.max_comment_limit_per_page) {
    const canonicalPath = canonical_post_path(postPath);
    if (!canonicalPath) {
        return [];
    }
    const safeStart = Number.isFinite(start) ? Math.max(0, Math.floor(start)) : 0;
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : options.max_comment_limit_per_page;

    const db = getDb();
    const rows = db.prepare(
        "SELECT name, type, content, created_at FROM comments WHERE post_path = ? AND status = 'published' ORDER BY created_at ASC, id ASC LIMIT ? OFFSET ?"
    ).all(canonicalPath, safeLimit, safeStart);

    return rows.map((row) => ({
        name: row.name,
        type: row.type,
        content: row.content,
        time: row.created_at,
    }));
}

function add_comment(comment,postPath){
    const canonicalPath = canonical_post_path(postPath);
    if (!canonicalPath) {
        return false;
    }
    const commentType = comment && comment.type === 'markdown' ? 'markdown' : 'plain';
    const name = comment && typeof comment.name === 'string' ? comment.name : '';
    const content = comment && typeof comment.content === 'string' ? comment.content : '';
    const createdAt = comment && typeof comment.time === 'string' ? comment.time : new Date().toISOString();
    if (!name || !content) {
        return false;
    }

    const db = getDb();
    db.prepare(
        'INSERT INTO comments (post_path, name, type, content, created_at, status) VALUES (?, ?, ?, ?, ?, \'published\')'
    ).run(canonicalPath, name, commentType, content, createdAt);
    return true;
}

function migrateLegacyCommentsIfNeeded() {
    const db = getDb();
    const countRow = db.prepare('SELECT COUNT(1) AS cnt FROM comments').get();
    if (countRow && countRow.cnt > 0) {
        return;
    }

    const commentsBase = path.resolve(options.comments_dir);
    if (!fs.existsSync(commentsBase)) {
        return;
    }

    const insert = db.prepare(
        'INSERT INTO comments (post_path, name, type, content, created_at, status) VALUES (?, ?, ?, ?, ?, \'published\')'
    );

    const walk = (dir, out) => {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            const absPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(absPath, out);
            } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
                out.push(absPath);
            }
        }
    };

    const jsonlFiles = [];
    walk(commentsBase, jsonlFiles);
    if (jsonlFiles.length === 0) {
        return;
    }

    const tx = db.transaction(() => {
        for (const filePath of jsonlFiles) {
            const rel = path.relative(commentsBase, filePath).replace(/\\/g, '/');
            const postPath = rel.endsWith('.jsonl') ? rel.slice(0, -'.jsonl'.length) : rel;
            const canonicalPath = canonical_post_path(postPath);
            if (!canonicalPath) {
                continue;
            }
            const lines = fs.readFileSync(filePath, 'utf8').split('\n').filter((line) => line.trim() !== '');
            for (const line of lines) {
                try {
                    const comment = JSON.parse(line);
                    const type = comment && comment.type === 'markdown' ? 'markdown' : 'plain';
                    const name = comment && typeof comment.name === 'string' ? comment.name : '';
                    const content = comment && typeof comment.content === 'string' ? comment.content : '';
                    const createdAt = comment && typeof comment.time === 'string' ? comment.time : new Date().toISOString();
                    if (!name || !content) {
                        continue;
                    }
                    insert.run(canonicalPath, name, type, content, createdAt);
                } catch (err) {
                    console.error('Failed to migrate legacy comment line:', err);
                }
            }
        }
    });
    tx();
}

// migrateLegacyCommentsIfNeeded();

module.exports = { add_comment, get_comments, comment_exists, ensure_post_exists, get_comments_count };