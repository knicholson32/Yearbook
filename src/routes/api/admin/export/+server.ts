import { json, error } from '@sveltejs/kit';
import { requireAdmin } from '$lib/server/auth';
import { startExport, publicJob, type ExportScope } from '$lib/server/export';
import { isValidMonth, isValidYear } from '$lib/server/month';
import { getTrip, parseTripDay } from '$lib/server/trips';

/**
 * Begin an export. Returns the job straight away; the work runs in the background and the
 * caller polls `/api/admin/export/<id>`.
 */
export const POST = async ({ request, locals }) => {
  requireAdmin(locals.user);

  const body = await request.json().catch(() => null);
  if (body === null || typeof body !== 'object') error(400, 'Expected a JSON body');

  const { kind, year, month, familyId, tripId, date } = body as Record<string, unknown>;

  // Trips first: they carry a trip id and a day, not a year and a month.
  if (kind === 'trip' || kind === 'tripDay') {
    if (typeof tripId !== 'string' || tripId === '') error(400, 'Bad trip');
    let scope: ExportScope;
    if (kind === 'trip') {
      if ((await getTrip(tripId)) === null) error(404, 'No such trip');
      scope = { kind: 'trip', tripId };
    } else {
      if (typeof date !== 'string' || (await parseTripDay(tripId, date)) === null) error(400, 'Bad day');
      if (familyId !== undefined && (typeof familyId !== 'string' || familyId === '')) error(400, 'Bad group');
      scope = { kind: 'tripDay', tripId, date, ...(familyId === undefined ? {} : { familyId }) };
    }
    return json(publicJob(await startExport(scope)));
  }

  if (typeof year !== 'number' || !isValidYear(year)) error(400, 'Bad year');

  let scope: ExportScope;
  if (kind === 'year') {
    scope = { kind: 'year', year };
  } else if (kind === 'month' || kind === 'group') {
    if (typeof month !== 'number' || !isValidMonth(month)) error(400, 'Bad month');
    if (kind === 'month') scope = { kind: 'month', year, month };
    else {
      if (typeof familyId !== 'string' || familyId.length === 0) error(400, 'Bad group');
      scope = { kind: 'group', year, month, familyId };
    }
  } else {
    error(400, 'Bad scope');
  }

  const job = await startExport(scope);
  return json(publicJob(job));
};
