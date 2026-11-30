/**
 * Trip albums: a run of days with its own book.
 *
 * The upload side mirrors the month pages -- each day is a page a group fills with its own
 * photos, scoped by `visibleImagesWhere` -- and the published side mirrors the yearbook,
 * where a published trip shows every group's photos to everyone. The two halves are kept
 * apart below the same way they are for years: the published readers never spread in the
 * group scope, and they return nothing for a trip that is not published.
 */

import { prisma } from '$lib/server/db';
import { visibleImagesWhere, type SessionUser } from '$lib/server/auth';
import { embedCover } from '$lib/server/yearbook';
import { coverPhotos, planMonth, type LayoutPhoto } from '$lib/yearbook/layout';
import { dayNumber, isIsoDate, isWithin, tripBookYear, tripDays } from '$lib/trips/dates';

/** The trip fields every page needs. */
export const TRIP_SELECT = {
	id: true,
	name: true,
	startDate: true,
	endDate: true,
	photosPerDay: true,
	published: true,
	locked: true,
	publishedAt: true,
	photobookUrl: true
} as const;

export const getTrip = (id: string) =>
	prisma.trip.findUnique({ where: { id }, select: TRIP_SELECT });

export type TripRow = NonNullable<Awaited<ReturnType<typeof getTrip>>>;

/** The lock state a page shows: published wins over locked, as for years. */
export const lockReasonOf = (trip: { published: boolean; locked: boolean }) =>
	trip.published ? ('published' as const) : trip.locked ? ('locked' as const) : null;

/**
 * Resolve `[trip]/[date]` route params.
 * @returns the trip and the day, or null when either does not exist or the day is outside it
 */
export const parseTripDay = async (tripId: string, date: string) => {
	if (!isIsoDate(date)) return null;
	const trip = await getTrip(tripId);
	if (trip === null || !isWithin(date, trip.startDate, trip.endDate)) return null;
	return { trip, date };
};

/** Get a day's row, creating it on demand like `ensureMonth`. */
export const ensureTripDay = async (tripId: string, date: string): Promise<string> => {
	const row = await prisma.tripDay.upsert({
		where: { tripId_date: { tripId, date } },
		update: {},
		create: { tripId, date }
	});
	return row.id;
};

/** The sort value that appends a photo to the end of a day. */
export const nextDaySort = async (tripDayId: string): Promise<number> => {
	const last = await prisma.image.findFirst({
		where: { tripDayId },
		orderBy: { sort: 'desc' },
		select: { sort: true }
	});
	return (last?.sort ?? -1) + 1;
};

/** Whether any trip exists at all, which is what puts the Trips tab in the menu. */
export const anyTrips = async (): Promise<boolean> => (await prisma.trip.count()) > 0;

/** Evenly spaced picks, so four covers span the whole trip rather than its first morning. */
const sample = <T>(items: T[], wanted: number): T[] => {
	if (items.length <= wanted) return items;
	const step = items.length / wanted;
	return Array.from({ length: wanted }, (_, i) => items[Math.floor(i * step)]);
};

/**
 * Photo count, covers and faces for each day of a trip, as one group sees it.
 * The day-by-day equivalent of `getYearSummary`.
 */
export const getTripSummary = async (trip: TripRow, user: SessionUser | null) => {
	const rows = await prisma.tripDay.findMany({
		where: { tripId: trip.id },
		include: {
			images: {
				where: visibleImagesWhere(user),
				orderBy: [{ sort: 'asc' }, { date: 'asc' }],
				select: {
					id: true,
					hex: true,
					updatedAt: true,
					includes: { select: { id: true, name: true, imageId: true } }
				}
			}
		}
	});
	const byDate = new Map(rows.map((row) => [row.date, row]));

	return tripDays(trip.startDate, trip.endDate).map((date) => {
		const images = byDate.get(date)?.images ?? [];
		const people = new Map<string, { id: string; name: string; imageId: string | null }>();
		for (const image of images) {
			for (const person of image.includes) if (!people.has(person.id)) people.set(person.id, person);
		}
		return {
			date,
			number: dayNumber(date, trip.startDate),
			count: images.length,
			coverHex: images[0]?.hex ?? null,
			covers: sample(images, 4).map((image) => ({ id: image.id, version: image.updatedAt.getTime() })),
			people: [...people.values()].sort((a, b) => a.name.localeCompare(b.name))
		};
	});
};

/** Cover thumbnails as `data:` URIs, falling back to a normal URL for an unreadable blob. */
const embeddedSources = async (ids: string[]): Promise<Map<string, string>> => {
	if (ids.length === 0) return new Map();
	const thumbs = await prisma.image.findMany({
		where: { id: { in: ids } },
		select: { id: true, i256: true, updatedAt: true }
	});
	return new Map(
		await Promise.all(
			thumbs.map(async (thumb) => {
				try {
					return [thumb.id, await embedCover(thumb.id, thumb.updatedAt, thumb.i256)] as const;
				} catch (e) {
					return [thumb.id, `/api/image/${thumb.id}/256`] as const;
				}
			})
		)
	);
};

const PHOTO_SELECT = {
	id: true,
	caption: true,
	hex: true,
	width: true,
	height: true,
	date: true
} as const;

