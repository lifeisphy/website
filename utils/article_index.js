const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const matter = require('gray-matter');
const options = require('../options.js').options;
const { getDb } = require('./db.js');

function toPosixPath(p) {
    return p.replace(/\\/g, '/');
}

function toSitePath(absFilePath) {
    const base = path.resolve(options.md_base);
    const rel = toPosixPath(path.relative(base, absFilePath));
    return '/' + rel;
}

function getParentPath(sitePath) {
    const parent = path.posix.dirname(sitePath);
    return parent === '.' ? '/' : parent;
}

function walkMarkdownFiles(absDir, out) {
    const entries = fs.readdirSync(absDir, { withFileTypes: true });
    for (const entry of entries) {
        const absPath = path.join(absDir, entry.name);
        if (entry.isDirectory()) {
            walkMarkdownFiles(absPath, out);
            continue;
        }
        const ext = path.extname(entry.name).toLowerCase();
        if (ext === '.md' || ext === '.mdx') {
            out.push(absPath);
        }
    }
}

function hashContent(content) {
    return crypto.createHash('sha256').update(content).digest('hex');
}

function syncArticleIndex() {
    const db = getDb();
    const mdBaseAbs = path.resolve(options.md_base);
    fs.mkdirSync(mdBaseAbs, { recursive: true });

    const files = [];
    walkMarkdownFiles(mdBaseAbs, files);

    const markAllUnpublished = db.prepare('UPDATE articles SET is_published = 0');
    const upsertArticle = db.prepare(`
INSERT INTO articles (path, parent_path, basename, title, tags_json, created_at, updated_at, weight, is_published, summary, content_hash)
VALUES (@path, @parent_path, @basename, @title, @tags_json, @created_at, @updated_at, @weight, 1, @summary, @content_hash)
ON CONFLICT(path) DO UPDATE SET
    parent_path = excluded.parent_path,
    basename = excluded.basename,
    title = excluded.title,
    tags_json = excluded.tags_json,
    created_at = excluded.created_at,
    updated_at = excluded.updated_at,
    weight = excluded.weight,
    is_published = 1,
    summary = excluded.summary,
    content_hash = excluded.content_hash
`);

    const upsertSyncState = db.prepare(`
INSERT INTO sync_state (key, last_scan_at, last_success_at, last_error)
VALUES ('articles_sync', @last_scan_at, @last_success_at, NULL)
ON CONFLICT(key) DO UPDATE SET
    last_scan_at = excluded.last_scan_at,
    last_success_at = excluded.last_success_at,
    last_error = NULL
`);

    const setSyncError = db.prepare(`
INSERT INTO sync_state (key, last_scan_at, last_success_at, last_error)
VALUES ('articles_sync', @last_scan_at, NULL, @last_error)
ON CONFLICT(key) DO UPDATE SET
    last_scan_at = excluded.last_scan_at,
    last_error = excluded.last_error
`);

    const nowIso = new Date().toISOString();
    try {
        const tx = db.transaction(() => {
            markAllUnpublished.run();
            for (const absPath of files) {
                const raw = fs.readFileSync(absPath, 'utf8');
                const parsed = matter(raw);
                const stat = fs.statSync(absPath);
                const sitePath = toSitePath(absPath);
                const basename = path.basename(absPath);
                const frontmatter = parsed.data || {};
                const title = typeof frontmatter.title === 'string' ? frontmatter.title : basename;
                const tags = frontmatter.tags;
                const tagsJson = tags === undefined ? null : JSON.stringify(tags);
                const createdAt = frontmatter.date ? new Date(frontmatter.date).toISOString() : new Date(stat.birthtimeMs || stat.ctimeMs).toISOString();
                const updatedAt = new Date(stat.mtimeMs).toISOString();
                const weight = Number.isFinite(Number(frontmatter.weight)) ? Number(frontmatter.weight) : 0;
                const summary = typeof frontmatter.summary === 'string' ? frontmatter.summary : null;

                upsertArticle.run({
                    path: sitePath,
                    parent_path: getParentPath(sitePath),
                    basename,
                    title,
                    tags_json: tagsJson,
                    created_at: createdAt,
                    updated_at: updatedAt,
                    weight,
                    summary,
                    content_hash: hashContent(raw),
                });
            }
            upsertSyncState.run({ last_scan_at: nowIso, last_success_at: nowIso });
        });
        tx();
        return { success: true, scanned: files.length };
    } catch (err) {
        setSyncError.run({ last_scan_at: nowIso, last_error: String(err && err.message ? err.message : err) });
        return { success: false, scanned: files.length, error: String(err && err.message ? err.message : err) };
    }
}

module.exports = { syncArticleIndex };
