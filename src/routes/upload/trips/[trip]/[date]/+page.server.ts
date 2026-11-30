import { error, fail } from '@sveltejs/kit';
import { prisma } from '$lib/server/db';
import { firstName } from '$lib/helpers';
import { UPLOADER_SELECT, canManageImage, visibleImagesWhere } from '$lib/server/auth';
import { ensureTripDay, lockReasonOf, parseTripDay } from '$lib/server/trips';
import { tripPhotoActions } from '$lib/server/trips/photoActions';
import * as settings from '$lib/server/settings';
import { TRIP_LOCKED_MESSAGE, isTripLocked } from '$lib/server/yearbook/lock';
import { dayOfTimestamp, dayNumber } from '$lib/trips/dates';

/** One day of a trip, as one group sees it: the trip equivalent of a month page. */
export const load = async ({ params, locals }) => {
  const parsed = await parseTripDay(params.trip, params.date);
  if (parsed === null) error(404, 'No such day');
  const { trip, date } = parsed;

  const row = await prisma.tripDay.findUnique({
    where: { tripId_date: { tripId: trip.id, date } },
    include: {
      images: {
        where: visibleImagesWhere(locals.user),
        orderBy: [{ sort: 'asc' }, { date: 'asc' }],
        include: { includes: { select: { id: true, name: true } }, ...UPLOADER_SELECT }
      }
    }
  });

  // The group's own note about the day, never anyone else's -- as for a month.
  const familyId = locals.user?.person.familyId ?? null;
  const dayCaption =
    row === null || familyId === null
      ? null
      : await prisma.tripDayCaption.findUnique({
          where: { dayId_familyId: { dayId: row.id, familyId } }
        });

  const lockReason = lockReasonOf(trip);
  const locked = lockReason !== null;

  const [people, families] = await Promise.all([
    // Everyone, deliberately unscoped: see the month page.
    prisma.person.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    prisma.family.findMany({
      where: { id: locals.user?.person.familyId ?? '__nobody__' },
      include: { people: { select: { name: true } } }
    })
  ]);

  return {
    trip: {
      id: trip.id,
      name: trip.name,
      startDate: trip.startDate,
      endDate: trip.endDate,
      photosPerDay: trip.photosPerDay
    },
    date,
    number: dayNumber(date, trip.startDate),
    columns: await settings.get('upload.monthColumns'),
    locked,
    lockReason,
    caption: dayCaption?.text ?? '',
    captionUpdatedBy: dayCaption?.updatedBy ?? null,
    canCaption: familyId !== null && !locked,
    images: (row?.images ?? []).map((image) => {
      const taken = new Date(image.date * 1000);
      const capturedDay = dayOfTimestamp(image.date);
      return {
        id: image.id,
        caption: image.caption,
        sort: image.sort,
        date: image.date,
        hex: image.hex,
        width: image.width,
        height: image.height,
        canManage: !locked && canManageImage(locals.user, image.uploadedBy.person.familyId),
        includes: image.includes,
        latitude: image.latitude,
        longitude: image.longitude,
        altitude: image.altitude,
        make: image.make,
        model: image.model,
        lens: image.lens,
        isHDR: image.isHDR,
        capturedYear: taken.getUTCFullYear(),
        capturedMonth: taken.getUTCMonth() + 1,
        capturedDay,
        // The same warning as a month page, at the resolution of a day.
        misfiled: !image.dateWarningDismissed && capturedDay !== date
      };
    }),
    people,
    families: families.map((f) => ({
      id: f.id,
      label: f.people.map((p) => firstName(p.name)).join(', ') || 'Unnamed family'
    }))
  };
};

export const actions = {
  ...tripPhotoActions,

  saveCaption: async ({ request, locals, params }) => {
    const data = await request.formData();
    if (locals.user === null) return fail(401, { message: 'Not signed in' });

    const parsed = await parseTripDay(params.trip, params.date);
    if (parsed === null) return fail(404, { message: 'No such day' });
    if (await isTripLocked(parsed.trip.id)) return fail(423, { message: TRIP_LOCKED_MESSAGE });

    const text = data.get('caption')?.toString().trim() ?? '';
    if (text.length > 2000) return fail(400, { message: 'That caption is too long' });

    const familyId = locals.user.person.familyId;

    try {
      const dayId = await ensureTripDay(parsed.trip.id, parsed.date);
      if (text === '') {
        await prisma.tripDayCaption.deleteMany({ where: { dayId, familyId } });
      } else {
        await prisma.tripDayCaption.upsert({
          where: { dayId_familyId: { dayId, familyId } },
          update: { text, updatedBy: locals.user.person.name },
          create: { dayId, familyId, text, updatedBy: locals.user.person.name }
        });
      }
    } catch (e) {
      console.log('Error saving day caption', e);
      return fail(500, { message: 'Could not save that caption. See logs.' });
    }

    return { success: true };
  }
};
