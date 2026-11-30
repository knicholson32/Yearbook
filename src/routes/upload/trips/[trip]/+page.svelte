<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { basicPlural } from '$lib/helpers';
  import { ArrowLeft, Check, ImagePlus, Lock } from 'lucide-svelte';
  import Dropzone from '$lib/components/upload/Dropzone.svelte';
  import Avatar from '$lib/components/Avatar.svelte';
  import { dateRange, shortDate, weekday } from '$lib/trips/dates';

  interface Props {
    data: import('./$types').PageData;
  }

  let { data }: Props = $props();

  const target = $derived(data.trip.photosPerDay);
</script>

<svelte:head><title>{data.trip.name} &middot; Upload</title></svelte:head>

<div class="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
  <a
    href="/upload?year={data.bookYear}"
    class="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
  >
    <ArrowLeft class="size-4" /> {data.bookYear}
  </a>

  <div class="mt-2">
    <p class="text-xs font-semibold tracking-[0.18em] text-gray-400 uppercase">Trip</p>
    <h1 class="text-2xl font-bold tracking-tight text-gray-900 dark:text-white" data-testid="trip-name">
      {data.trip.name}
    </h1>
    <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
      {dateRange(data.trip.startDate, data.trip.endDate)}
      &middot; {data.total} {basicPlural('photo', data.total)}
      {#if target !== null}&middot; aim for {target} a day{/if}
    </p>
  </div>

  {#if data.lockReason !== null}
    <p
      class="mt-6 flex flex-wrap items-center gap-2 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900 outline outline-sky-600/20 dark:bg-sky-400/10 dark:text-sky-200 dark:outline-sky-400/20"
      data-testid="locked-notice"
    >
      <Lock class="size-4 shrink-0" />
      <span>
        {#if data.lockReason === 'published'}
          {data.trip.name} is published, so its photos can't be changed.
        {:else}
          {data.trip.name}'s photos are locked while the album is put together.
        {/if}
      </span>
    </p>
  {:else}
    <!-- Photos land on the day they were taken. One that cannot be placed is turned away
         with the reason, and can be dropped on its day instead. -->
    <div class="mt-6">
      <Dropzone trip={data.trip.id} onuploaded={() => invalidateAll()} />
    </div>
  {/if}

  <div class="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
    {#each data.days as day (day.date)}
      {@const done = target !== null && day.count === target}
      <a
        href="/upload/trips/{data.trip.id}/{day.date}"
        data-testid="day-card"
        data-date={day.date}
        data-done={done}
        class="group relative flex aspect-4/3 flex-col justify-end overflow-hidden rounded-xl bg-gray-100 p-3 outline transition hover:outline-2 hover:outline-indigo-500 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:bg-white/5 {done
          ? 'outline-2 outline-emerald-500 dark:outline-emerald-400'
          : 'outline-gray-200 dark:outline-white/10'}"
        style={day.coverHex === null ? undefined : `background-color: ${day.coverHex}`}
      >
        {#if day.covers.length > 0}
          <div
            class="absolute inset-0 grid gap-px transition duration-300 group-hover:scale-105"
            class:grid-cols-1={day.covers.length === 1}
            class:grid-cols-2={day.covers.length > 1}
            class:grid-rows-2={day.covers.length > 2}
          >
            {#each day.covers as cover, i (cover.id)}
              <img
                src="/api/image/{cover.id}/512?v={cover.version}"
                srcset="/api/image/{cover.id}/512?v={cover.version} 512w, /api/image/{cover.id}/768?v={cover.version} 768w"
                sizes="(min-width: 1024px) 8rem, 25vw"
                alt=""
                loading="lazy"
                class="size-full object-cover"
                class:row-span-2={day.covers.length === 3 && i === 0}
              />
            {/each}
          </div>
          <div class="absolute inset-0 bg-linear-to-t from-black/70 via-black/20 to-transparent"></div>
        {/if}

        {#if done}
          <span
            class="absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm ring-2 ring-white/80 dark:bg-emerald-400 dark:text-gray-900 dark:ring-gray-900/60"
            title="Exactly {target} photos: this day is done"
            data-testid="day-done"
          >
            <Check class="size-3.5" strokeWidth={3} />
            <span class="sr-only">Done</span>
          </span>
        {/if}

        <div class="relative">
          <div class="text-base font-semibold {day.covers.length === 0 ? 'text-gray-900 dark:text-white' : 'text-white'}">
            Day {day.number}
            <span class="text-xs font-normal opacity-70">{weekday(day.date).slice(0, 3)} {shortDate(day.date)}</span>
          </div>
          <div class="text-xs {day.covers.length === 0 ? 'text-gray-500 dark:text-gray-400' : 'text-white/80'}">
            {#if day.count === 0}
              <span class="inline-flex items-center gap-1"><ImagePlus class="size-3" /> Add photos</span>
            {:else}
              {day.count} {basicPlural('photo', day.count)}
            {/if}
          </div>

          {#if day.people.length > 0}
            <div class="mt-1.5 flex items-center -space-x-1.5">
              {#each day.people.slice(0, 5) as person (person.id)}
                <Avatar
                  imageId={person.imageId}
                  name={person.name}
                  size={20}
                  class="ring-2 {day.covers.length === 0 ? 'ring-gray-100 dark:ring-gray-900' : 'ring-black/30'}"
                />
              {/each}
              {#if day.people.length > 5}
                <span class="pl-2.5 text-[10px] font-medium {day.covers.length === 0 ? 'text-gray-500 dark:text-gray-400' : 'text-white/80'}">
                  +{day.people.length - 5}
                </span>
              {/if}
            </div>
          {/if}
        </div>
      </a>
    {/each}
  </div>
</div>
