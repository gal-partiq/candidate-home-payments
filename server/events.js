import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const eventsPath = join(dirname(fileURLToPath(import.meta.url)), 'data', 'events.json');
const events = JSON.parse(readFileSync(eventsPath, 'utf8'));

function assertKnownFieldTypes(event) {
  for (const field of event.participantFields) {
    if (!['text', 'tel', 'email', 'date'].includes(field.type)) {
      throw {
        statusCode: 500,
        code: 'CONFIG_ERROR',
        message: `Unknown participant field type: ${field.type}`,
      };
    }
  }
}

for (const event of events) {
  assertKnownFieldTypes(event);
}

export function findEventBySlug(slug) {
  if (typeof slug !== 'string' || slug.length === 0) {
    return undefined;
  }

  return events.find((item) => item.slug === slug);
}

export function getEventBySlug(slug) {
  const event = findEventBySlug(slug);
  if (!event) {
    throw { statusCode: 404, code: 'NOT_FOUND', message: 'Event not found.' };
  }

  return event;
}

export function getPackage(event, packageId) {
  return event.packages.find((item) => item.id === packageId);
}
