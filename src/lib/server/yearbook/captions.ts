/**
 * Every group's month and trip day captions for one book, for the admin captions page and its
 * `.txt` download.
 *
 * Admin only. A group only ever sees its own captions; this reads all of them together, like
 * the admin month and day views do, so call it behind `requireAdmin` and nowhere else.
 *
 * A trip is included in the book its first day falls in (`tripBookYear`), the same rule that
 * puts its small book inside that year.
 */

import { prisma } from '$lib/server/db';
import { familyLabel } from '$lib/server/export/naming';
import * as settings from '$lib/server/settings';
import { bookSpan, compareMonths, monthLabel } from '$lib/yearbook/calendar';
import { dateRange, dayNumber, longDate, tripBookYear } from '$lib/trips/dates';

export interface GroupCaption {
	familyId: string;
	group: string;
	text: string;
	updatedAt: number;
	updatedBy: string | null;
}

export interface MonthCaptions {
	month: number;
	/** "December 2025" -- the calendar year, which differs from the book's for a carried month. */
	label: string;
	captions: GroupCaption[];
}

export interface DayCaptions {
	/** `YYYY-MM-DD`. */
	date: string;
	/** "Day 2 · Tuesday, July 7, 2026". */
	label: string;
	captions: GroupCaption[];
}

export interface TripCaptions {
	id: string;
	name: string;
	startDate: string;
	endDate: string;
	/** "July 6 – 12, 2026". */
	dates: string;
	/** Days with at least one non-empty caption, in date order. */
	days: DayCaptions[];
}

export interface YearCaptions {
	year: number;
	/** "2026", or "Dec 2025 – Nov 2026" for a book that does not start in January. */
	span: string;
	/** Months with at least one non-empty caption, in book order. */
	months: MonthCaptions[];
	/** Every trip in this book, captioned or not, in start-date order. */
	trips: TripCaptions[];
	/** Month and day captions together. */
	total: number;
}

interface CaptionRow {
	familyId: string;
	text: string;
	updatedAt: Date;
	updatedBy: string | null;
	family: { people: { name: string }[] };
}

const CAPTION_SELECT = {
	familyId: true,
	text: true,
	updatedAt: true,
	updatedBy: true,
	family: { select: { people: { select: { name: true } } } }
} as const;

/**
 * Group caption rows under a key, dropping blank ones -- clearing the textarea saves an empty
 * string rather than deleting the row. Each list is sorted by group so the page and the
 * download agree and stay stable between loads.
 */
const groupCaptions = <K>(rows: CaptionRow[], keyOf: (index: number) => K): Map<K, GroupCaption[]> => {
	const byKey = new Map<K, GroupCaption[]>();
	rows.forEach((row, index) => {
		const text = row.text.trim();
		if (text === '') return;
		const key = keyOf(index);
		const list = byKey.get(key) ?? [];
		list.push({
			familyId: row.familyId,
			group: familyLabel(row.family.people, row.familyId),
			text,
			updatedAt: row.updatedAt.getTime(),
			updatedBy: row.updatedBy
		});
		byKey.set(key, list);
	});
	for (const list of byKey.values()) list.sort((a, b) => a.group.localeCompare(b.group));
	return byKey;
};

interface TripRow {
	id: string;
	name: string;
	startDate: string;
	endDate: string;
}

/** "Day 7 · Friday, May 8, 2026". */
export const dayLabel = (date: string, startDate: string): string =>
	`Day ${dayNumber(date, startDate)} · ${longDate(date)}`;

/** The day captions of the given trips, in the order the trips were given. */
const captionsForTrips = async (trips: TripRow[]): Promise<TripCaptions[]> => {
	const dayRows = await prisma.tripDayCaption.findMany({
		where: { day: { tripId: { in: trips.map((trip) => trip.id) } } },
		select: { ...CAPTION_SELECT, day: { select: { tripId: true, date: true } } }
	});
	// Keyed by trip and date together; `|` cannot appear in either.
	const byDay = groupCaptions(dayRows, (i) => `${dayRows[i].day.tripId}|${dayRows[i].day.date}`);

	return trips.map((trip) => ({
		id: trip.id,
		name: trip.name,
		startDate: trip.startDate,
		endDate: trip.endDate,
		dates: dateRange(trip.startDate, trip.endDate),
		days: [...byDay.entries()]
			.filter(([key]) => key.startsWith(`${trip.id}|`))
			.map(([key, captions]) => {
				const date = key.slice(trip.id.length + 1);
				return { date, label: dayLabel(date, trip.startDate), captions };
			})
			// ISO dates sort correctly as strings.
			.sort((a, b) => a.date.localeCompare(b.date))
	}));
};

