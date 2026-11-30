<script lang="ts">
  import { BookMarked, Luggage, Plane } from 'lucide-svelte';
  import TripBook from '$lib/components/trips/TripBook.svelte';

  interface Props {
    data: import('./$types').PageData;
  }

  let { data }: Props = $props();
</script>

<svelte:head><title>Trips</title></svelte:head>

<div class="relative mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
  <header class="mb-10">
    <p class="text-xs font-semibold tracking-[0.2em] text-gray-400 uppercase">The collection</p>
    <h1 class="book-title mt-2 text-5xl leading-none font-black tracking-tight text-gray-900 sm:text-6xl dark:text-white">
      Trips
    </h1>
    <p class="mt-3 max-w-prose text-sm text-gray-500 dark:text-gray-400">
      Finished
      {#if data.familyName !== ''}<span class="font-bold text-black dark:text-white">{data.familyName}</span>{/if}
      trip albums
    </p>
  </header>

  {#if data.trips.length === 0}
    <div
      class="rounded-2xl border border-dashed border-gray-300 px-6 py-16 text-center dark:border-white/15"
      data-testid="trips-empty"
    >
      <Luggage class="mx-auto size-8 text-gray-300 dark:text-white/20" />
      <p class="mt-4 text-base font-semibold text-gray-900 dark:text-white">No trip albums published yet</p>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
        Add photos to a trip from its year on the Upload tab.
      </p>
      {#if data.admin}
        <a
          href="/admin/trips"
          class="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-2 text-sm font-semibold text-white hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
        >
          <Plane class="size-4" />
          Manage trips
        </a>
      {/if}
    </div>
  {:else}
    <ul class="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4 lg:gap-8" data-testid="trip-shelf">
      {#each data.trips as trip (trip.id)}
        <li>
          <TripBook book={trip} href="/trips/{trip.id}" />
          {#if trip.photobookUrl !== null && trip.photobookUrl !== ''}
            <!-- Outside the cover's link: a link inside a link is invalid. -->
            <a
              href={trip.photobookUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="photobook-link"
              class="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 underline decoration-gray-300 underline-offset-2 hover:text-gray-900 dark:text-gray-300 dark:decoration-white/25 dark:hover:text-white"
            >
              <BookMarked class="size-3.5 shrink-0" />
              Printed photo book
            </a>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .book-title {
    font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, 'Times New Roman',
      serif;
    font-feature-settings: 'lnum' 1;
  }
</style>
