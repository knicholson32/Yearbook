/**
 * Trip days, as wall-calendar dates.
 *
 * A trip day is a `YYYY-MM-DD` string, never a timestamp. Photo capture times are stored the
 * same way the month pages read them -- seconds whose *UTC* fields are the camera's local
 * time -- so the day a photo belongs to is simply the UTC date of its timestamp, with no time
 * zone in sight. Everything here is pure and runs on both sides.
 */

import { bookYearOf } from '$lib/yearbook/calendar';

/** Long enough for any real trip, short enough that a typo in the year cannot make 400 days. */
export const MAX_TRIP_DAYS = 60;

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Whether `value` is a real calendar date written `YYYY-MM-DD`. */
export const isIsoDate = (value: string): boolean => {
	const m = ISO.exec(value);
	if (m === null) return false;
	const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
	// Round-tripping catches 2026-02-30, which Date.UTC would quietly roll into March.
	return toIso(date) === value;
};

const toIso = (date: Date): string => date.toISOString().slice(0, 10);

const parse = (iso: string): Date => new Date(`${iso}T00:00:00Z`);

/** The day a photo was taken, from its stored capture time in seconds. */
export const dayOfTimestamp = (seconds: number): string => toIso(new Date(seconds * 1000));

/** `iso` moved by `delta` days. */
export const addDays = (iso: string, delta: number): string => {
	const date = parse(iso);
	date.setUTCDate(date.getUTCDate() + delta);
	return toIso(date);
};

/** Whole days from `a` to `b`; positive when `b` is later. */
export const daysBetween = (a: string, b: string): number =>
	Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000);

/** Every day of a trip, first to last, inclusive. */
export const tripDays = (start: string, end: string): string[] => {
	const count = daysBetween(start, end) + 1;
	if (count < 1) return [];
	return Array.from({ length: Math.min(count, MAX_TRIP_DAYS) }, (_, i) => addDays(start, i));
};

/** Whether `day` falls within the trip, ends included. */
export const isWithin = (day: string, start: string, end: string): boolean =>
	day >= start && day <= end;

/** 1-based position of a day in the trip: the first day is Day 1. */
export const dayNumber = (day: string, start: string): number => daysBetween(start, day) + 1;

/**
 * The yearbook a trip belongs to: the one its first day falls in. With books starting in
 * December, a trip over New Year that starts on 28 December belongs to the next year's book.
 */
export const tripBookYear = (start: string, offset: number): number => {
	const date = parse(start);
	return bookYearOf(date.getUTCFullYear(), date.getUTCMonth() + 1, offset);
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
	'January', 'February', 'March', 'April', 'May', 'June',
	'July', 'August', 'September', 'October', 'November', 'December'
];

/** "Tuesday" */
export const weekday = (day: string): string => WEEKDAYS[parse(day).getUTCDay()];

/** "June 3" */
export const monthDay = (day: string): string => {
	const date = parse(day);
	return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
};

/** "Tuesday, June 3, 2026" */
export const longDate = (day: string): string => `${weekday(day)}, ${monthDay(day)}, ${parse(day).getUTCFullYear()}`;

/** "Jun 3" */
export const shortDate = (day: string): string => {
	const date = parse(day);
	return `${MONTHS[date.getUTCMonth()].slice(0, 3)} ${date.getUTCDate()}`;
};

/**
 * The trip's dates, as compactly as they read naturally: "June 3 – 9, 2026",
 * "June 28 – July 4, 2026", "December 28, 2025 – January 3, 2026", or one date for a day trip.
 */
export const dateRange = (start: string, end: string): string => {
	const a = parse(start);
	const b = parse(end);
	const ay = a.getUTCFullYear();
	const by = b.getUTCFullYear();
	if (start === end) return `${monthDay(start)}, ${ay}`;
	if (ay !== by) return `${monthDay(start)}, ${ay} – ${monthDay(end)}, ${by}`;
	if (a.getUTCMonth() === b.getUTCMonth()) return `${monthDay(start)} – ${b.getUTCDate()}, ${ay}`;
	return `${monthDay(start)} – ${monthDay(end)}, ${ay}`;
};
