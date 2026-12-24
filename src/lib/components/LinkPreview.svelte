<script lang="ts">
	import { page } from '$app/state';
	import shareImage from '#lib/assets/share.jpg';
	import { locales, messages, type Locale } from '#lib/i18n/index.ts';
	import { absoluteUrl } from '#lib/project.ts';

	// What messaging apps and social networks show for a link to this page: a title, a few words, and a picture
	// of the studio.
	let { locale, title, description }: { locale: Locale; title: string; description: string } =
		$props();
</script>

<svelte:head>
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="BubbleCam" />
	<meta property="og:title" content="BubbleCam · {title}" />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={absoluteUrl(page.url.pathname)} />
	<meta property="og:locale" content={messages[locale].ogLocale} />
	{#each locales.filter((other) => other !== locale) as other (other)}
		<meta property="og:locale:alternate" content={messages[other].ogLocale} />
	{/each}
	<meta property="og:image" content={absoluteUrl(shareImage)} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="BubbleCam · {messages[locale].title}" />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>
