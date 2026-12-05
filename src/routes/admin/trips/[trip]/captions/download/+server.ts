import { error } from '@sveltejs/kit';
import { requireAdmin } from '$lib/server/auth';
import { tripCaptions, tripCaptionsText } from '$lib/server/yearbook/captions';

/** One trip's day captions from every group, as a `.txt` download. */
export const GET = async ({ params, locals }) => {
  requireAdmin(locals.user);

  const trip = await tripCaptions(params.trip);
  if (trip === null) error(404, 'No such trip');

  // A BOM so Windows editors read the file as UTF-8 rather than mangling accents and emoji.
  const body = '﻿' + tripCaptionsText(trip);

  // The name is the admin's own text. Header values must be plain ASCII, so the readable
  // name goes in `filename*` (RFC 5987) and an ASCII-only copy in `filename` for old clients.
  const name = `Captions ${trip.name}.txt`.replace(/[\x00-\x1f\x7f"\\/:*?<>|]/g, '');
  // encodeURIComponent leaves ' ( ) * alone; RFC 5987 needs them escaped ("Grandma's 80th").
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  const ascii =
    name.replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').replace(/ \.txt$/, '.txt').trim() || 'Captions.txt';

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`,
      'Cache-Control': 'no-store'
    }
  });
};
