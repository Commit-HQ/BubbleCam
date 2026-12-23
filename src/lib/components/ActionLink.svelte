<script lang="ts">
	import Icon, { type IconName } from './Icon.svelte';

	// A page's main action: an ink pill with its icon in a coral circle, the shutter's colour.
	let { href, label, icon }: { href: string; label: string; icon: IconName } = $props();
</script>

<a
	class="inline-flex min-h-11 items-center gap-2 rounded-full bg-ink py-1.5 pr-1.5 pl-4 font-display font-semibold text-white shadow-xl shadow-ink/25 hover:-translate-y-0.5 motion-safe:transition-transform"
	{href}
>
	{label}
	<span class="grid size-8 shrink-0 place-items-center rounded-full bg-coral text-white">
		<Icon name={icon} class="size-4" />
	</span>
</a>
