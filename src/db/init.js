const bcrypt = require('bcryptjs');
const { pool } = require('./pool');

const SEED_NOTES = [
  {
    title: 'Selamat Datang di NoteKu!',
    category: 'Panduan',
    tags: ['noteku', 'markdown', 'panduan'],
    color: 'sky',
    is_pinned: true,
    content: `# Halo dari NoteKu!

**NoteKu** adalah aplikasi pencatatan pribadi berbasis web yang dirancang ringan, responsif, dan siap dijalankan di **Docker**.

### Fitur yang Bisa Anda Coba:
- **Markdown**: Tulis *teks miring*, **tebal**, \`kode inline\`, daftar, dan kutipan.
- **Pin & Warna**: Tandai catatan penting agar selalu berada di bagian atas.
- **Filter & Pencarian Real-time**: Cari berdasarkan judul, isi, kategori, atau tag.
- **Arsip**: Simpan catatan lama tanpa menghapusnya secara permanen.
- **Mode Gelap / Terang**: Klik ikon tema di pojok kanan atas.`,
  },
  {
    title: 'Checklist Presentasi UAS Docker',
    category: 'Kuliah',
    tags: ['docker', 'uas', 'devops'],
    color: 'amber',
    is_pinned: true,
    content: `Persiapan demo untuk presentasi Project UAS:

- [x] Build image aplikasi dengan \`Dockerfile\` (non-root user, port \`8080\`)
- [x] Jalankan multi-container (\`web\` + \`db\`) via \`docker compose up -d --build\`
- [x] Demonstrasikan CRUD catatan & filter pencarian
- [x] Restart container dan verifikasi data tetap aman di volume \`noteku_pgdata\`
- [x] Tunjukkan workflow CI/CD GitHub Actions & image di Docker Hub`,
  },
  {
    title: 'Catatan Harian & Ide Proyek',
    category: 'Pribadi',
    tags: ['ide', 'harian'],
    color: 'emerald',
    is_pinned: false,
    content: `Beberapa ide peningkatan untuk iterasi berikutnya:

1. Ekspor catatan ke format \`.md\` atau \`.pdf\`.
2. Shortcut keyboard untuk membuat catatan baru lebih cepat.
3. Pengingat mingguan untuk meninjau catatan yang diarsipkan.

> "Catatan kecil hari ini menyelamatkan waktu pencarian berjam-jam di masa depan."`,
  },
];

async function waitForDatabase(maxRetries = 15, delayMs = 2000) {
  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err) {
      console.log(
        `[DB] Menunggu PostgreSQL siap (percobaan ${attempt}/${maxRetries}): ${err.message}`
      );
      if (attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

async function runMigrations(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(150) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS notes (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(200) NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      category VARCHAR(60) NOT NULL DEFAULT 'Umum',
      tags TEXT[] NOT NULL DEFAULT '{}',
      color VARCHAR(20) NOT NULL DEFAULT 'default',
      is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
      is_archived BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_notes_user_id ON notes(user_id);
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_notes_list
    ON notes(user_id, is_archived, is_pinned DESC, updated_at DESC);
  `);
}

async function seedInitialData(client) {
  const userCountRes = await client.query('SELECT COUNT(*)::int AS count FROM users');
  if (userCountRes.rows[0].count > 0) {
    return;
  }

  const demoName = process.env.DEMO_USER_NAME || 'Pengguna Demo';
  const demoEmail = (process.env.DEMO_USER_EMAIL || 'demo@noteku.id').toLowerCase().trim();
  const demoPassword = process.env.DEMO_USER_PASSWORD || 'demo1234';
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  const userInsert = await client.query(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    [demoName, demoEmail, passwordHash]
  );

  let demoUserId = userInsert.rows[0]?.id;
  if (!demoUserId) {
    const existing = await client.query('SELECT id FROM users WHERE email = $1', [demoEmail]);
    demoUserId = existing.rows[0]?.id;
  }

  if (!demoUserId) return;

  const noteCountRes = await client.query('SELECT COUNT(*)::int AS count FROM notes');
  if (noteCountRes.rows[0].count > 0) {
    return;
  }

  for (const note of SEED_NOTES) {
    await client.query(
      `INSERT INTO notes (user_id, title, content, category, tags, color, is_pinned)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        demoUserId,
        note.title,
        note.content,
        note.category,
        note.tags,
        note.color,
        note.is_pinned,
      ]
    );
  }

  console.log(`[DB] Seed data awal berhasil dibuat (akun demo: ${demoEmail}).`);
}

async function initDatabase() {
  await waitForDatabase();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await runMigrations(client);
    await seedInitialData(client);
    await client.query('COMMIT');
    console.log('[DB] Migrasi & inisialisasi database selesai.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[DB] Gagal inisialisasi database:', err);
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  initDatabase,
  runMigrations,
  seedInitialData,
};
