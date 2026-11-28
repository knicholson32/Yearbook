/**
 * Mapping between calendar months and yearbook months.
 *
 * A yearbook need not run January to December. With an offset of 1 the 2026 book runs
 * December 2025 to November 2026, so it can be handed out at Christmas. The offset is how
 * many months before January a book starts (0-11), set by an admin as `years.startOffset`.
 *
 * Storage keeps the **calendar** month number: December 2025 in the 2026 book is
 * `Month { yearId: 2026, month: 12 }`, and its URL is `/upload/2026/12`. So the offset decides
 * three things and nothing else:
 *
 * - which book a capture date belongs in (`bookYearOf`),
 * - the order months appear in (`bookMonths`, `bookPosition`),
 * - the calendar year written beside a month (`calendarYearOf`).
 *
 * Everything here is pure and shared by client and server, so a page and the action it posts
 * to cannot disagree about where a month lives.
 */

import { months as monthsShort, monthsFull } from '$lib/helpers';

export const OFFSET_MIN = 0;
export const OFFSET_MAX = 11;

/** A stored value that is not a whole number in range degrades to a calendar year. */
export const clampOffset = (offset: number): number =>
	Number.isInteger(offset) ? Math.min(OFFSET_MAX, Math.max(OFFSET_MIN, offset)) : 0;

/** Whether this calendar month is carried into the book from the previous calendar year. */
export const isCarriedOver = (month: number, offset: number): boolean => month > 12 - offset;

/** The book a calendar month belongs to. */
export const bookYearOf = (calendarYear: number, month: number, offset: number): number =>
	isCarriedOver(month, offset) ? calendarYear + 1 : calendarYear;

/** The calendar year a book's month falls in. */
export const calendarYearOf = (bookYear: number, month: number, offset: number): number =>
	isCarriedOver(month, offset) ? bookYear - 1 : bookYear;

/** Where a month sits in the book, 0-11. */
export const bookPosition = (month: number, offset: number): number => (month - 1 + offset) % 12;

/** The book's twelve calendar month numbers, in reading order. */
export const bookMonths = (offset: number): number[] =>
	Array.from({ length: 12 }, (_, i) => ((i - offset + 12) % 12) + 1);

/** Order two calendar month numbers by where they sit in the book. */
export const compareMonths = (a: number, b: number, offset: number): number =>
	bookPosition(a, offset) - bookPosition(b, offset);

/** The book a date belongs to, read in UTC the way capture dates are stored. */
export const bookYearOfDate = (date: Date, offset: number): number =>
	bookYearOf(date.getUTCFullYear(), date.getUTCMonth() + 1, offset);

/** The book a person is filling in right now, by their own clock. */
export const currentBookYear = (offset: number, now = new Date()): number =>
	bookYearOf(now.getFullYear(), now.getMonth() + 1, offset);

/**
 * Step a book's month by `delta` calendar months. Crossing the book's last month carries on
 * into the next book, so arrows walk the calendar seamlessly whatever the offset.
 */
export const stepMonth = (
	bookYear: number,
	month: number,
	delta: number,
	offset: number
): { year: number; month: number } => {
	const index = calendarYearOf(bookYear, month, offset) * 12 + (month - 1) + delta;
	const year = Math.floor(index / 12);
	const next = index - year * 12 + 1;
	return { year: bookYearOf(year, next, offset), month: next };
};

/** "December 2025" for month 12 of the 2026 book with an offset of 1. */
export const monthLabel = (bookYear: number, month: number, offset: number): string =>
	`${monthsFull[month - 1]} ${calendarYearOf(bookYear, month, offset)}`;

/**
 * The calendar year to print beside a month name inside a book's own listing, or null when
 * it is the book's year and saying so would only be noise.
 */
export const carriedYear = (bookYear: number, month: number, offset: number): number | null =>
	isCarriedOver(month, offset) ? bookYear - 1 : null;

/** "Dec 2025 - Nov 2026", or just "2026" for a calendar year. */
export const bookSpan = (bookYear: number, offset: number): string => {
	if (offset === 0) return `${bookYear}`;
	const first = 13 - offset;
	const last = 12 - offset;
	return `${monthsShort[first - 1]} ${bookYear - 1} – ${monthsShort[last - 1]} ${bookYear}`;
};
