import { publishedTrips } from '$lib/server/trips';
import { isAdmin } from '$lib/server/auth';
import * as settings from '$lib/server/settings';

/** The Trips shelf. Published trips only, every group's photos -- as the Years shelf. */
export const load = async ({ locals }) => ({
  trips: await publishedTrips(),
  familyName: await settings.get('general.familyName'),
  admin: isAdmin(locals.user)
});
