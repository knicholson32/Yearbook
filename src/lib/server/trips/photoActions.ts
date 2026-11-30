/**
 * The photo dialog's actions on a trip day page.
 *
 * Everything that acts on a photo by id is shared with the month pages through
 * `commonPhotoActions`, so the authorization cannot drift between the two. What differs is
 * where a photo can move: within its trip, from day to day. A trip photo never moves into a
 * month or another trip from here -- a trip is its own album.
 */

import { fail, type Actions } from '@sveltejs/kit';
import { prisma } from '$lib/server/db';
import { authorize, commonPhotoActions } from '$lib/server/image/photoActions';
import { ensureTripDay, nextDaySort, parseTripDay } from '$lib/server/trips';
import { TRIP_LOCKED_MESSAGE, isTripLocked } from '$lib/server/yearbook/lock';
import { dayOfTimestamp, isIsoDate, isWithin } from '$lib/trips/dates';

/** The trip a photo is filed in, with its dates. */
const tripOfImage = (imageId: string) =>
	prisma.image
		.findUnique({
			where: { id: imageId },
			select: {
				date: true,
				tripDay: { select: { trip: { select: { id: true, startDate: true, endDate: true } } } }
			}
		})
		.then((image) => (image?.tripDay ? { date: image.date, trip: image.tripDay.trip } : null));

/** Put a photo on a day of its own trip, appended to the end. */
const fileOnDay = async (imageId: string, tripId: string, date: string) => {
	const tripDayId = await ensureTripDay(tripId, date);
	await prisma.image.update({
		where: { id: imageId },
		data: { tripDayId, monthId: null, pendingForId: null, sort: await nextDaySort(tripDayId) }
	});
};

export const tripPhotoActions = {
	...commonPhotoActions,

	/** Swap a photo's position with its neighbour on the day. */
	move: async ({ request, locals, params }) => {
		if (locals.user === null) return fail(401, { message: 'Not signed in' });
		const parsed = await parseTripDay(params.trip, params.date);
		if (parsed === null) return fail(404, { message: 'No such day' });

		const data = await request.formData();
		const id = data.get('id')?.toString();
		const direction = data.get('direction')?.toString();
		if (id === undefined || id === '') return fail(400, { message: 'Missing photo id' });
		if (direction !== 'up' && direction !== 'down') return fail(400, { message: 'Bad direction' });

		if (await isTripLocked(parsed.trip.id)) return fail(423, { message: TRIP_LOCKED_MESSAGE });

		const siblings = await prisma.image.findMany({
			where: { tripDay: { tripId: parsed.trip.id, date: parsed.date } },
			orderBy: [{ sort: 'asc' }, { date: 'asc' }],
			select: { id: true }
		});

		const index = siblings.findIndex((s) => s.id === id);
		const target = direction === 'up' ? index - 1 : index + 1;
		if (index === -1 || target < 0 || target >= siblings.length) return { success: true };

		const reordered = [...siblings];
		[reordered[index], reordered[target]] = [reordered[target], reordered[index]];

		try {
			await prisma.$transaction(
				reordered.map((image, i) => prisma.image.update({ where: { id: image.id }, data: { sort: i } }))
			);
		} catch (e) {
			console.log('Error reordering trip photos', e);
			return fail(500, { message: 'Could not reorder. See logs.' });
		}
		return { success: true };
	},

	/** Move one photo to another day of the same trip. */
	moveToDay: async ({ request, locals }) => {
		const data = await request.formData();
		const id = data.get('id')?.toString();
		const date = data.get('date')?.toString() ?? '';
		if (id === undefined || id === '') return fail(400, { message: 'Missing photo id' });

		const { error: denied } = await authorize(locals, id);
		if (denied !== null) return denied;

		const filed = await tripOfImage(id);
		if (filed === null) return fail(400, { message: 'That photo is not in a trip' });
		if (!isIsoDate(date) || !isWithin(date, filed.trip.startDate, filed.trip.endDate)) {
			return fail(400, { message: 'That day is not part of this trip' });
		}

		try {
			await fileOnDay(id, filed.trip.id, date);
		} catch (e) {
			console.log('Error moving trip photo', e);
			return fail(500, { message: 'Could not move that photo. See logs.' });
		}
		return { success: true, trip: filed.trip.id, date };
	},

	/** Move a photo to the day it was taken, when that day is part of the trip. */
	refileDay: async ({ request, locals }) => {
		const data = await request.formData();
		const id = data.get('id')?.toString();
		if (id === undefined || id === '') return fail(400, { message: 'Missing photo id' });

		const { error: denied } = await authorize(locals, id);
		if (denied !== null) return denied;

		const filed = await tripOfImage(id);
		if (filed === null) return fail(400, { message: 'That photo is not in a trip' });
		const date = dayOfTimestamp(filed.date);
		if (!isWithin(date, filed.trip.startDate, filed.trip.endDate)) {
			return fail(400, { message: 'It was taken outside this trip, so there is no day to move it to' });
		}

		try {
			await fileOnDay(id, filed.trip.id, date);
		} catch (e) {
			console.log('Error refiling trip photo', e);
			return fail(500, { message: 'Could not move that photo. See logs.' });
		}
		return { success: true, trip: filed.trip.id, date };
	}
} satisfies Actions<{ trip: string; date: string }>;
