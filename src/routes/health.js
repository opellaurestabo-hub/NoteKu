const express = require('express');
const { checkDbConnection } = require('../db/pool');

const router = express.Router();

router.get('/health', async (req, res) => {
  const startedAt = Date.now();
  let dbStatus = 'disconnected';
  let dbTime = null;
  let healthy = false;

  try {
    const row = await checkDbConnection();
    dbStatus = 'connected';
    dbTime = row ? row.now : null;
    healthy = true;
  } catch (err) {
    dbStatus = `error: ${err.message}`;
  }

  const payload = {
    status: healthy ? 'ok' : 'degraded',
    app: 'NoteKu',
    version: '1.0.0',
    database: dbStatus,
    dbTime,
    latencyMs: Date.now() - startedAt,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  };

  const statusCode = healthy ? 200 : 503;

  if (req.query.format !== 'json' && req.accepts(['json', 'html']) === 'html') {
    return res.status(statusCode).render('health', {
      title: 'Status Kesehatan - NoteKu',
      health: payload,
      healthy,
    });
  }

  return res.status(statusCode).json(payload);
});

module.exports = router;
