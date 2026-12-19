require('dotenv').config();
const { createApp } = require('./app');
const { initDatabase } = require('./db/init');
const { pool } = require('./db/pool');

const PORT = Number(process.env.PORT || 8080);
const HOST = '0.0.0.0';

async function start() {
  try {
    await initDatabase();
    const app = createApp();
    const server = app.listen(PORT, HOST, () => {
      console.log(`[NoteKu] Server berjalan di http://${HOST}:${PORT}`);
    });

    const shutdown = async (signal) => {
      console.log(`[NoteKu] Menerima sinyal ${signal}, menutup server...`);
      server.close(async () => {
        await pool.end();
        console.log('[NoteKu] Koneksi database ditutup. Selesai.');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    console.error('[NoteKu] Gagal menjalankan aplikasi:', err);
    process.exit(1);
  }
}

start();
