import { requireAdmin } from '$lib/server/auth';
import { listTrips, tripAdminActions } from '$lib/server/trips/admin';
import * as settings from '$lib/server/settings';

export const load = async ({ locals }) => {
  requireAdmin(locals.user);
  return { trips: await listTrips(), offset: await settings.get('years.startOffset') };
};

// Each handler checks `requireAdmin` itself; the load above does not cover actions.
export const actions = { createTrip: tripAdminActions.createTrip };
