/**
 * Changing when a yearbook starts.
 *
 * Months are stored as (book year, calendar month), so the same row means a different
 * calendar month under a different offset: with offset 0, `(2025, 12)` is December 2025; with
 * offset 1 it is December 2024. Changing the offset without moving anything would silently
 * re-date every photo in the months that change books.
 *
 * So the change moves those rows into the book their calendar month now belongs to. Photos and
 * group captions hang off the Month row, so they travel with it, and every photo keeps the
 * calendar month it was filed under.
 *
 * Refused when any book it would change is published or locked -- the same freeze every other
 * edit respects. Unpublish and unlock first, change the start, then put them back.
 */

import { prisma } from '$lib/server/db';
import { isCarriedOver } from '$lib/yearbook/calendar';
import * as settings from '$lib/server/settings';

export interface OffsetChange {
	/** Month rows that changed book. */
	moved: number;
	/** Books that gained or lost months. */
	years: number[];
}

export class FrozenYearsError extends Error {
	constructor(public years: number[]) {
		super(`Frozen years: ${years.join(', ')}`);
	}
}

/**
 * What changing from one offset to another would move, without moving it. Shared by the
 * action, which refuses before writing, and the change itself.
 */
const plan = async (from: number, to: number) => {
	// The months carried over under exactly one of the two offsets are the ones that change book.
	const affected = Array.from({ length: 12 }, (_, i) => i + 1).filter(
		(month) => isCarriedOver(month, from) !== isCarriedOver(month, to)
	);
	// Carried over under the new offset means the month joins the *next* book.
	const direction = to > from ? 1 : -1;

	const rows = await prisma.month.findMany({
		where: { month: { in: affected } },
		select: {
			id: true,
			yearId: true,
			month: true,
			_count: { select: { images: true, captions: true } }
		}
	});

	// Empty rows are only ever created on demand, so drop them rather than carrying them about.
	const empty = rows.filter((row) => row._count.images === 0 && row._count.captions === 0);
	const full = rows.filter((row) => row._count.images > 0 || row._count.captions > 0);

	const touched = new Set<number>();
	for (const row of full) {
		touched.add(row.yearId);
		touched.add(row.yearId + direction);
	}

	return { direction, empty, full, touched: [...touched].sort((a, b) => a - b) };
};

/**
 * Set `years.startOffset`, moving months between books so every photo keeps its date.
 *
 * @throws FrozenYearsError when a book that would change is published or locked
 */
export const changeYearOffset = async (to: number): Promise<OffsetChange> => {
	const from = await settings.get('years.startOffset');
	if (from === to) return { moved: 0, years: [] };

	const { direction, empty, full, touched } = await plan(from, to);

	const frozen = await prisma.year.findMany({
		where: { id: { in: touched }, OR: [{ published: true }, { locked: true }] },
		select: { id: true },
		orderBy: { id: 'asc' }
	});
	if (frozen.length > 0) throw new FrozenYearsError(frozen.map((year) => year.id));

	// Process in the direction of travel, so each row's destination has already been vacated
	// by the row that was there: moving forward, the latest book goes first.
	const ordered = [...full].sort((a, b) => (b.yearId - a.yearId) * direction);

	await prisma.$transaction(async (tx) => {
		await tx.month.deleteMany({ where: { id: { in: empty.map((row) => row.id) } } });

		for (const row of ordered) {
			const destination = row.yearId + direction;
			await tx.year.upsert({ where: { id: destination }, update: {}, create: { id: destination } });
			await tx.month.update({ where: { id: row.id }, data: { yearId: destination } });
		}

		await tx.settings.upsert({
			where: { setting: 'years.startOffset' },
			update: { value: `${to}` },
			create: { setting: 'years.startOffset', value: `${to}` }
		});
	});

	return { moved: full.length, years: touched };
};
