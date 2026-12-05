import { error } from '@sveltejs/kit';
import { requireAdmin } from '$lib/server/auth';
import { isValidYear } from '$lib/server/month';
import { captionsText, yearCaptions } from '$lib/server/yearbook/captions';

/** Every group's month captions for a year, as a `.txt` download. */
export const GET = async ({ params, locals }) => {
  requireAdmin(locals.user);

  const year = Number.parseInt(params.year, 10);
  if (!isValidYear(year)) error(404, 'No such year');

  // A BOM so Windows editors read the file as UTF-8 rather than mangling accents and emoji.
  const body = '﻿' + captionsText(await yearCaptions(year));

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="Captions ${year}.txt"`,
      'Cache-Control': 'no-store'
    }
  });
};
