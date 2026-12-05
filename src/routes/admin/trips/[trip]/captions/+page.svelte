<script lang="ts">
  import { basicPlural, dateToDateStringFormMonthDayYear } from '$lib/helpers';
  import { ArrowLeft, Download } from 'lucide-svelte';

  interface Props {
    data: import('./$types').PageData;
  }

  let { data }: Props = $props();
</script>

<svelte:head><title>Admin &middot; Captions &middot; {data.trip.name}</title></svelte:head>

<div class="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
  <a
    href="/admin/trips/{data.trip.id}"
    class="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
  >
    <ArrowLeft class="size-4" /> {data.trip.name}
  </a>

  <div class="mt-2 flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 class="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">Day captions</h1>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400" data-testid="trip-captions-total">
        {data.trip.total}
        {basicPlural('caption', data.trip.total)} from every group &middot; {data.trip.dates}
      </p>
    </div>

    <!-- `download` keeps SvelteKit's router out of it; the endpoint sends the file. -->
    <a
      href="/admin/trips/{data.trip.id}/captions/download"
      download
      data-testid="trip-captions-download"
      class="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-2 text-sm font-semibold text-white hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
    >
      <Download class="size-4" />
      Download .txt
    </a>
  </div>

  <div class="mt-6 space-y-8">
    {#each data.days as day (day.date)}
      <section data-testid="captions-day" data-date={day.date}>
        <h2 class="mb-2 text-base font-semibold text-gray-900 dark:text-white">
          <a href="/admin/trips/{data.trip.id}/{day.date}" class="hover:underline">{day.label}</a>
        </h2>

        {#if day.captions.length === 0}
          <p class="text-sm text-gray-400" data-testid="captions-day-empty">No captions yet.</p>
        {:else}
          <div class="space-y-3">
            {#each day.captions as caption (caption.familyId)}
              <blockquote
                class="rounded-lg bg-white px-4 py-3 shadow-xs outline outline-gray-900/10 dark:bg-white/5 dark:outline-white/10"
                data-testid="captions-entry"
                data-family={caption.familyId}
              >
                <p class="text-xs font-semibold text-gray-900 dark:text-white">{caption.group}</p>
                <p class="mt-1 text-sm whitespace-pre-line text-gray-700 dark:text-gray-200">
                  {caption.text}
                </p>
                <footer class="mt-1.5 text-xs text-gray-400">
                  {#if caption.updatedBy !== null}
                    {caption.updatedBy} &middot;
                  {/if}
                  {dateToDateStringFormMonthDayYear(caption.updatedAt / 1000)}
                </footer>
              </blockquote>
            {/each}
          </div>
        {/if}
      </section>
    {/each}
  </div>
</div>
