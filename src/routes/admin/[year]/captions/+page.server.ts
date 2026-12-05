import { error } from '@sveltejs/kit';
import { requireAdmin } from '$lib/server/auth';
import { isValidYear } from '$lib/server/month';
import { yearCaptions } from '$lib/server/yearbook/captions';

export const load = async ({ params, locals }) => {
  requireAdmin(locals.user);

  const year = Number.parseInt(params.year, 10);
  if (!isValidYear(year)) error(404, 'No such year');

  return { captions: await yearCaptions(year) };
};
