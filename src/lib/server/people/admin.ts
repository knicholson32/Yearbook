/**
 * Managing everyone who can be tagged, across every group. Admins only.
 *
 * A group's own people are managed by that group on the profile page. This is the
 * household-wide view, for the jobs a group cannot do from there: fixing a person who was
 * added twice (often by two different groups, since anyone may tag anyone), and tidying up
 * names.
 *
 * Every handler calls `requireAdmin` itself. These are spread into the profile page's
 * actions, which any signed-in user can post to, and a `load` guard does not cover actions.
 */

import { fail, type Actions } from '@sveltejs/kit';
import { prisma } from '$lib/server/db';
import { requireAdmin } from '$lib/server/auth';
import { deleteImages } from '$lib/server/image';
import { familyLabel } from '$lib/server/export/naming';

/** Everyone, with what an admin needs to tell two similar entries apart. */
export const listPeople = async () => {
	const [people, families] = await Promise.all([
		prisma.person.findMany({
			orderBy: { name: 'asc' },
			select: {
				id: true,
				name: true,
				familyId: true,
				imageId: true,
				profileImage: { select: { updatedAt: true } },
				user: { select: { id: true } },
				_count: { select: { appearsIn: true } }
			}
		}),
		prisma.family.findMany({ select: { id: true, people: { select: { name: true } } } })
	]);

	const labels = new Map(families.map((family) => [family.id, familyLabel(family.people, family.id)]));

	return people.map((person) => ({
		id: person.id,
		name: person.name,
		group: labels.get(person.familyId) ?? 'No group',
		taggedIn: person._count.appearsIn,
		account: person.user?.id ?? null,
		imageId: person.imageId,
		version: person.profileImage?.updatedAt.getTime() ?? null
	}));
};

const personId = (data: FormData, field: string) => {
	const value = data.get(field)?.toString() ?? '';
	return value === '' ? null : value;
};

export const peopleAdminActions = {
	/** Correct anyone's name. Names are unique across the whole database. */
	renamePerson: async ({ request, locals }) => {
		requireAdmin(locals.user);
		const data = await request.formData();

		const id = personId(data, 'person');
		const name = data.get('name')?.toString().trim() ?? '';
		if (id === null) return fail(400, { message: 'Pick someone to rename' });
		if (name === '') return fail(400, { message: 'A name cannot be empty' });

		const clash = await prisma.person.findUnique({ where: { name }, select: { id: true } });
		if (clash !== null && clash.id !== id) {
			return fail(409, { message: `Someone is already called ${name}. Merge them instead.` });
		}

		await prisma.person.update({ where: { id }, data: { name } });
		return { message: `Renamed to ${name}` };
	},

	/**
	 * Fold a duplicate into the person to keep.
	 *
	 * Every photo tagged with the duplicate is tagged with the kept person instead (a photo
	 * tagged with both ends up with one tag), then the duplicate is deleted. The kept person
	 * keeps their own name, group and picture; the duplicate's picture is used only when the
	 * kept person has none.
	 *
	 * The duplicate must not have an account. An account is someone signing in, and moving it
	 * would change which group's photos they see. If the duplicate is the one with the
	 * account, merge the other way round. Two people who both have accounts are two real
	 * sign-ins and cannot be merged here.
	 *
	 * Allowed in published and locked years. It changes no photo and no book -- the same
	 * people are in the same photos -- it only stops one person being listed twice.
	 */
	mergePeople: async ({ request, locals }) => {
		requireAdmin(locals.user);
		const data = await request.formData();

		const fromId = personId(data, 'from');
		const intoId = personId(data, 'into');
		if (fromId === null || intoId === null) return fail(400, { message: 'Pick both people' });
		if (fromId === intoId) return fail(400, { message: 'Pick two different people' });

		const [from, into] = await Promise.all(
			[fromId, intoId].map((id) =>
				prisma.person.findUnique({
					where: { id },
					select: {
						id: true,
						name: true,
						imageId: true,
						user: { select: { id: true } },
						appearsIn: { select: { id: true } }
					}
				})
			)
		);
		if (from === null || into === null) return fail(404, { message: 'That person no longer exists' });

		if (from.user !== null && into.user !== null) {
			return fail(400, {
				message: `${from.name} and ${into.name} both sign in, so they are two accounts and cannot be merged`
			});
		}
		if (from.user !== null) {
			return fail(400, {
				message: `${from.name} signs in with an account. Merge ${into.name} into ${from.name} instead.`
			});
		}

		// The duplicate's picture survives only if the kept person has none to keep.
		const adoptPicture = into.imageId === null && from.imageId !== null;
		const discardPicture = !adoptPicture && from.imageId !== null ? from.imageId : null;

		try {
			await prisma.$transaction([
				prisma.person.update({
					where: { id: into.id },
					data: {
						// `connect` is a set operation, so a photo tagged with both keeps one tag.
						appearsIn: { connect: from.appearsIn.map((image) => ({ id: image.id })) },
						...(adoptPicture ? { imageId: from.imageId } : {})
					}
				}),
				// Removes the duplicate's own tag rows with it.
				prisma.person.delete({ where: { id: from.id } })
			]);
			// After the rows are gone, so a failure here leaves files behind, never a person
			// pointing at a deleted picture.
			if (discardPicture !== null) {
				const stillUsed = await prisma.person.count({ where: { imageId: discardPicture } });
				if (stillUsed === 0) await deleteImages(discardPicture);
			}
		} catch (e) {
			console.log('Error merging people', e);
			return fail(500, { message: 'Could not merge them. See logs.' });
		}

		return {
			message: `Merged ${from.name} into ${into.name} (${from.appearsIn.length} ${
				from.appearsIn.length === 1 ? 'photo' : 'photos'
			})`
		};
	},

	/**
	 * Remove someone from any group. As on the group's own list, only people without an
	 * account: anyone who signs in owns their record. Their tags go; the photos stay.
	 */
	deletePerson: async ({ request, locals }) => {
		requireAdmin(locals.user);
		const data = await request.formData();

		const id = personId(data, 'person');
		if (id === null) return fail(400, { message: 'Pick someone to remove' });

		const person = await prisma.person.findUnique({
			where: { id },
			select: { name: true, imageId: true, user: { select: { id: true } } }
		});
		if (person === null) return fail(404, { message: 'That person no longer exists' });
		if (person.user !== null) {
			return fail(400, { message: `${person.name} signs in with an account and cannot be removed` });
		}

		try {
			await prisma.person.delete({ where: { id } });
			if (person.imageId !== null) {
				const stillUsed = await prisma.person.count({ where: { imageId: person.imageId } });
				if (stillUsed === 0) await deleteImages(person.imageId);
			}
		} catch (e) {
			console.log('Error removing person', e);
			return fail(500, { message: 'Could not remove them. See logs.' });
		}

		return { message: `Removed ${person.name}` };
	}
} satisfies Actions;
