import { redirect } from '@sveltejs/kit';
import { getKnownYears, getPendingCount, getYearSummary, isValidYear } from '$lib/server/month';
import * as settings from '$lib/server/settings';
import { yearLockReason } from '$lib/server/yearbook/lock';
import { currentBookYear } from '$lib/yearbook/calendar';
import { tripsForYear } from '$lib/server/trips';

export const load = async ({ url, locals }) => {
  // The book being filled in now, which runs ahead of the calendar once a December start
  // reaches December.
  const offset = await settings.get('years.startOffset');
  const currentYear = currentBookYear(offset);

  // `?year=` drives the switcher so a given year stays shareable and survives a reload.
  const requested = Number.parseInt(url.searchParams.get('year') ?? '', 10);
  const year = isValidYear(requested) ? requested : currentYear;

  const [months, knownYears, pending, photosPerMonth, lockReason, trips] = await Promise.all([
    getYearSummary(year, locals.user, offset),
    getKnownYears(locals.user),
    getPendingCount(year, locals.user),
    settings.get('upload.photosPerMonth'),
    yearLockReason(year),
    // Every trip in this book, published or not: this is where a group adds photos to one.
    // Covers show the group's own photos, like the month cards.
    tripsForYear(year, offset, { publishedOnly: false, user: locals.user })
  ]);

  // Always offer the year in view and the current year, even before either has any photos.
  const years = Array.from(new Set([...knownYears, currentYear, year])).sort((a, b) => a - b);

  return {
    year,
    years,
    months,
    pending,
    /** The admin's target per group per month. A month with exactly that many is marked done. */
    photosPerMonth,
    lockReason,
    trips,
    total: months.reduce((sum, m) => sum + m.count, 0)
  };
};
