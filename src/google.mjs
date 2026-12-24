// The practice described for search engines (schema.org), so they can show its hours, address and phone.
import { addDays, dayPlan, holiday, pragueNow, upcomingChanges, upcomingClosures, weekday } from '../public/assets/status.js';

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const spec = (x) => ({ '@type': 'OpeningHoursSpecification', ...x });
const CLOSED = ['00:00', '00:00']; // how Google writes "closed all day"

export function structuredData(d, site, now = new Date()) {
  const p = d.practice, today = pragueNow(now).iso;
  const special = (from, to, intervals) => (intervals.length ? intervals : [CLOSED])
    .map(([opens, closes]) => spec({ validFrom: from, validThrough: to, opens, closes }));
  const holidays = Array.from({ length: 365 }, (_, i) => addDays(today, i))
    .filter((iso) => holiday(iso) && dayPlan(d, iso).holiday && d.hours[weekday(iso)].length);

  return {
    '@context': 'https://schema.org',
    '@type': 'Dentist',
    '@id': `${site}/#ordinace`,
    name: `${p.name}, zubní ordinace`,
    url: `${site}/`,
    telephone: p.phone.replace(/[^\d+]/g, ''),
    ...(p.email && { email: p.email }),
    ...(p.ico && { identifier: { '@type': 'PropertyValue', propertyID: 'IČO', value: p.ico } }),
    image: d.photos.vchod ? `${site}/photos/${d.photos.vchod}` : `${site}/assets/nahled.png`,
    address: { '@type': 'PostalAddress', streetAddress: p.street, addressLocality: p.town, addressCountry: 'CZ' },
    openingHoursSpecification: d.hours.flatMap((slots, i) =>
      slots.map(([opens, closes]) => spec({ dayOfWeek: `https://schema.org/${WEEK[i]}`, opens, closes }))),
    specialOpeningHoursSpecification: [
      ...upcomingClosures(d, now).flatMap((c) => special(c.from, c.to, [])),
      ...upcomingChanges(d, now).flatMap((c) => special(c.date, c.date, c.intervals)),
      ...holidays.flatMap((iso) => special(iso, iso, [])),
    ],
  };
}
