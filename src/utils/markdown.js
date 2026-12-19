const { marked } = require('marked');
const sanitizeHtml = require('sanitize-html');

const VALID_COLORS = ['default', 'amber', 'emerald', 'sky', 'violet', 'rose'];

marked.setOptions({
  gfm: true,
  breaks: true,
});

function renderMarkdown(markdownText = '') {
  const rawHtml = marked.parse(String(markdownText || ''));
  return sanitizeHtml(rawHtml, {
    allowedTags: [
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'p',
      'br',
      'hr',
      'ul',
      'ol',
      'li',
      'blockquote',
      'pre',
      'code',
      'strong',
      'em',
      'del',
      'a',
      'input',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      input: ['type', 'checked', 'disabled'],
      code: ['class'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', {
        target: '_blank',
        rel: 'noopener noreferrer',
      }),
      input: (tagName, attribs) => {
        if (attribs.type !== 'checkbox') {
          return { tagName: 'span', attribs: {} };
        }
        return {
          tagName: 'input',
          attribs: {
            type: 'checkbox',
            disabled: 'disabled',
            ...(attribs.checked !== undefined ? { checked: 'checked' } : {}),
          },
        };
      },
    },
  });
}

function parseTags(rawTags) {
  let list = [];
  if (Array.isArray(rawTags)) {
    list = rawTags;
  } else if (typeof rawTags === 'string') {
    list = rawTags.split(',');
  }

  const normalized = list
    .map((item) => String(item).trim().toLowerCase().replace(/^#/, ''))
    .filter((item) => item.length > 0 && item.length <= 30);

  return [...new Set(normalized)].slice(0, 10);
}

function validateColor(color) {
  const normalized = String(color || 'default').trim().toLowerCase();
  return VALID_COLORS.includes(normalized) ? normalized : 'default';
}

module.exports = {
  VALID_COLORS,
  renderMarkdown,
  parseTags,
  validateColor,
};
