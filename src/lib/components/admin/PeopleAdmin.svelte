<script lang="ts">
  /**
   * Everyone who can be tagged, across every group: rename, merge a duplicate, remove.
   * Admins only; the actions live in `$lib/server/people/admin` and check that themselves.
   */
  import { enhance } from '$app/forms';
  import { invalidateAll } from '$app/navigation';
  import type { SubmitFunction } from '@sveltejs/kit';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button/index.js';
  import Avatar from '$lib/components/Avatar.svelte';
  import { basicPlural, firstName } from '$lib/helpers';
  import { Merge, Pencil, Trash2, Users } from 'lucide-svelte';

  interface Person {
    id: string;
    name: string;
    group: string;
    taggedIn: number;
    account: string | null;
    imageId: string | null;
    version: number | null;
  }

  interface Props {
    people: Person[];
  }

  let { people }: Props = $props();

  let message = $state<string | null>(null);
  let failed = $state(false);

  let renaming = $state<string | null>(null);
  let renameTo = $state('');

  /** The duplicate being folded away, and who it folds into. */
  let merging = $state<{ from: string; into: string } | null>(null);
  let removing = $state<Person | null>(null);

  const byId = $derived(new Map(people.map((person) => [person.id, person])));
  const mergeFrom = $derived(merging === null ? null : (byId.get(merging.from) ?? null));
  const mergeInto = $derived(merging === null ? null : (byId.get(merging.into) ?? null));

  /**
   * Whom each person might be a duplicate of: same first name, ignoring case. A hint, not a
   * verdict -- two cousins can share a name -- so it only suggests, and preselects, a merge.
   */
  const lookalikes = $derived.by(() => {
    const groups = new Map<string, string[]>();
    for (const person of people) {
      const key = firstName(person.name).toLowerCase();
      groups.set(key, [...(groups.get(key) ?? []), person.id]);
    }
    return new Map(
      people.map((person) => [
        person.id,
        (groups.get(firstName(person.name).toLowerCase()) ?? []).filter((id) => id !== person.id)
      ])
    );
  });

  const startMerge = (person: Person) => {
    const others = people.filter((other) => other.id !== person.id);
    if (others.length === 0) return;
    // The likeliest match first, preferring one who signs in: that is the record to keep.
    const likely = (lookalikes.get(person.id) ?? [])
      .map((id) => byId.get(id)!)
      .sort((a, b) => Number(b.account !== null) - Number(a.account !== null));
    merging = { from: person.id, into: (likely[0] ?? others[0]).id };
  };

  /**
   * Reload rather than `update()`: the profile page renders `form.message` in its own cards,
   * and `form` is shared by every action on the route.
   */
  const handle: SubmitFunction = () => async ({ result }) => {
    failed = result.type === 'failure';
    const payload =
      result.type === 'failure' || result.type === 'success'
        ? (result.data as { message?: string } | undefined)
        : undefined;
    message = payload?.message ?? (failed ? 'Could not do that' : null);
    if (!failed) {
      renaming = null;
      merging = null;
      removing = null;
    }
    await invalidateAll();
  };
</script>

<h2 class="mt-8 mb-2 flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-white">
  <Users class="size-4" />
  Tagged people
</h2>
<div
  class="rounded-xl bg-white shadow-xs outline outline-gray-900/10 dark:bg-white/5 dark:outline-white/10"
  data-testid="people-admin"
