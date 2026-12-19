const express = require('express');
const { query } = require('../db/pool');
const { requireAuth } = require('../middleware/auth');
const {
  VALID_COLORS,
  renderMarkdown,
  parseTags,
  validateColor,
} = require('../utils/markdown');

const router = express.Router();

function formatNote(row) {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    renderedContent: renderMarkdown(row.content),
    category: row.category,
    tags: Array.isArray(row.tags) ? row.tags : [],
    color: row.color,
    is_pinned: Boolean(row.is_pinned),
    is_archived: Boolean(row.is_archived),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function parsePositiveId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }
  return id;
}

async function fetchNotesAndMeta(userId, filters = {}) {
  const q = String(filters.q || '').trim();
  const category = String(filters.category || '').trim();
  const tag = String(filters.tag || '').trim().toLowerCase();
  const view = filters.view === 'archived' ? 'archived' : 'active';
  const pinnedOnly = filters.pinned === 'true' || filters.pinned === true;

  const conditions = ['user_id = $1'];
  const params = [userId];
  let idx = 2;

  if (view === 'archived') {
    conditions.push('is_archived = TRUE');
  } else {
    conditions.push('is_archived = FALSE');
  }

  if (pinnedOnly) {
    conditions.push('is_pinned = TRUE');
  }

  if (category && category !== 'all') {
    conditions.push(`LOWER(category) = LOWER($${idx})`);
    params.push(category);
    idx += 1;
  }

  if (tag && tag !== 'all') {
    conditions.push(`$${idx} = ANY(tags)`);
    params.push(tag);
    idx += 1;
  }

  if (q) {
    const pattern = `%${q}%`;
    conditions.push(
      `(title ILIKE $${idx} OR content ILIKE $${idx} OR category ILIKE $${idx} OR array_to_string(tags, ',') ILIKE $${idx})`
    );
    params.push(pattern);
    idx += 1;
  }

  const sql = `
    SELECT id, title, content, category, tags, color, is_pinned, is_archived, created_at, updated_at
    FROM notes
    WHERE ${conditions.join(' AND ')}
    ORDER BY is_pinned DESC, updated_at DESC, id DESC
  `;

  const [notesRes, statsRes, categoriesRes, tagsRes] = await Promise.all([
    query(sql, params),
    query(
      `SELECT
         COUNT(*) FILTER (WHERE is_archived = FALSE)::int AS active_count,
         COUNT(*) FILTER (WHERE is_archived = TRUE)::int AS archived_count,
         COUNT(*) FILTER (WHERE is_archived = FALSE AND is_pinned = TRUE)::int AS pinned_count
       FROM notes
       WHERE user_id = $1`,
      [userId]
    ),
    query(
      `SELECT DISTINCT category
       FROM notes
       WHERE user_id = $1
       ORDER BY category ASC`,
      [userId]
    ),
    query(
      `SELECT DISTINCT UNNEST(tags) AS tag
       FROM notes
       WHERE user_id = $1
       ORDER BY tag ASC`,
      [userId]
    ),
  ]);

  const stats = statsRes.rows[0] || {
    active_count: 0,
    archived_count: 0,
    pinned_count: 0,
  };

  return {
    notes: notesRes.rows.map(formatNote),
    meta: {
      activeCount: stats.active_count,
      archivedCount: stats.archived_count,
      pinnedCount: stats.pinned_count,
      categories: categoriesRes.rows.map((r) => r.category),
      tags: tagsRes.rows.map((r) => r.tag),
    },
  };
}

function validateNotePayload(body) {
  const title = String(body.title || '').trim();
  const content = String(body.content || '');
  const category = String(body.category || 'Umum').trim() || 'Umum';
  const tags = parseTags(body.tags);
  const color = validateColor(body.color);
  const is_pinned = Boolean(body.is_pinned);

  if (!title || title.length > 200) {
    return { error: 'Judul catatan wajib diisi (maksimal 200 karakter).' };
  }
  if (content.length > 50000) {
    return { error: 'Konten catatan terlalu panjang (maksimal 50.000 karakter).' };
  }
  if (category.length > 60) {
    return { error: 'Kategori maksimal 60 karakter.' };
  }

  return {
    data: { title, content, category, tags, color, is_pinned },
  };
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const filters = {
      q: String(req.query.q || ''),
      category: String(req.query.category || 'all'),
      tag: String(req.query.tag || 'all'),
      view: req.query.view === 'archived' ? 'archived' : 'active',
      pinned: req.query.pinned === 'true',
    };

    const { notes, meta } = await fetchNotesAndMeta(req.user.id, filters);

    res.render('index', {
      title: 'NoteKu - Catatan Pribadi',
      notes,
      meta,
      filters,
      colors: VALID_COLORS,
    });
  } catch (err) {
    console.error('[NOTES] Render dashboard error:', err);
    res.status(500).send('Terjadi kesalahan memuat catatan.');
  }
});

