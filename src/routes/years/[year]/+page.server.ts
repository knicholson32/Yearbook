import { error } from '@sveltejs/kit';
import { neighbouringYears, publishedYearbook } from '$lib/server/yearbook';
import { isAdmin } from '$lib/server/auth';
import { tripsForYear } from '$lib/server/trips';
import * as settings from '$lib/server/settings';

export const load = async ({ params, locals }) => {
  const year = Number(params.year);
  if (!Number.isInteger(year)) error(404, 'No such yearbook');

  const book = await publishedYearbook(year);
  // `publishedYearbook` returns null for an unpublished year, so an unfinished one stays
  // as private as it was: there is no separate check to forget here.
  if (book === null) error(404, 'That yearbook has not been published');

  return {
    ...book,
    ...(await neighbouringYears(year)),
    // Published trips only: an unpublished one is as private here as anywhere else.
    trips: await tripsForYear(year, await settings.get('years.startOffset'), { publishedOnly: true }),
    admin: isAdmin(locals.user)
  };
};
