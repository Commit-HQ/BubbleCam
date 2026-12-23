<script lang="ts">
	import { page } from '$app/state';
	import Popped from '#lib/components/Popped.svelte';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import { appPath, pathLocale } from '#lib/paths.ts';

	// An error while the app runs, or an address the app's router doesn't know: back into the app, which an
	// installed app keeps in its window and which is the site's only way in.
	const locale = $derived(pathLocale(page.url.pathname));
</script>

<svelte:head>
	<title>BubbleCam</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="mx-auto flex min-h-dvh max-w-2xl flex-col px-4 sm:px-8">
	<SiteHeader href={appPath(locale)} />
	<main id="main" class="my-auto py-10">
		<Popped {locale} missing={page.status === 404} />
	</main>
</div>
