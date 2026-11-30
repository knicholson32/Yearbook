<script lang="ts">
  import { enhance } from '$app/forms';
  import { basicPlural } from '$lib/helpers';
  import { ArrowLeft, ChevronRight, Eye, Lock, Plane, Plus } from 'lucide-svelte';
  import TripFields from '$lib/components/trips/TripFields.svelte';
  import { dateRange, tripBookYear } from '$lib/trips/dates';

  interface Props {
    data: import('./$types').PageData;
    form: import('./$types').ActionData;
  }

  let { data, form }: Props = $props();
  let creating = $state(false);
</script>

<svelte:head><title>Admin &middot; Trips</title></svelte:head>

<div class="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
  <a
    href="/admin"
    class="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
  >
    <ArrowLeft class="size-4" /> Admin
  </a>
  <h1 class="mt-2 flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
    <Plane class="size-6" /> Trips
  </h1>
  <p class="mt-1 max-w-prose text-sm text-gray-500 dark:text-gray-400">
    A trip is an album of its own, filled in a day at a time. Each group sees its trips under
    the year they start in on the Upload tab; once published, everyone can read them on the
    Trips tab.
  </p>

  <form
    method="POST"
    action="?/createTrip"
    use:enhance={() => {
      creating = true;
      return async ({ update }) => {
        creating = false;
        await update({ reset: false });
      };
    }}
    class="mt-6 rounded-xl bg-white p-4 shadow-xs outline outline-gray-900/10 sm:px-6 dark:bg-white/5 dark:outline-white/10"
    data-testid="create-trip"
  >
    <h2 class="mb-3 text-sm font-semibold text-gray-900 dark:text-white">New trip</h2>
    <TripFields />
    <div class="mt-4 flex flex-wrap items-center gap-3">
      <button
        type="submit"
        disabled={creating}
        data-testid="create-trip-submit"
        class="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-2 text-sm font-semibold text-white hover:bg-gray-700 disabled:opacity-50 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
      >
        <Plus class="size-4" /> Create trip
      </button>
      {#if form?.message}
        <span class="text-sm text-red-600 dark:text-red-400" data-testid="create-trip-error">{form.message}</span>
      {/if}
    </div>
  </form>

  {#if data.trips.length > 0}
    <ul
      class="mt-6 divide-y divide-gray-900/10 rounded-xl bg-white shadow-xs outline outline-gray-900/10 dark:divide-white/10 dark:bg-white/5 dark:outline-white/10"
      data-testid="trip-list"
    >
      {#each data.trips as trip (trip.id)}
        <li>
          <a
            href="/admin/trips/{trip.id}"
            data-testid="admin-trip-row"
            data-trip={trip.id}
            class="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 sm:px-6 dark:hover:bg-white/5"
          >
            <div class="min-w-0 grow">
              <p class="truncate text-sm font-medium text-gray-900 dark:text-white">{trip.name}</p>
              <p class="text-xs text-gray-500 dark:text-gray-400">
                {dateRange(trip.startDate, trip.endDate)} &middot; in the
                {tripBookYear(trip.startDate, data.offset)} book &middot; {trip.count}
                {basicPlural('photo', trip.count)}
                {#if trip.photosPerDay !== null}&middot; {trip.photosPerDay} a day{/if}
              </p>
            </div>
            {#if trip.published}
              <span class="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-400">
                <Eye class="size-3" /> Published
              </span>
            {:else if trip.locked}
              <span class="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-400/10 dark:text-amber-400">
                <Lock class="size-3" /> Locked
              </span>
            {/if}
            <ChevronRight class="size-4 shrink-0 text-gray-400" />
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</div>
