<script lang="ts">
  /**
   * A trip album as a book cover: the Trips shelf at full size, and the small books a year
   * shows for the trips inside it. Drawn like a yearbook cover -- cloth tinted by the trip's
   * own photos, ghosted collage, a spine -- so the two shelves read as one collection.
   */
  import { basicPlural } from '$lib/helpers';
  import { averageHex } from '$lib/yearbook/colour';
  import { dateRange } from '$lib/trips/dates';
  import { Lock } from 'lucide-svelte';

  interface Props {
    book: {
      id: string;
      name: string;
      startDate: string;
      endDate: string;
      count: number;
      cover: { id: string; hex: string; src: string }[];
      palette: string[];
      published?: boolean;
      locked?: boolean;
    };
    href: string;
    /** `small` for the books inside a year; `shelf` for the Trips tab. */
    size?: 'small' | 'shelf';
    /** Show whether it is published or locked: useful where unpublished trips appear too. */
    showStatus?: boolean;
  }

  let { book, href, size = 'shelf', showStatus = false }: Props = $props();

  const tint = $derived(averageHex(book.palette));
  const small = $derived(size === 'small');
</script>

<a
  {href}
  data-testid="trip-cover"
  data-trip={book.id}
  class="group block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-500"
>
  <div
    class="book-cover relative aspect-2/3 overflow-hidden rounded-l-sm shadow-lg transition duration-300 group-hover:-translate-y-1 group-hover:shadow-2xl {small
      ? 'rounded-r-md'
      : 'rounded-r-lg'}"
    style="--tint: {tint}"
  >
    <!-- Fixed tracks, as on the yearbook covers, so a photo's own size never moves the others.
         The tiling follows the count -- one fills the cover, two stack, three put the first
         across the top -- because a short trip with a half-empty 2x2 looks unfinished. -->
    <div
      class="absolute inset-0 grid opacity-45 {book.cover.length <= 1
        ? 'grid-cols-1 grid-rows-1'
        : book.cover.length === 2
          ? 'grid-cols-1 grid-rows-2'
          : 'grid-cols-2 grid-rows-2'}"
    >
      {#each book.cover as photo, i (photo.id)}
        <div
          class="relative min-h-0 min-w-0 overflow-hidden"
          class:col-span-2={book.cover.length === 3 && i === 0}
          style="background-color: {photo.hex}"
        >
          <img
            src={photo.src}
            alt=""
            aria-hidden="true"
            decoding="sync"
            class="absolute inset-0 size-full object-cover"
          />
        </div>
      {/each}
    </div>

    <div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/55"></div>
    <div class="spine absolute inset-y-0 left-0 {small ? 'w-2' : 'w-3'}"></div>

    <div class="relative flex h-full flex-col justify-between {small ? 'p-2.5 pl-3.5' : 'p-4 sm:p-5'}">
      <div class="flex items-start justify-between gap-1">
        <p class="font-semibold tracking-[0.18em] text-white/70 uppercase {small ? 'text-[8px]' : 'text-[10px]'}">
          Trip
        </p>
        {#if showStatus && (book.published || book.locked)}
          <span
            class="inline-flex items-center gap-0.5 rounded-sm bg-white/15 px-1 py-px text-[8px] font-semibold tracking-wide text-white/85 uppercase"
            data-testid="trip-status"
          >
            {#if book.published}Published{:else}<Lock class="size-2" /> Locked{/if}
          </span>
        {/if}
      </div>

      <div class="min-w-0">
        <p
          class="book-title leading-tight font-black break-words text-white {small
            ? 'line-clamp-3 text-base'
            : 'line-clamp-4 text-2xl sm:text-3xl'}"
        >
          {book.name}
        </p>
        <p class="mt-1 text-white/75 {small ? 'text-[9px] leading-snug' : 'text-xs'}">
          {dateRange(book.startDate, book.endDate)}
        </p>
        <p class="mt-1 tracking-wide text-white/55 {small ? 'text-[9px]' : 'text-[11px]'}">
          {book.count}
          {basicPlural('photo', book.count)}
        </p>
      </div>
    </div>
  </div>
</a>

<style>
  .book-title {
    font-family: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, 'Times New Roman',
      serif;
    font-feature-settings: 'lnum' 1;
  }

  /* The same cloth as a yearbook cover: the trip's own hue, pushed deep and saturated. */
  .book-cover {
    background-color: var(--tint);
    background-color: oklch(from var(--tint) 0.34 min(calc(c * 4), 0.17) h);
  }

  .spine {
    background: linear-gradient(
      to right,
      rgb(0 0 0 / 0.45),
      rgb(0 0 0 / 0.15) 60%,
      rgb(255 255 255 / 0.12)
    );
  }
</style>
