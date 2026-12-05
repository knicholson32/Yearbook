<script lang="ts">
  import { enhance } from '$app/forms';
  import type { SubmitFunction } from '@sveltejs/kit';
  import { basicPlural } from '$lib/helpers';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button/index.js';
  import TripFields from '$lib/components/trips/TripFields.svelte';
  import ExportButton from '$lib/components/admin/ExportButton.svelte';
  import { dateRange, dayNumber, shortDate, weekday } from '$lib/trips/dates';
  import {
    ArrowLeft,
    BookMarked,
    BookOpen,
    Check,
    Eye,
    EyeOff,
    Lock,
    LockOpen,
    MessageSquareText,
    Trash2,
    Upload
  } from 'lucide-svelte';

  interface Props {
    data: import('./$types').PageData;
  }

  let { data }: Props = $props();

  /**
   * One message line per form. `form` is shared by every action on the route, so each
   * panel keeps its own result instead of reading it.
   */
  let messages = $state<Record<string, { text: string; failed: boolean } | null>>({});
  let confirmDelete = $state(false);

  const handle =
    (key: string): SubmitFunction =>
    () =>
    async ({ result, update }) => {
      if (result.type === 'failure') {
        messages[key] = {
          text: (result.data as { message?: string } | undefined)?.message ?? 'Could not save',
          failed: true
        };
      } else if (result.type === 'success') {
        const text = (result.data as { message?: string } | undefined)?.message;
        messages[key] = text === undefined ? null : { text, failed: false };
      }
      await update({ reset: false });
    };

  let photobookUrl = $state('');
  $effect.pre(() => {
    photobookUrl = data.trip.photobookUrl ?? '';
  });

  const panel = 'rounded-xl p-4 shadow-xs outline sm:px-6';
  const plain = 'bg-white outline-gray-900/10 dark:bg-white/5 dark:outline-white/10';
  const primary =
    'bg-gray-900 text-white hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200';
  const secondary =
    'text-gray-700 outline outline-gray-300 hover:bg-gray-100 dark:text-gray-200 dark:outline-white/15 dark:hover:bg-white/10';
</script>

<svelte:head><title>Admin &middot; {data.trip.name}</title></svelte:head>

