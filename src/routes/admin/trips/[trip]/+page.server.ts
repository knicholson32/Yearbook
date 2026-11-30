import { error } from '@sveltejs/kit';
import { requireAdmin } from '$lib/server/auth';
import { getTrip } from '$lib/server/trips';
import { tripAdminActions, tripTallies } from '$lib/server/trips/admin';
import * as settings from '$lib/server/settings';
import { tripBookYear } from '$lib/trips/dates';

export const load = async ({ params, locals }) => {
  requireAdmin(locals.user);
  const trip = await getTrip(params.trip);
  if (trip === null) error(404, 'No such trip');

  const days = await tripTallies(trip);
  return {
    trip: { ...trip, publishedAt: trip.publishedAt?.getTime() ?? null },
    bookYear: tripBookYear(trip.startDate, await settings.get('years.startOffset')),
    days,
    total: days.reduce((sum, day) => sum + day.total, 0)
  };
};

// Each handler checks `requireAdmin` itself; the load above does not cover actions.
export const actions = {
  updateTrip: tripAdminActions.updateTrip,
  deleteTrip: tripAdminActions.deleteTrip,
  setTripLocked: tripAdminActions.setTripLocked,
  setTripPublished: tripAdminActions.setTripPublished,
  setTripPhotobook: tripAdminActions.setTripPhotobook
};