/** One trip's day captions, for the trip's own captions page. Null when there is no such trip. */
export const tripCaptions = async (id: string): Promise<(TripCaptions & { total: number }) | null> => {
	const trip = await prisma.trip.findUnique({
		where: { id },
		select: { id: true, name: true, startDate: true, endDate: true }
	});
	if (trip === null) return null;
	const [captions] = await captionsForTrips([trip]);
	return { ...captions, total: captions.days.reduce((sum, day) => sum + day.captions.length, 0) };
};

export const yearCaptions = async (year: number): Promise<YearCaptions> => {
	const offset = await settings.get('years.startOffset');

	const [monthRows, allTrips] = await Promise.all([
		prisma.monthCaption.findMany({
			where: { month: { yearId: year } },
			select: { ...CAPTION_SELECT, month: { select: { month: true } } }
		}),
		// Every trip, filtered below: which book a trip is in depends on the offset, which a
		// `where` on its date strings cannot express. A family has a handful of trips at most.
		prisma.trip.findMany({
			orderBy: [{ startDate: 'asc' }, { name: 'asc' }],
			select: { id: true, name: true, startDate: true, endDate: true }
		})
	]);

	const byMonth = groupCaptions(monthRows, (i) => monthRows[i].month.month);
	const months = [...byMonth.entries()]
		// Book order, so a December start lists December first.
		.sort(([a], [b]) => compareMonths(a, b, offset))
		.map(([month, captions]) => ({ month, label: monthLabel(year, month, offset), captions }));

	const inBook = allTrips.filter((trip) => tripBookYear(trip.startDate, offset) === year);
	const trips = await captionsForTrips(inBook);
	const count = (lists: { captions: GroupCaption[] }[]) =>
		lists.reduce((sum, entry) => sum + entry.captions.length, 0);

	return {
		year,
		span: bookSpan(year, offset),
		months,
		trips,
		total: count(months) + trips.reduce((sum, trip) => sum + count(trip.days), 0)
	};
};

/** Plain-text writer shared by both downloads. */
const textWriter = (title: string) => {
	const lines: string[] = [title, ''];
	const heading = (text: string, rule: string) => lines.push(text, rule.repeat(text.length), '');
	const entries = (captions: GroupCaption[]) => {
		for (const caption of captions) {
			lines.push(`${caption.group}:`);
			// Captions are free text; normalise whatever line endings they arrived with.
			lines.push(...caption.text.split(/\r\n|\r|\n/));
			lines.push('');
		}
	};
	// CRLF, so the file opens cleanly in Notepad as well as everywhere else.
	return { lines, heading, entries, done: () => lines.join('\r\n') };
};

/** A book's captions as plain text: months, then each captioned trip with its days. */
export const captionsText = (data: YearCaptions): string => {
	const out = textWriter(`Captions -- ${data.span}`);

	if (data.months.length === 0) out.lines.push('No month captions yet.', '');
	for (const month of data.months) {
		out.heading(month.label, '=');
		out.entries(month.captions);
	}

	// Trips without a single caption are left out of the file; the page still lists them.
	for (const trip of data.trips.filter((trip) => trip.days.length > 0)) {
		out.heading(`Trip: ${trip.name} (${trip.dates})`, '=');
		for (const day of trip.days) {
			out.heading(day.label, '-');
			out.entries(day.captions);
		}
	}

	return out.done();
};

/** One trip's day captions as plain text. */
export const tripCaptionsText = (trip: TripCaptions): string => {
	const out = textWriter(`Captions -- ${trip.name} (${trip.dates})`);
	if (trip.days.length === 0) out.lines.push('No day captions yet.');
	for (const day of trip.days) {
		out.heading(day.label, '=');
		out.entries(day.captions);
	}
	return out.done();
};
