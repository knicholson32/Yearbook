import { error } from '@sveltejs/kit';
import { getTrip, getTripSummary, lockReasonOf } from '$lib/server/trips';
import * as settings from '$lib/server/settings';
import { tripBookYear } from '$lib/trips/dates';

/** A trip's days, as one group sees them: the trip equivalent of the year's month grid. */
export const load = async ({ params, locals }) => {
  const trip = await getTrip(params.trip);
  if (trip === null) error(404, 'No such trip');

  const days = await getTripSummary(trip, locals.user);

  return {
    trip: {
      id: trip.id,
      name: trip.name,
      startDate: trip.startDate,
      endDate: trip.endDate,
      photosPerDay: trip.photosPerDay
    },
    /** The yearbook it sits in, for the way back. */
    bookYear: tripBookYear(trip.startDate, await settings.get('years.startOffset')),
    lockReason: lockReasonOf(trip),
    days,
    total: days.reduce((sum, day) => sum + day.count, 0)
  };
};
