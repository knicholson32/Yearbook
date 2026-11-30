import type { RequestEvent } from '@sveltejs/kit';
import { error } from '@sveltejs/kit';
import { requireAdmin, canManageImage } from '$lib/server/auth';
import { familyLabel } from '$lib/server/export/naming';
import { prisma } from '$lib/server/db';
import { lockReasonOf, parseTripDay } from '$lib/server/trips';
import { tripPhotoActions } from '$lib/server/trips/photoActions';
import { dayNumber, dayOfTimestamp } from '$lib/trips/dates';

/**
 * One day of a trip across every group: the trip equivalent of `/admin/[year]/[month]`.
 *
 * Unscoped on purpose, like the month view. The group's own day page still uses
 * `visibleImagesWhere`; this is the admin's view across families.
 */
export const load = async ({ params, locals }) => {
  const user = requireAdmin(locals.user);

  const parsed = await parseTripDay(params.trip, params.date);
  if (parsed === null) error(404, 'No such day');
  const { trip, date } = parsed;

  const lockReason = lockReasonOf(trip);
  const locked = lockReason !== null;

  const images = await prisma.image.findMany({
    where: { tripDay: { tripId: trip.id, date } },
    orderBy: [{ sort: 'asc' }, { date: 'asc' }],
    select: {
      id: true,
      caption: true,
      date: true,
      hex: true,
      isHDR: true,
      width: true,
      height: true,
      latitude: true,
      longitude: true,
      altitude: true,
      make: true,
      model: true,
      lens: true,
      dateWarningDismissed: true,
      includes: { select: { id: true, name: true, imageId: true, profileImage: { select: { updatedAt: true } } } },
      uploadedBy: {
        select: {
          id: true,
          gravatarHash: true,
          person: {
            select: {
              id: true,
              name: true,
              imageId: true,
              profileImage: { select: { updatedAt: true } },
              family: { select: { id: true, people: { select: { name: true } } } }
            }
          }
        }
      }
    }
  });

  const [people, familyRows, captions] = await Promise.all([
    prisma.person.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    prisma.family.findMany({ select: { id: true, people: { select: { name: true } } } }),
    // Every group's note about the day, read together only here, as on the month view.
    prisma.tripDayCaption.findMany({
      where: { day: { tripId: trip.id, date } },
      select: {
        familyId: true,
        text: true,
        updatedAt: true,
        updatedBy: true,
        family: { select: { id: true, people: { select: { name: true } } } }
      }
    })
  ]);

  const families = familyRows.map((family) => ({ id: family.id, label: familyLabel(family.people, family.id) }));

  const forDialog = (image: (typeof images)[number]) => {
    const taken = new Date(image.date * 1000);
    const capturedDay = dayOfTimestamp(image.date);
    const person = image.uploadedBy.person;
    return {
      id: image.id,
      caption: image.caption,
      date: image.date,
      hex: image.hex,
      isHDR: image.isHDR,
      width: image.width,
      height: image.height,
      latitude: image.latitude,
      longitude: image.longitude,
      altitude: image.altitude,
      make: image.make,
      model: image.model,
      lens: image.lens,
      includes: image.includes.map(({ id, name }) => ({ id, name })),
      capturedYear: taken.getUTCFullYear(),
      capturedMonth: taken.getUTCMonth() + 1,
      capturedDay,
      misfiled: !image.dateWarningDismissed && capturedDay !== date,
      canManage: !locked && canManageImage(user, person.family.id),
      uploader: {
        name: person.name,
        personId: person.id,
        imageId: person.imageId,
        gravatarHash: image.uploadedBy.gravatarHash,
        version: person.profileImage?.updatedAt.getTime() ?? null
      }
    };
  };

  const byGroup = new Map<string, { id: string; label: string; images: typeof images }>();
  for (const image of images) {
    const family = image.uploadedBy.person.family;
    const existing = byGroup.get(family.id);
    if (existing === undefined) {
      byGroup.set(family.id, { id: family.id, label: familyLabel(family.people, family.id), images: [image] });
    } else {
      existing.images.push(image);
    }
  }
  // A group can caption a day it filed nothing into; list it rather than hide the caption.
  for (const caption of captions) {
    if (byGroup.has(caption.familyId)) continue;
    byGroup.set(caption.familyId, {
      id: caption.familyId,
      label: familyLabel(caption.family.people, caption.familyId),
      images: []
    });
  }

  const groupMembers = await prisma.person.findMany({
    where: { familyId: { in: [...byGroup.keys()] } },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, familyId: true, imageId: true, profileImage: { select: { updatedAt: true } } }
  });

  /** Who is in these photos, with how many each, most first. */
  const tally = (list: typeof images) =>
    [
      ...list
        .flatMap((image) => image.includes)
        .reduce((acc, person) => {
          const entry = acc.get(person.id);
          acc.set(person.id, {
            name: person.name,
            imageId: person.imageId,
            version: person.profileImage?.updatedAt.getTime() ?? null,
            count: (entry?.count ?? 0) + 1
          });
          return acc;
        }, new Map<string, { name: string; imageId: string | null; version: number | null; count: number }>())
    ]
      .map(([id, entry]) => ({ id, ...entry }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const groups = [...byGroup.values()]
    .map((group) => {
      const own = captions.find((entry) => entry.familyId === group.id);
      return {
        id: group.id,
        label: group.label,
        count: group.images.length,
        caption:
          own === undefined || own.text.trim() === ''
            ? null
            : { text: own.text, updatedAt: own.updatedAt.getTime(), updatedBy: own.updatedBy },
        members: groupMembers
          .filter((member) => member.familyId === group.id)
          .map((member) => ({
            id: member.id,
            name: member.name,
            imageId: member.imageId,
            version: member.profileImage?.updatedAt.getTime() ?? null
          })),
        people: tally(group.images),
        images: group.images.map(forDialog)
      };
    })
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  return {
    trip: { id: trip.id, name: trip.name, startDate: trip.startDate, endDate: trip.endDate },
    date,
    number: dayNumber(date, trip.startDate),
    locked,
    lockReason,
    total: images.length,
    hdrCount: images.filter((image) => image.isHDR).length,
    people: tally(images),
    groups,
    families,
    pickerPeople: people
  };
};

/**
 * Wrapped one by one: actions do not run `load`, so without this any signed-in user could
 * post to the admin route. See `/admin/[year]/[month]`.
 */
export const actions = Object.fromEntries(
  Object.entries(tripPhotoActions).map(([name, handler]) => [
    name,
    async (event: RequestEvent<{ trip: string; date: string }>) => {
      requireAdmin(event.locals.user);
      return await (handler as (e: typeof event) => unknown)(event);
    }
  ])
) as typeof tripPhotoActions;