{#snippet note(key: string)}
  {#if messages[key]}
    <span
      class="text-sm {messages[key]!.failed ? 'text-red-600 dark:text-red-400' : 'flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400'}"
      data-testid="{key}-message"
    >
      {#if !messages[key]!.failed}<Check class="size-4" />{/if}
      {messages[key]!.text}
    </span>
  {/if}
{/snippet}

<div class="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
  <a
    href="/admin/trips"
    class="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
  >
    <ArrowLeft class="size-4" /> Trips
  </a>

  <div class="mt-2 flex flex-wrap items-start justify-between gap-4">
    <div>
      <h1 class="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">{data.trip.name}</h1>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400" data-testid="trip-total">
        {dateRange(data.trip.startDate, data.trip.endDate)} &middot; in the {data.bookYear} book
        &middot; {data.total} {basicPlural('photo', data.total)} from every group
      </p>
    </div>
    <div class="flex items-center gap-2">
      <a
        href="/admin/trips/{data.trip.id}/captions"
        data-testid="trip-captions-link"
        class="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold {secondary}"
      >
        <MessageSquareText class="size-4" /> Captions
      </a>
      <a
        href="/upload/trips/{data.trip.id}"
        class="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold {secondary}"
      >
        <Upload class="size-4" /> Upload page
      </a>
    </div>
  </div>

  <!-- Every group's photos, as a ZIP laid out trip > day > group -- the same converted JPEGs
       as a year's export, ready for a photo book service. -->
  <div class="mt-6 {panel} {plain} flex flex-wrap items-center justify-between gap-4" data-testid="trip-export-panel">
    <div>
      <h2 class="text-sm font-semibold text-gray-900 dark:text-white">Download the photos</h2>
      <p class="mt-0.5 max-w-prose text-sm text-gray-500 dark:text-gray-400">
        The whole trip from every group, sorted into a folder per day. Each day below can be
        downloaded on its own too.
      </p>
    </div>
    <ExportButton
      scope={{ kind: 'trip', tripId: data.trip.id }}
      label="Download the trip"
      count={data.total}
      variant="default"
      testid="export-trip"
    />
  </div>

  <!-- Details -->
  <form
    method="POST"
    action="?/updateTrip"
    use:enhance={handle('details')}
    class="mt-6 {panel} {plain}"
    data-testid="trip-details"
  >
    <input type="hidden" name="trip" value={data.trip.id} />
    <h2 class="mb-3 text-sm font-semibold text-gray-900 dark:text-white">Details</h2>
    <TripFields
      name={data.trip.name}
      startDate={data.trip.startDate}
      endDate={data.trip.endDate}
      photosPerDay={data.trip.photosPerDay}
    />
    <div class="mt-4 flex flex-wrap items-center gap-3">
      <button type="submit" data-testid="trip-save" class="rounded-lg px-3 py-2 text-sm font-semibold {primary}">
        Save
      </button>
      {@render note('details')}
    </div>
  </form>

  <!-- Publish to the Trips tab -->
  <div
    class="mt-3 {panel} {data.trip.published
      ? 'bg-emerald-50 outline-emerald-600/20 dark:bg-emerald-400/10 dark:outline-emerald-400/20'
      : plain}"
    data-testid="trip-publish-panel"
  >
    <form
      method="POST"
      action="?/setTripPublished"
      use:enhance={handle('publish')}
      class="flex flex-wrap items-end justify-between gap-4"
    >
      <input type="hidden" name="trip" value={data.trip.id} />
      <div class="grow">
        <h2 class="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
          <BookOpen class="size-4" />
          {data.trip.published ? `${data.trip.name} is on the shelf` : `Publish ${data.trip.name}`}
        </h2>
        <p class="mt-0.5 max-w-prose text-sm text-gray-500 dark:text-gray-400">
          {#if data.trip.published}
            Everyone can read this album on the Trips tab and inside the {data.bookYear} yearbook.
            Its photos are frozen until you unpublish it.
          {:else}
            Puts the album on the Trips tab, where every group can read it, and freezes its photos.
          {/if}
        </p>
      </div>
      <div class="flex items-center gap-2">
        {#if data.trip.published}
          <a href="/trips/{data.trip.id}" class="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-white/10">
            <Eye class="size-4" /> View
          </a>
        {/if}
        <button
          type="submit"
          name="published"
          value={data.trip.published ? 'false' : 'true'}
          disabled={data.total === 0}
          data-testid="toggle-trip-published"
          class="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-40 {data.trip.published ? secondary : primary}"
        >
          {#if data.trip.published}<EyeOff class="size-4" /> Unpublish{:else}<BookOpen class="size-4" /> Publish{/if}
        </button>
      </div>
    </form>
  </div>

  <!-- Lock -->
  <div
    class="mt-3 {panel} {data.trip.locked
      ? 'bg-amber-50 outline-amber-600/20 dark:bg-amber-400/10 dark:outline-amber-400/20'
      : plain}"
    data-testid="trip-lock-panel"
  >
    <form
      method="POST"
      action="?/setTripLocked"
      use:enhance={handle('lock')}
      class="flex flex-wrap items-end justify-between gap-4"
    >
      <input type="hidden" name="trip" value={data.trip.id} />
      <div class="grow">
        <h2 class="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
          {#if data.trip.locked}<Lock class="size-4" /> Photos are locked{:else}<LockOpen class="size-4" /> Lock the photos{/if}
        </h2>
        <p class="mt-0.5 max-w-prose text-sm text-gray-500 dark:text-gray-400">
          {#if data.trip.locked}
            Nobody can upload, edit, move or delete photos in this trip, admins included. Unlock
            to reopen it.
          {:else if data.trip.published}
            Published trips are already frozen. Locking keeps it frozen if you unpublish it.
          {:else}
            Freezes every group's photos so you can build the photo book from a set that won't
            change, without publishing yet.
          {/if}
        </p>
      </div>
      <button
        type="submit"
        name="locked"
        value={data.trip.locked ? 'false' : 'true'}
        data-testid="toggle-trip-locked"
        class="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold {data.trip.locked ? secondary : primary}"
      >
        {#if data.trip.locked}<LockOpen class="size-4" /> Unlock{:else}<Lock class="size-4" /> Lock{/if}
      </button>
    </form>
  </div>

  <!-- Photo book link -->
  <form
    method="POST"
    action="?/setTripPhotobook"
    use:enhance={handle('photobook')}
    class="mt-3 flex flex-wrap items-end gap-4 {panel} {plain}"
    data-testid="trip-photobook-panel"
  >
    <input type="hidden" name="trip" value={data.trip.id} />
    <div class="grow">
      <label for="trip-photobook-url" class="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
        <BookMarked class="size-4" /> Photo book link
      </label>
      <p class="mt-0.5 max-w-prose text-sm text-gray-500 dark:text-gray-400">
        A link to the printed book of this trip, shown under its cover on the Trips shelf. Leave
        it empty for no link.
      </p>
      <input
        id="trip-photobook-url"
        name="photobookUrl"
        type="url"
        inputmode="url"
        bind:value={photobookUrl}
        data-testid="trip-photobook-url"
        placeholder="https://www.shutterfly.com/..."
        class="mt-2 block w-full max-w-lg rounded-md bg-white px-3 py-1.5 text-sm text-gray-900 outline outline-gray-300 focus:outline-2 focus:outline-sky-500 dark:bg-white/5 dark:text-white dark:outline-white/10"
      />
    </div>
    <div class="flex items-center gap-3">
      <button type="submit" data-testid="save-trip-photobook" class="rounded-lg px-3 py-2 text-sm font-semibold {primary}">Save</button>
      {@render note('photobook')}
    </div>
  </form>

  {#if messages.publish || messages.lock}
    <p class="mt-3">{@render note('publish')}{@render note('lock')}</p>
  {/if}

  <!-- Days, across every group -->
  <h2 class="mt-8 mb-2 text-base font-semibold text-gray-900 dark:text-white">Days</h2>
  <ul
    class="divide-y divide-gray-900/10 rounded-xl bg-white shadow-xs outline outline-gray-900/10 dark:divide-white/10 dark:bg-white/5 dark:outline-white/10"
    data-testid="trip-days"
  >
    {#each data.days as day (day.date)}
      {@const target = data.trip.photosPerDay}
      <li class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 sm:px-6" data-testid="admin-trip-day" data-date={day.date}>
        <!-- Opens the day across every group, as a month does on the dashboard. -->
        <a
          href="/admin/trips/{data.trip.id}/{day.date}"
          data-testid="admin-trip-day-link"
          class="w-40 shrink-0 text-sm text-gray-900 hover:text-sky-600 hover:underline dark:text-white dark:hover:text-sky-400"
        >
          <span class="font-semibold">Day {dayNumber(day.date, data.trip.startDate)}</span>
          <span class="text-gray-500 dark:text-gray-400">{weekday(day.date).slice(0, 3)} {shortDate(day.date)}</span>
        </a>
        <span class="w-20 shrink-0 text-sm tabular-nums text-gray-500 dark:text-gray-400">
          {day.total} {basicPlural('photo', day.total)}
        </span>
        <span class="flex grow flex-wrap gap-1.5">
          {#each day.groups as group (group.id)}
            <span
              class="rounded-md px-2 py-0.5 text-xs {target !== null && group.count === target
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-400'
                : 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'}"
            >
              {group.label}: {group.count}
            </span>
          {/each}
        </span>
        {#if day.total > 0}
          <ExportButton
            scope={{ kind: 'tripDay', tripId: data.trip.id, date: day.date }}
            label="Download"
            count={day.total}
            variant="ghost"
            testid="export-trip-day-{day.date}"
          />
        {/if}
      </li>
    {/each}
  </ul>

  <!-- Delete -->
  <div class="mt-8 flex flex-wrap items-center gap-3">
    <button
      type="button"
      onclick={() => (confirmDelete = true)}
      disabled={data.total > 0}
      title={data.total > 0 ? 'Only an empty trip can be deleted' : undefined}
      data-testid="delete-trip"
      class="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:hover:bg-transparent dark:text-red-400 dark:hover:bg-red-500/10"
    >
      <Trash2 class="size-4" /> Delete trip
    </button>
    {#if data.total > 0}
      <span class="text-xs text-gray-500 dark:text-gray-400">Only an empty trip can be deleted.</span>
    {/if}
  </div>
</div>

<Dialog.Root open={confirmDelete} onOpenChange={(next) => (confirmDelete = next)}>
  <Dialog.Content data-testid="delete-trip-dialog" class="sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>Delete {data.trip.name}?</Dialog.Title>
      <Dialog.Description>It has no photos. Any day captions go with it. This can't be undone.</Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer class="flex-row justify-end gap-2">
      <Button type="button" variant="ghost" onclick={() => (confirmDelete = false)}>Cancel</Button>
      <form method="POST" action="?/deleteTrip" use:enhance={handle('delete')}>
        <input type="hidden" name="trip" value={data.trip.id} />
        <Button type="submit" variant="destructive" data-testid="delete-trip-confirm">Delete</Button>
      </form>
    </Dialog.Footer>
    {#if messages.delete}<p class="text-sm text-red-600 dark:text-red-400">{messages.delete.text}</p>{/if}
  </Dialog.Content>
</Dialog.Root>
