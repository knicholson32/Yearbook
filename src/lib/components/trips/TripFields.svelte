<script lang="ts">
  /** Name, dates and photo target: the fields shared by creating and editing a trip. */
  interface Props {
    name?: string;
    startDate?: string;
    endDate?: string;
    photosPerDay?: number | null;
  }

  let { name = '', startDate = '', endDate = '', photosPerDay = null }: Props = $props();

  // Local copies, so the end date can follow the start date without fighting the props.
  let start = $state('');
  let end = $state('');
  $effect.pre(() => {
    start = startDate;
    end = endDate;
  });

  const input =
    'mt-1 block w-full rounded-md bg-white px-3 py-1.5 text-sm text-gray-900 outline outline-gray-300 focus:outline-2 focus:outline-sky-500 dark:bg-white/5 dark:text-white dark:outline-white/10 dark:[color-scheme:dark]';
</script>

<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
  <label class="block">
    <span class="text-xs font-medium text-gray-500 dark:text-gray-400">Name</span>
    <input name="name" value={name} required maxlength="120" placeholder="Summer at the lake" data-testid="trip-name-input" class={input} />
  </label>
  <label class="block">
    <span class="text-xs font-medium text-gray-500 dark:text-gray-400">First day</span>
    <input
      name="startDate"
      type="date"
      bind:value={start}
      onchange={() => { if (end === '' || end < start) end = start; }}
      required
      data-testid="trip-start"
      class={input}
    />
  </label>
  <label class="block">
    <span class="text-xs font-medium text-gray-500 dark:text-gray-400">Last day</span>
    <input name="endDate" type="date" bind:value={end} min={start} required data-testid="trip-end" class={input} />
  </label>
  <label class="block">
    <span class="text-xs font-medium text-gray-500 dark:text-gray-400">Photos per day</span>
    <input
      name="photosPerDay"
      type="number"
      min="1"
      max="100"
      value={photosPerDay ?? ''}
      placeholder="No target"
      data-testid="trip-target"
      class={input}
    />
  </label>
</div>