/** Every photo in these trips, in reading order: day, then the manual order within it. */
const tripPhotos = (tripIds: string[], scope: object) =>
	prisma.image.findMany({
		where: { tripDay: { tripId: { in: tripIds } }, ...scope },
		orderBy: [{ tripDay: { date: 'asc' } }, { sort: 'asc' }, { date: 'asc' }],
		select: { ...PHOTO_SELECT, tripDay: { select: { tripId: true, date: true } } }
	});

/**
 * Trips as small books: covers, counts and a palette, embedded like the yearbook shelf so
 * they paint complete.
 *
 * @param where which trips
 * @param scope photo scope: `visibleImagesWhere(user)` on the upload side, `{}` for published
 */
const tripBooks = async (
	trips: Pick<TripRow, 'id' | 'name' | 'startDate' | 'endDate' | 'published' | 'locked' | 'publishedAt' | 'photobookUrl'>[],
	scope: object
) => {
	const photos = await tripPhotos(
		trips.map((trip) => trip.id),
		scope
	);
	const own = new Map(
		trips.map((trip) => [trip.id, photos.filter((photo) => photo.tripDay?.tripId === trip.id)])
	);
	const covers = new Map(trips.map((trip) => [trip.id, coverPhotos(own.get(trip.id) ?? [], 4)]));
	const sources = await embeddedSources([...covers.values()].flat().map((photo) => photo.id));

	return trips.map((trip) => ({
		id: trip.id,
		name: trip.name,
		startDate: trip.startDate,
		endDate: trip.endDate,
		published: trip.published,
		locked: trip.locked,
		publishedAt: trip.publishedAt?.getTime() ?? null,
		photobookUrl: trip.photobookUrl,
		count: own.get(trip.id)?.length ?? 0,
		cover: (covers.get(trip.id) ?? []).map((photo) => ({
			id: photo.id,
			hex: photo.hex,
			src: sources.get(photo.id) ?? `/api/image/${photo.id}/256`
		})),
		palette: (own.get(trip.id) ?? []).slice(0, 6).map((photo) => photo.hex)
	}));
};

export type TripBook = Awaited<ReturnType<typeof tripBooks>>[number];

/**
 * Trips belonging to a yearbook, for the small books on its pages. A trip belongs to the book
 * its first day falls in. Trips are few, so they are filtered here rather than in SQL, which
 * would have to repeat the offset arithmetic.
 *
 * @param publishedOnly true for the published yearbook (every group's photos); false for the
 *   upload page, where `user` scopes the covers to their own group
 */
export const tripsForYear = async (
	year: number,
	offset: number,
	options: { publishedOnly: true } | { publishedOnly: false; user: SessionUser | null }
) => {
	const trips = await prisma.trip.findMany({
		where: options.publishedOnly ? { published: true } : {},
		orderBy: { startDate: 'asc' },
		select: TRIP_SELECT
	});
	const inYear = trips.filter((trip) => tripBookYear(trip.startDate, offset) === year);
	return tripBooks(inYear, options.publishedOnly ? {} : visibleImagesWhere(options.user));
};

/** The Trips shelf: published trips, most recent first. Unscoped, like the yearbook shelf. */
export const publishedTrips = async () =>
	tripBooks(
		await prisma.trip.findMany({
			where: { published: true },
			orderBy: { startDate: 'desc' },
			select: TRIP_SELECT
		}),
		{}
	);

/**
 * One trip's book, laid out a day at a time.
 *
 * @returns null when the trip does not exist or is not published, so the route 404s without
 *   a second check -- as `publishedYearbook` does
 */
export const publishedTripBook = async (id: string) => {
	const trip = await getTrip(id);
	if (trip === null || !trip.published) return null;

	const photos: (LayoutPhoto & { tripDay: { date: string } | null })[] = await tripPhotos([trip.id], {});

	const byDay = new Map<string, LayoutPhoto[]>();
	for (const photo of photos) {
		const day = photo.tripDay?.date ?? '';
		byDay.set(day, [...(byDay.get(day) ?? []), photo]);
	}

	// `planMonth` lays out any run of photos; the "month" it is keyed by is the day number.
	const days = [...byDay.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([date, dayPhotos]) => ({ date, ...planMonth(dayNumber(date, trip.startDate), dayPhotos) }));

	return {
		id: trip.id,
		name: trip.name,
		startDate: trip.startDate,
		endDate: trip.endDate,
		publishedAt: trip.publishedAt?.getTime() ?? null,
		total: photos.length,
		days,
		cover: coverPhotos(photos, 6).map((photo) => ({
			id: photo.id,
			hex: photo.hex,
			width: photo.width,
			height: photo.height
		})),
		palette: photos.slice(0, 8).map((photo) => photo.hex)
	};
};

/** Published trips either side of this one by date, for moving between albums. */
export const neighbouringTrips = async (trip: { id: string; startDate: string }) => {
	const published = await prisma.trip.findMany({
		where: { published: true },
		orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }],
		select: { id: true, name: true }
	});
	const index = published.findIndex((row) => row.id === trip.id);
	return {
		previous: index > 0 ? published[index - 1] : null,
		next: index >= 0 && index < published.length - 1 ? published[index + 1] : null
	};
};
