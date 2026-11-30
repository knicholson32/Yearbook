import { error } from '@sveltejs/kit';
import { neighbouringTrips, publishedTripBook } from '$lib/server/trips';
import { isAdmin } from '$lib/server/auth';
import * as settings from '$lib/server/settings';
import { tripBookYear } from '$lib/trips/dates';

export const load = async ({ params, locals }) => {
  const book = await publishedTripBook(params.trip);
  // Null for an unpublished trip as well as a missing one, so an unfinished trip stays as
  // private as it was -- there is no separate check to forget.
  if (book === null) error(404, 'That trip album has not been published');

  return {
    ...book,
    ...(await neighbouringTrips(book)),
    bookYear: tripBookYear(book.startDate, await settings.get('years.startOffset')),
    admin: isAdmin(locals.user)
  };
};
