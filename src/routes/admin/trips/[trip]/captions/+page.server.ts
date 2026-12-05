import { error } from '@sveltejs/kit';
import { requireAdmin } from '$lib/server/auth';
import { dayLabel, tripCaptions } from '$lib/server/yearbook/captions';
import { tripDays } from '$lib/trips/dates';

export const load = async ({ params, locals }) => {
  requireAdmin(locals.user);

  const trip = await tripCaptions(params.trip);
  if (trip === null) error(404, 'No such trip');

  return {
    trip,
    // Every day of the trip, captioned or not, so a gap is visible at a glance.
    days: tripDays(trip.startDate, trip.endDate).map((date) => ({
      date,
      label: dayLabel(date, trip.startDate),
      captions: trip.days.find((day) => day.date === date)?.captions ?? []
    }))
  };
};
