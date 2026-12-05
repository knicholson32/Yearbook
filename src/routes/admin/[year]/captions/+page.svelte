<script lang="ts">
  import { basicPlural, dateToDateStringFormMonthDayYear } from '$lib/helpers';
  import { bookMonths, monthLabel } from '$lib/yearbook/calendar';
  import { ArrowLeft, Download, Plane } from 'lucide-svelte';

  interface Props {
    data: import('./$types').PageData;
  }

  let { data }: Props = $props();

  type GroupCaption = (typeof data.captions.months)[number]['captions'][number];

  const year = $derived(data.captions.year);

  // Every month of the book is listed, captioned or not, so a gap is visible at a glance.
  const months = $derived(
    bookMonths(data.yearOffset).map((month) => ({
      month,
      label: monthLabel(year, month, data.yearOffset),
      captions: data.captions.months.find((entry) => entry.month === month)?.captions ?? []
    }))
  );
</script>

{#snippet entry(caption: GroupCaption)}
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
{/snippet}

<svelte:head><title>Admin &middot; Captions {year}</title></svelte:head>

<div class="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
  <a
    href="/admin?year={year}"
    class="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
  >
    <ArrowLeft class="size-4" /> All of {year}
  </a>

  <div class="mt-2 flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 class="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
        Captions
      </h1>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400" data-testid="captions-total">
        {data.captions.total}
        {basicPlural('caption', data.captions.total)} from every group in {data.captions.span},
        months and trips together
      </p>
    </div>

    <!-- `download` keeps SvelteKit's router out of it; the endpoint sends the file. -->
    <a
      href="/admin/{year}/captions/download"
      download
      data-testid="captions-download"
      class="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-2 text-sm font-semibold text-white hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
    >
      <Download class="size-4" />
      Download .txt
    </a>
  </div>

  <h2 class="mt-8 text-lg font-bold tracking-tight text-gray-900 dark:text-white">Months</h2>
  <div class="mt-4 space-y-8">
    {#each months as month (month.month)}
      <section data-testid="captions-month" data-month={month.month}>
        <h2 class="mb-2 text-base font-semibold text-gray-900 dark:text-white">
          <a href="/admin/{year}/{month.month}" class="hover:underline">{month.label}</a>
        </h2>

        {#if month.captions.length === 0}
          <p class="text-sm text-gray-400" data-testid="captions-month-empty">No captions yet.</p>
        {:else}
          <div class="space-y-3">
            {#each month.captions as caption (caption.familyId)}
              {@render entry(caption)}
            {/each}
          </div>
        {/if}
      </section>
    {/each}
  </div>

  {#if data.captions.trips.length > 0}
    <h2 class="mt-12 flex items-center gap-2 text-lg font-bold tracking-tight text-gray-900 dark:text-white">
      <Plane class="size-5" /> Trips
    </h2>
    <div class="mt-4 space-y-10">
      {#each data.captions.trips as trip (trip.id)}
        <section data-testid="captions-trip" data-trip={trip.id}>
          <h3 class="text-base font-semibold text-gray-900 dark:text-white">
            <a href="/admin/trips/{trip.id}" class="hover:underline">{trip.name}</a>
          </h3>
          <p class="text-sm text-gray-500 dark:text-gray-400">{trip.dates}</p>

          {#if trip.days.length === 0}
            <p class="mt-2 text-sm text-gray-400" data-testid="captions-trip-empty">No day captions yet.</p>
          {:else}
            <div class="mt-4 space-y-6">
              {#each trip.days as day (day.date)}
                <div data-testid="captions-day" data-date={day.date}>
                  <h4 class="mb-2 text-sm font-semibold text-gray-700 dark:text-gray-200">
                    <a href="/admin/trips/{trip.id}/{day.date}" class="hover:underline">{day.label}</a>
                  </h4>
                  <div class="space-y-3">
                    {#each day.captions as caption (caption.familyId)}
                      {@render entry(caption)}
                    {/each}
                  </div>
                </div>
              {/each}
            </div>
          {/if}
        </section>
      {/each}
    </div>
  {/if}
</div>
