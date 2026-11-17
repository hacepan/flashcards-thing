// Shared parsing of subject JSON files (used by the DB layer, the import CLI
// and the static site build). Has no database dependency.
const path = require('path');

// Build a subject object + raw cards from parsed JSON
function subjectFromJSON(data, filePath) {
  const fallbackId = path.basename(filePath, '.json').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  const cards = Array.isArray(data) ? data : (data.cards || []);
  const subject = {
    id: (data && data.id) || fallbackId,
    title: (data && data.title) || fallbackId.replace(/[-_]+/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
    category: (data && data.category) || 'General',
    description: (data && data.description) || `Mazo importado (${cards.length} tarjetas)`,
    icon: (data && data.icon) || '',
    color: (data && data.color) || '#4f46e5'
  };
  return { subject, cards };
}

module.exports = { subjectFromJSON };
