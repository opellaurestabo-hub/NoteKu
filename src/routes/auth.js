const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../db/pool');
const {
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
  redirectIfAuth,
} = require('../middleware/auth');

const router = express.Router();

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

router.get('/login', redirectIfAuth, (req, res) => {
  res.render('login', {
    title: 'Masuk - NoteKu',
    error: null,
    email: '',
    demoEmail: process.env.DEMO_USER_EMAIL || 'demo@noteku.id',
    demoPassword: process.env.DEMO_USER_PASSWORD || 'demo1234',
  });
});

router.post('/login', redirectIfAuth, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const demoEmail = process.env.DEMO_USER_EMAIL || 'demo@noteku.id';
  const demoPassword = process.env.DEMO_USER_PASSWORD || 'demo1234';

  if (!email || !password) {
    return res.status(400).render('login', {
      title: 'Masuk - NoteKu',
      error: 'Email dan kata sandi wajib diisi.',
      email,
      demoEmail,
      demoPassword,
    });
  }

  try {
    const result = await query(
      'SELECT id, name, email, password_hash FROM users WHERE email = $1',
      [email]
    );
    const user = result.rows[0];

    if (!user) {
      return res.status(401).render('login', {
        title: 'Masuk - NoteKu',
        error: 'Email atau kata sandi tidak sesuai.',
        email,
        demoEmail,
        demoPassword,
      });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).render('login', {
        title: 'Masuk - NoteKu',
        error: 'Email atau kata sandi tidak sesuai.',
        email,
        demoEmail,
        demoPassword,
      });
    }

    const token = signAuthToken(user);
    setAuthCookie(res, token);
    return res.redirect('/');
  } catch (err) {
    console.error('[AUTH] Login error:', err);
    return res.status(500).render('login', {
      title: 'Masuk - NoteKu',
      error: 'Terjadi kesalahan server. Silakan coba lagi.',
      email,
      demoEmail,
      demoPassword,
    });
  }
});

router.get('/register', redirectIfAuth, (req, res) => {
  res.render('register', {
    title: 'Daftar Akun - NoteKu',
    error: null,
    name: '',
    email: '',
  });
});

router.post('/register', redirectIfAuth, async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const confirmPassword = String(req.body.confirmPassword || '');

  if (name.length < 2 || name.length > 100) {
    return res.status(400).render('register', {
      title: 'Daftar Akun - NoteKu',
      error: 'Nama lengkap harus antara 2 hingga 100 karakter.',
      name,
      email,
    });
  }

  if (!isValidEmail(email) || email.length > 150) {
    return res.status(400).render('register', {
      title: 'Daftar Akun - NoteKu',
      error: 'Format email tidak valid.',
      name,
      email,
    });
  }

  if (password.length < 6 || password.length > 128) {
    return res.status(400).render('register', {
      title: 'Daftar Akun - NoteKu',
      error: 'Kata sandi minimal 6 karakter.',
      name,
      email,
    });
  }

  if (password !== confirmPassword) {
    return res.status(400).render('register', {
      title: 'Daftar Akun - NoteKu',
      error: 'Konfirmasi kata sandi tidak cocok.',
      name,
      email,
    });
  }

  try {
    const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).render('register', {
        title: 'Daftar Akun - NoteKu',
        error: 'Email ini sudah terdaftar. Silakan masuk.',
        name,
        email,
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const insertRes = await query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email`,
      [name, email, passwordHash]
    );

    const newUser = insertRes.rows[0];
    const token = signAuthToken(newUser);
    setAuthCookie(res, token);
    return res.redirect('/');
  } catch (err) {
    console.error('[AUTH] Register error:', err);
    return res.status(500).render('register', {
      title: 'Daftar Akun - NoteKu',
      error: 'Gagal mendaftarkan akun. Silakan coba lagi.',
      name,
      email,
    });
  }
});

router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.redirect('/login');
});

module.exports = router;
