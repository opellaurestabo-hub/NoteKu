const test = require('node:test');
const assert = require('node:assert/strict');
const { renderMarkdown, parseTags, validateColor } = require('../src/utils/markdown');
const { signAuthToken } = require('../src/middleware/auth');

test('renderMarkdown sanitizes dangerous scripts and renders markdown', () => {
  const md = '# Judul\n\n**Tebal** dan <script>alert("xss")</script>';
  const html = renderMarkdown(md);
  assert.match(html, /<h1>Judul<\/h1>/);
  assert.match(html, /<strong>Tebal<\/strong>/);
  assert.doesNotMatch(html, /<script>/i);
});

test('parseTags normalizes, deduplicates, and caps tags', () => {
  const tags = parseTags('Docker, #UAS, docker,  PostgreSQL , ');
  assert.deepEqual(tags, ['docker', 'uas', 'postgresql']);
});

test('validateColor falls back to default for unsupported colors', () => {
  assert.equal(validateColor('sky'), 'sky');
  assert.equal(validateColor('SKY'), 'sky');
  assert.equal(validateColor('neon-pink'), 'default');
});

test('signAuthToken returns a valid 3-segment JWT string', () => {
  process.env.JWT_SECRET = 'test_secret_minimal_untuk_unit_test_12345';
  const token = signAuthToken({ id: 1, name: 'Demo', email: 'demo@noteku.id' });
  assert.equal(token.split('.').length, 3);
});