router.get('/api/notes', requireAuth, async (req, res) => {
  try {
    const result = await fetchNotesAndMeta(req.user.id, req.query);
    res.json(result);
  } catch (err) {
    console.error('[NOTES] GET /api/notes error:', err);
    res.status(500).json({ error: 'Gagal memuat daftar catatan.' });
  }
});

router.post('/api/notes/preview', requireAuth, (req, res) => {
  const content = String(req.body.content || '');
  res.json({ renderedContent: renderMarkdown(content) });
});

router.post('/api/notes', requireAuth, async (req, res) => {
  const { error, data } = validateNotePayload(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    const result = await query(
      `INSERT INTO notes (user_id, title, content, category, tags, color, is_pinned)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, title, content, category, tags, color, is_pinned, is_archived, created_at, updated_at`,
      [
        req.user.id,
        data.title,
        data.content,
        data.category,
        data.tags,
        data.color,
        data.is_pinned,
      ]
    );

    res.status(201).json({ note: formatNote(result.rows[0]) });
  } catch (err) {
    console.error('[NOTES] POST /api/notes error:', err);
    res.status(500).json({ error: 'Gagal menyimpan catatan baru.' });
  }
});

router.put('/api/notes/:id', requireAuth, async (req, res) => {
  const noteId = parsePositiveId(req.params.id);
  if (!noteId) {
    return res.status(400).json({ error: 'ID catatan tidak valid.' });
  }

  const { error, data } = validateNotePayload(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    const result = await query(
      `UPDATE notes
       SET title = $1,
           content = $2,
           category = $3,
           tags = $4,
           color = $5,
           is_pinned = $6,
           updated_at = NOW()
       WHERE id = $7 AND user_id = $8
       RETURNING id, title, content, category, tags, color, is_pinned, is_archived, created_at, updated_at`,
      [
        data.title,
        data.content,
        data.category,
        data.tags,
        data.color,
        data.is_pinned,
        noteId,
        req.user.id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Catatan tidak ditemukan.' });
    }

    res.json({ note: formatNote(result.rows[0]) });
  } catch (err) {
    console.error('[NOTES] PUT /api/notes/:id error:', err);
    res.status(500).json({ error: 'Gagal memperbarui catatan.' });
  }
});

router.patch('/api/notes/:id/pin', requireAuth, async (req, res) => {
  const noteId = parsePositiveId(req.params.id);
  if (!noteId) {
    return res.status(400).json({ error: 'ID catatan tidak valid.' });
  }

  try {
    const result = await query(
      `UPDATE notes
       SET is_pinned = NOT is_pinned,
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING id, title, content, category, tags, color, is_pinned, is_archived, created_at, updated_at`,
      [noteId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Catatan tidak ditemukan.' });
    }

    res.json({ note: formatNote(result.rows[0]) });
  } catch (err) {
    console.error('[NOTES] PATCH /api/notes/:id/pin error:', err);
    res.status(500).json({ error: 'Gagal mengubah status pin.' });
  }
});

router.patch('/api/notes/:id/archive', requireAuth, async (req, res) => {
  const noteId = parsePositiveId(req.params.id);
  if (!noteId) {
    return res.status(400).json({ error: 'ID catatan tidak valid.' });
  }

  try {
    const result = await query(
      `UPDATE notes
       SET is_archived = NOT is_archived,
           is_pinned = CASE WHEN is_archived = FALSE THEN FALSE ELSE is_pinned END,
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING id, title, content, category, tags, color, is_pinned, is_archived, created_at, updated_at`,
      [noteId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Catatan tidak ditemukan.' });
    }

    res.json({ note: formatNote(result.rows[0]) });
  } catch (err) {
    console.error('[NOTES] PATCH /api/notes/:id/archive error:', err);
    res.status(500).json({ error: 'Gagal mengubah status arsip.' });
  }
});

router.delete('/api/notes/:id', requireAuth, async (req, res) => {
  const noteId = parsePositiveId(req.params.id);
  if (!noteId) {
    return res.status(400).json({ error: 'ID catatan tidak valid.' });
  }

  try {
    const result = await query(
      'DELETE FROM notes WHERE id = $1 AND user_id = $2 RETURNING id',
      [noteId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Catatan tidak ditemukan.' });
    }

    res.json({ deletedId: result.rows[0].id });
  } catch (err) {
    console.error('[NOTES] DELETE /api/notes/:id error:', err);
    res.status(500).json({ error: 'Gagal menghapus catatan.' });
  }
});

module.exports = router;
