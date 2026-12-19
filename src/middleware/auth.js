const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const COOKIE_NAME = 'noteku_token';
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
let warnedMissingSecret = false;

function getJwtSecret() {
  const envSecret = process.env.JWT_SECRET && process.env.JWT_SECRET.trim();
  if (envSecret) {
    return envSecret;
  }
  if (!warnedMissingSecret) {
    console.warn(
      '[AUTH] JWT_SECRET belum diset di environment. Menggunakan secret sementara per-proses.'
    );
    warnedMissingSecret = true;
  }
  return EPHEMERAL_FALLBACK_SECRET;
}

function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      name: user.name,
      email: user.email,
    },
    getJwtSecret(),
    { expiresIn: '7d' }
  );
}

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

function attachUser(req, res, next) {
  const token = req.cookies && req.cookies[COOKIE_NAME];
  req.user = null;
  res.locals.user = null;

  if (!token) {
    return next();
  }

  try {
    const payload = jwt.verify(token, getJwtSecret());
    req.user = {
      id: Number(payload.sub),
      name: payload.name,
      email: payload.email,
    };
    res.locals.user = req.user;
  } catch {
    clearAuthCookie(res);
  }

  return next();
}

function requireAuth(req, res, next) {
  if (req.user && req.user.id) {
    return next();
  }

  if (req.path.startsWith('/api/') || req.originalUrl.startsWith('/api/')) {
    return res.status(401).json({ error: 'Sesi berakhir. Silakan login kembali.' });
  }

  return res.redirect('/login');
}

function redirectIfAuth(req, res, next) {
  if (req.user && req.user.id) {
    return res.redirect('/');
  }
  return next();
}

module.exports = {
  COOKIE_NAME,
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
  attachUser,
  requireAuth,
  redirectIfAuth,
};
