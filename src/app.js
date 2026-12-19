const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const { attachUser } = require('./middleware/auth');
const healthRoutes = require('./routes/health');
const authRoutes = require('./routes/auth');
const notesRoutes = require('./routes/notes');

function createApp() {
  const app = express();

  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  app.use(express.static(path.join(__dirname, 'public')));
  app.use(attachUser);

  app.use(healthRoutes);
  app.use(authRoutes);
  app.use(notesRoutes);

  app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
    }
    return res.status(404).render('error', {
      title: 'Halaman Tidak Ditemukan - NoteKu',
      code: 404,
      message: 'Halaman yang Anda cari tidak ditemukan.',
    });
  });

  app.use((err, req, res, _next) => {
    console.error('[APP] Unhandled error:', err);
    if (req.path.startsWith('/api/')) {
      return res.status(500).json({ error: 'Terjadi kesalahan internal server.' });
    }
    return res.status(500).render('error', {
      title: 'Kesalahan Server - NoteKu',
      code: 500,
      message: 'Terjadi kesalahan internal pada server.',
    });
  });

  return app;
}

module.exports = { createApp };
