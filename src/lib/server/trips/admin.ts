/**
 * Creating and managing trips. Admins only.
 *
 * Every handler calls `requireAdmin` itself: actions do not run a route's `load`, so a guard
 * there would leave `POST /admin/trips?/...` open to anyone signed in.
 */

import { fail, redirect, type Actions } from '@sveltejs/kit';
import { prisma } from '$lib/server/db';
import { requireAdmin } from '$lib/server/auth';
import { familyLabel } from '$lib/server/export/naming';
import { MAX_TRIP_DAYS, daysBetween, isIsoDate, tripDays } from '$lib/trips/dates';

export const PHOTOS_PER_DAY_MAX = 100;
const NAME_MAX = 120;

type TripFields = {
	name: string;
	startDate: string;
	endDate: string;
	photosPerDay: number | null;
};

/** Read and check the create/edit form. Returns the fields, or the reason they were refused. */
const readTripForm = (data: FormData): TripFields | { message: string } => {
	const name = data.get('name')?.toString().trim() ?? '';
	const startDate = data.get('startDate')?.toString() ?? '';
	const endDate = data.get('endDate')?.toString() ?? '';
	const targetRaw = data.get('photosPerDay')?.toString().trim() ?? '';

	if (name === '') return { message: 'Give the trip a name' };
	if (name.length > NAME_MAX) return { message: `Keep the name under ${NAME_MAX} characters` };
	if (!isIsoDate(startDate) || !isIsoDate(endDate)) return { message: 'Pick a start and an end date' };
	if (endDate < startDate) return { message: 'The trip has to end on or after the day it starts' };
	if (daysBetween(startDate, endDate) + 1 > MAX_TRIP_DAYS) {
		return { message: `A trip can be at most ${MAX_TRIP_DAYS} days` };
	}

	// Blank is a real choice: no target, so no day is ever marked done.
	let photosPerDay: number | null = null;
	if (targetRaw !== '') {
		const target = Number(targetRaw);
		if (!Number.isInteger(target) || target < 1 || target > PHOTOS_PER_DAY_MAX) {
			return { message: `The target has to be a whole number from 1 to ${PHOTOS_PER_DAY_MAX}, or blank` };
		}
		photosPerDay = target;
	}

	return { name, startDate, endDate, photosPerDay };
};

/** Every trip, for the admin list, with a photo count each. */
export const listTrips = async () => {
	const trips = await prisma.trip.findMany({
		orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
		select: {
			id: true,
			name: true,
			startDate: true,
			endDate: true,
			photosPerDay: true,
			published: true,
			locked: true,
			days: { select: { _count: { select: { images: true } } } }
		}
	});
	return trips.map(({ days, ...trip }) => ({
		...trip,
		count: days.reduce((sum, day) => sum + day._count.images, 0)
	}));
};

/**
 * One trip's tallies across every group, day by day. Like the admin dashboard, this reaches
 * across groups on purpose and must only be called behind `requireAdmin`.
 */
export const tripTallies = async (trip: { id: string; startDate: string; endDate: string }) => {
	const [images, families] = await Promise.all([
		prisma.image.findMany({
			where: { tripDay: { tripId: trip.id } },
			select: {
				tripDay: { select: { date: true } },
				uploadedBy: { select: { person: { select: { familyId: true } } } }
			}
		}),
		prisma.family.findMany({ select: { id: true, people: { select: { name: true } } } })
	]);
	const labels = new Map(families.map((family) => [family.id, familyLabel(family.people, family.id)]));

	const perDay = new Map<string, Map<string, number>>();
	for (const image of images) {
		const date = image.tripDay?.date ?? '';
		const family = image.uploadedBy.person.familyId;
		const day = perDay.get(date) ?? new Map<string, number>();
		day.set(family, (day.get(family) ?? 0) + 1);
		perDay.set(date, day);
	}

	return tripDays(trip.startDate, trip.endDate).map((date) => {
		const groups = [...(perDay.get(date) ?? new Map<string, number>()).entries()]
			.map(([id, count]) => ({ id, label: labels.get(id) ?? 'No group', count }))
			.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
		return { date, total: groups.reduce((sum, group) => sum + group.count, 0), groups };
	});
};

const tripId = (data: FormData) => data.get('trip')?.toString() ?? '';

/** A link to a printed book: http(s) only, since it becomes an `href`. Empty clears it. */
const readPhotobookUrl = (raw: string): string | null | { message: string } => {
	if (raw === '') return null;
	let parsed: URL;
	try {
		parsed = new URL(raw);
	} catch (e) {
		return { message: 'That is not a full web address' };
	}
	if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
		return { message: 'The link has to start with https://' };
	}
	return raw;
};

