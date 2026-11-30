import { redirect } from '@sveltejs/kit';
import { buildInfo } from '$lib/server/build';
import * as settings from '$lib/server/settings';
import { anyTrips } from '$lib/server/trips';

export const load = async ({ locals, url }) => {
  const { user, email } = locals;

  if (!url.pathname.startsWith('/new-user') && user === null) redirect(307, '/new-user');

  return {
    user,
    email,
    // Constant for the life of the process; shown in the About dialog.
    build: buildInfo,
    /**
     * Months before January each yearbook starts. Every page that names, orders or steps
     * through months needs it, so it travels with the layout rather than each page's load.
     */
    yearOffset: await settings.get('years.startOffset'),
    /** Whether to offer the Trips tab: only once an admin has created a trip. */
    hasTrips: user === null ? false : await anyTrips()
  };
};