>
  <p class="border-b border-gray-900/10 px-4 py-4 text-sm text-gray-500 sm:px-8 dark:border-white/10 dark:text-gray-400">
    Everyone who can be tagged, in every group. Merge a person who was added twice to fold
    their photos into one entry.
  </p>

  <ul class="divide-y divide-gray-900/10 dark:divide-white/10">
    {#each people as person (person.id)}
      {@const similar = lookalikes.get(person.id) ?? []}
      <li class="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-8" data-testid="admin-person-row" data-person={person.id}>
        <Avatar imageId={person.imageId} name={person.name} version={person.version} size={32} class="shrink-0" />

        <div class="min-w-0 grow basis-40">
          {#if renaming === person.id}
            <form method="POST" action="?/renamePerson" use:enhance={handle} class="flex gap-2">
              <input type="hidden" name="person" value={person.id} />
              <!-- svelte-ignore a11y_autofocus -->
              <input
                name="name"
                bind:value={renameTo}
                required
                autofocus
                aria-label="New name for {person.name}"
                data-testid="admin-person-name"
                onkeydown={(e) => { if (e.key === 'Escape') renaming = null; }}
                class="min-w-0 grow rounded-md bg-white px-2 py-1 text-sm text-gray-900 outline outline-gray-300 focus:outline-2 focus:outline-sky-500 dark:bg-white/5 dark:text-white dark:outline-white/10"
              />
              <Button type="submit" size="sm" data-testid="admin-person-rename-save" disabled={renameTo.trim() === '' || renameTo.trim() === person.name}>
                Save
              </Button>
              <Button type="button" size="sm" variant="ghost" onclick={() => (renaming = null)}>Cancel</Button>
            </form>
          {:else}
            <p class="truncate text-sm text-gray-900 dark:text-white">{person.name}</p>
            <p class="truncate text-xs text-gray-500 dark:text-gray-400">
              {person.group} &middot; {person.taggedIn} {basicPlural('photo', person.taggedIn)}
              {#if person.account !== null}&middot; signs in{/if}
            </p>
            {#if similar.length > 0}
              <p class="text-xs text-amber-700 dark:text-amber-400" data-testid="admin-person-lookalike">
                Same first name as {similar.map((id) => byId.get(id)?.name).join(', ')}
              </p>
            {/if}
          {/if}
        </div>

        {#if renaming !== person.id}
          <div class="flex items-center gap-1">
            <button
              type="button"
              onclick={() => { renaming = person.id; renameTo = person.name; message = null; }}
              title="Rename {person.name}"
              aria-label="Rename {person.name}"
              data-testid="admin-person-rename"
              class="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <Pencil class="size-4" />
            </button>
            <button
              type="button"
              onclick={() => { message = null; startMerge(person); }}
              disabled={people.length < 2}
              title="Merge {person.name} into someone else"
              aria-label="Merge {person.name} into someone else"
              data-testid="admin-person-merge"
              class="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <Merge class="size-4" />
            </button>
            {#if person.account === null}
              <button
                type="button"
                onclick={() => { message = null; removing = person; }}
                title="Remove {person.name}"
                aria-label="Remove {person.name}"
                data-testid="admin-person-delete"
                class="rounded-md p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600 dark:text-gray-400 dark:hover:bg-red-500/10 dark:hover:text-red-400"
              >
                <Trash2 class="size-4" />
              </button>
            {/if}
          </div>
        {/if}
      </li>
    {/each}
  </ul>

  {#if message !== null}
    <p
      class="border-t border-gray-900/10 px-4 py-3 text-sm sm:px-8 dark:border-white/10 {failed
        ? 'text-red-600 dark:text-red-400'
        : 'text-emerald-700 dark:text-emerald-400'}"
      data-testid="people-admin-message"
    >
      {message}
    </p>
  {/if}
</div>

<Dialog.Root open={merging !== null} onOpenChange={(next) => { if (!next) merging = null; }}>
  <Dialog.Content data-testid="merge-dialog" class="sm:max-w-md">
    {#if merging !== null && mergeFrom !== null}
      <Dialog.Header>
        <Dialog.Title>Merge {mergeFrom.name}</Dialog.Title>
        <Dialog.Description>
          Every photo tagged with {mergeFrom.name} is tagged with the person you keep instead, and
          {mergeFrom.name} is removed. The person you keep keeps their own name, group and picture.
        </Dialog.Description>
      </Dialog.Header>

      <label class="block">
        <span class="text-sm font-medium text-gray-900 dark:text-white">Keep</span>
        <select
          bind:value={merging.into}
          data-testid="merge-into"
          class="mt-1 block w-full rounded-md bg-white px-3 py-1.5 text-sm text-gray-900 outline outline-gray-300 focus:outline-2 focus:outline-sky-500 dark:bg-white/5 dark:text-white dark:outline-white/10"
        >
          {#each people.filter((other) => other.id !== mergeFrom.id) as other (other.id)}
            <option value={other.id} class="dark:bg-gray-800">
              {other.name} ({other.group}, {other.taggedIn} {basicPlural('photo', other.taggedIn)})
            </option>
          {/each}
        </select>
      </label>

      {#if mergeInto !== null}
        {#if mergeFrom.account !== null && mergeInto.account !== null}
          <p class="text-sm text-red-600 dark:text-red-400">
            {mergeFrom.name} and {mergeInto.name} both sign in, so they are two accounts and can't be merged.
          </p>
        {:else if mergeFrom.account !== null}
          <!-- Moving a sign-in would change which group's photos that person sees. -->
          <p class="text-sm text-amber-700 dark:text-amber-400">
            {mergeFrom.name} signs in, so {mergeFrom.name} has to be the one kept.
            <button
              type="button"
              class="font-semibold underline"
              data-testid="merge-swap"
              onclick={() => { if (merging !== null) merging = { from: merging.into, into: merging.from }; }}
            >
              Keep {mergeFrom.name} instead
            </button>
          </p>
        {:else}
          <p class="text-sm text-gray-600 dark:text-gray-300">
            {mergeFrom.taggedIn} {basicPlural('photo', mergeFrom.taggedIn)} move to {mergeInto.name}.
          </p>
        {/if}
      {/if}

      <Dialog.Footer class="flex-row justify-end gap-2">
        <Button type="button" variant="ghost" onclick={() => (merging = null)}>Cancel</Button>
        <form method="POST" action="?/mergePeople" use:enhance={handle}>
          <input type="hidden" name="from" value={merging.from} />
          <input type="hidden" name="into" value={merging.into} />
          <Button type="submit" data-testid="merge-confirm" disabled={mergeFrom.account !== null}>
            Merge into {mergeInto?.name ?? '…'}
          </Button>
        </form>
      </Dialog.Footer>
      {#if failed && message !== null}
        <p class="text-sm text-red-600 dark:text-red-400">{message}</p>
      {/if}
    {/if}
  </Dialog.Content>
</Dialog.Root>

<Dialog.Root open={removing !== null} onOpenChange={(next) => { if (!next) removing = null; }}>
  <Dialog.Content data-testid="delete-person-dialog" class="sm:max-w-md">
    {#if removing !== null}
      <Dialog.Header>
        <Dialog.Title>Remove {removing.name}?</Dialog.Title>
        <Dialog.Description>
          {#if removing.taggedIn > 0}
            They're tagged in {removing.taggedIn} {basicPlural('photo', removing.taggedIn)} and will
            be untagged from {removing.taggedIn === 1 ? 'it' : 'them'}; the photos are kept. If they
            are a duplicate, merge them instead so the tags carry over.
          {:else}
            They aren't tagged in any photos.
          {/if}
          This can't be undone.
        </Dialog.Description>
      </Dialog.Header>
      <Dialog.Footer class="flex-row justify-end gap-2">
        <Button type="button" variant="ghost" onclick={() => (removing = null)}>Cancel</Button>
        <form method="POST" action="?/deletePerson" use:enhance={handle}>
          <input type="hidden" name="person" value={removing.id} />
          <Button type="submit" variant="destructive" data-testid="delete-person-confirm">Remove</Button>
        </form>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