export const tripAdminActions = {
	createTrip: async ({ request, locals }) => {
		requireAdmin(locals.user);
		const fields = readTripForm(await request.formData());
		if ('message' in fields) return fail(400, { message: fields.message });

		const trip = await prisma.trip.create({ data: fields, select: { id: true } });
		redirect(303, `/admin/trips/${trip.id}`);
	},

	/**
	 * Change a trip's name, dates or target.
	 *
	 * Shortening a trip is refused while photos or captions sit on a day it would drop: those
	 * have to be moved or removed first, deliberately, rather than vanishing with the day.
	 * Lengthening is always fine, even while published -- it only adds empty days.
	 */
	updateTrip: async ({ request, locals }) => {
		requireAdmin(locals.user);
		const data = await request.formData();
		const id = tripId(data);
		const fields = readTripForm(data);
		if ('message' in fields) return fail(400, { message: fields.message });

		const existing = await prisma.trip.findUnique({ where: { id }, select: { id: true } });
		if (existing === null) return fail(404, { message: 'That trip no longer exists' });

		const outside = await prisma.tripDay.findMany({
			where: { tripId: id, OR: [{ date: { lt: fields.startDate } }, { date: { gt: fields.endDate } }] },
			select: { id: true, date: true, _count: { select: { images: true, captions: true } } }
		});
		const occupied = outside.filter((day) => day._count.images > 0 || day._count.captions > 0);
		if (occupied.length > 0) {
			const photos = occupied.reduce((sum, day) => sum + day._count.images, 0);
			const dates = occupied.map((day) => day.date).join(', ');
			return fail(409, {
				message:
					photos > 0
						? `${photos} ${photos === 1 ? 'photo is' : 'photos are'} on days the new dates leave out (${dates}). Move or delete them first.`
						: `Day captions were written for days the new dates leave out (${dates}). Clear them first.`
			});
		}

		await prisma.$transaction([
			prisma.tripDay.deleteMany({ where: { id: { in: outside.map((day) => day.id) } } }),
			prisma.trip.update({ where: { id }, data: fields })
		]);
		return { message: 'Saved' };
	},

	/** Delete a trip. Only an empty one: photos are never deleted as a side effect. */
	deleteTrip: async ({ request, locals }) => {
		requireAdmin(locals.user);
		const id = tripId(await request.formData());

		const count = await prisma.image.count({ where: { tripDay: { tripId: id } } });
		if (count > 0) {
			return fail(409, {
				message: `It still has ${count} ${count === 1 ? 'photo' : 'photos'}. Delete them first.`
			});
		}

		// Days and their captions go with it (cascade).
		await prisma.trip.deleteMany({ where: { id } });
		redirect(303, '/admin/trips');
	},

	/** Freeze a trip's photos without publishing it, or reopen them. As `setLocked` for a year. */
	setTripLocked: async ({ request, locals }) => {
		requireAdmin(locals.user);
		const data = await request.formData();
		const locked = data.get('locked') === 'true';
		const result = await prisma.trip.updateMany({ where: { id: tripId(data) }, data: { locked } });
		if (result.count === 0) return fail(404, { message: 'That trip no longer exists' });
		return { success: true, locked };
	},

	/**
	 * Put a trip on the Trips shelf, or take it off. Publishing freezes it and shows every
	 * group's photos to everyone; `publishedAt` is kept on unpublishing, as for a year.
	 */
	setTripPublished: async ({ request, locals }) => {
		requireAdmin(locals.user);
		const data = await request.formData();
		const id = tripId(data);
		const published = data.get('published') === 'true';

		const existing = await prisma.trip.findUnique({ where: { id }, select: { publishedAt: true } });
		if (existing === null) return fail(404, { message: 'That trip no longer exists' });

		await prisma.trip.update({
			where: { id },
			data: {
				published,
				publishedAt: published && existing.publishedAt === null ? new Date() : existing.publishedAt
			}
		});
		return { success: true, published };
	},

	/** The printed photo book link. Its own action, so it can be set while published. */
	setTripPhotobook: async ({ request, locals }) => {
		requireAdmin(locals.user);
		const data = await request.formData();
		const url = readPhotobookUrl(data.get('photobookUrl')?.toString().trim() ?? '');
		if (url !== null && typeof url === 'object') return fail(400, { message: url.message });

		const result = await prisma.trip.updateMany({ where: { id: tripId(data) }, data: { photobookUrl: url } });
		if (result.count === 0) return fail(404, { message: 'That trip no longer exists' });
		return { message: 'Saved' };
	}
} satisfies Actions<Record<string, string>>;
