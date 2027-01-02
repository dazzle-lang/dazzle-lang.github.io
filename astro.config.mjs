// @ts-check
import fs from 'node:fs';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { base, channel, withBase } from './scripts/channel.mjs';

const SITE = 'https://dazzle-lang.github.io';
const DESCRIPTION =
	'Dazzle is a light, safe systems language with checked reference validity and automatic memory placement. It builds fast and uses C libraries directly.';

// Copied from the Dazzle repository's VS Code extension by `scripts/sync.mjs`, so code
// blocks tagged `dz` are highlighted by the same grammar the editor uses.
const grammar = new URL('./generated/dazzle.tmLanguage.json', import.meta.url);
if (!fs.existsSync(grammar)) {
	throw new Error('generated/ is missing: run `npm run sync` (it needs a Dazzle checkout).');
}
const dazzle = { ...JSON.parse(fs.readFileSync(grammar, 'utf8')), name: 'dazzle', aliases: ['dz'] };

/**
 * Pages are written with links from the site's root, `/tour/safety/`, whichever Dazzle they
 * document, and the development docs are served under `/next/` (scripts/channel.mjs). So once
 * the pages are built, every root-relative link and image left in them gets the build's base.
 * What Starlight writes itself, the sidebar and its assets, has it already and is left as it
 * is; so is a link marked `data-other-version`, which leads to the other version's docs on
 * purpose. `astro dev` serves at the root, where the links are right as written.
 */
function linksUnderBase() {
	const under = (tag) =>
		/\bdata-other-version\b/.test(tag)
			? tag
			: tag.replace(/(\s(?:href|src))="(\/[^"]*)"/g, (_, name, url) => `${name}="${withBase(url)}"`);
	return eachPage((html) => html.replace(/<(?:a|img|source|link)\b[^>]*>/g, under));
}

/**
 * On a release's site the pages under `/project/` are today's (scripts/sync.mjs): the plan,
 * the status and the release notes speak of the language as it is being built. So where
 * their own text links to the tour or the spec, it means the development docs, which may
 * have pages and sections the release does not.
 */
function projectLinksToNext() {
	const next = (tag) => tag.replace(/(\shref)="(\/(?:tour|spec|start|compare|playground)\/[^"]*)"/g, '$1="/next$2"');
	// The roadmap is the plan for the next release, written on the development docs alone, so
	// a link to it from any page of a release's site goes there.
	const roadmap = (html) => html.replace(/(\shref)="(\/project\/roadmap\/[^"]*)"/g, '$1="/next$2"');
	return eachPage((html, page) => {
		html = roadmap(html);
		if (!page.startsWith('project/')) return html;
		// The page's own text: after Starlight's header and sidebar, before its footer.
		const from = html.indexOf('sl-markdown-content');
		const to = html.indexOf('<footer', from);
		if (from < 0 || to < 0) return html;
		return html.slice(0, from) + html.slice(from, to).replace(/<a\b[^>]*>/g, next) + html.slice(to);
	});
}

/** An integration that rewrites every built page: `change(html, 'tour/safety/index.html')`. */
function eachPage(change) {
	const walk = (dir, root) => {
		for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
			const file = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
			if (entry.isDirectory()) walk(file, root);
			else if (entry.name.endsWith('.html')) {
				const html = fs.readFileSync(file, 'utf8');
				fs.writeFileSync(file, change(html, file.pathname.slice(root.pathname.length)));
			}
		}
	};
	return { name: 'each-page', hooks: { 'astro:build:done': ({ dir }) => walk(dir, dir) } };
}

/**
 * The sidebar's pages that this checkout has. `master` and the `release` branch share this
 * file, and a release is frozen before a page written since (a tour of what is not released
 * yet), which Starlight would refuse to build a link to.
 */
function pages(items) {
	const docs = new URL('./src/content/docs/', import.meta.url);
	return items.filter(
		(item) => typeof item !== 'string' || ['.md', '.mdx'].some((ext) => fs.existsSync(new URL(item + ext, docs))),
	);
}

// `astro dev` serves the pages at the root whichever version they are.
const served = process.argv.includes('dev') ? '' : base;

export default defineConfig({
	site: SITE,
	...(served ? { base: served } : {}),
	integrations: [
		...(served ? [linksUnderBase()] : []),
		...(channel === 'release' ? [projectLinksToNext()] : []),
		starlight({
			title: 'Dazzle',
			description: DESCRIPTION,
			logo: { light: './src/assets/wordmark-light.svg', dark: './src/assets/wordmark-dark.svg', alt: 'Dazzle', replacesTitle: true },
			favicon: '/favicon.svg',
			social: [{ icon: 'github', label: 'Dazzle on GitHub', href: 'https://github.com/dazzle-lang/Dazzle' }],
			// Hand-written pages are edited here; the spec's pages set their own `editUrl`,
			// pointing at the Dazzle repository they come from.
			editLink: { baseUrl: 'https://github.com/dazzle-lang/dazzle-lang.github.io/edit/master/' },
			// Every page says when it last changed, so a reader can tell how current it is: a
			// hand-written page from this repository's history, a generated one from the
			// Dazzle repository's, which `scripts/sync.mjs` writes into its frontmatter. The
			// benchmarks page's follows the newest run it shows (`src/routeData.ts`).
			lastUpdated: true,
			routeMiddleware: './src/routeData.ts',
			components: {
				Hero: './src/components/HomeHero.astro',
				// Which Dazzle the pages are about: a notice on the development docs, and
				// the way from one version to the other in the header.
				Banner: './src/components/VersionBanner.astro',
				SocialIcons: './src/components/VersionLinks.astro',
				// The phone's menu button, made to close in Safari before 17.
				MobileMenuToggle: './src/components/MenuToggle.astro',
			},
			customCss: ['@fontsource-variable/archivo/wdth.css', '@fontsource-variable/jetbrains-mono/wght.css', './src/styles/custom.css'],
			expressiveCode: { shiki: { langs: [dazzle] }, styleOverrides: { borderRadius: '0.25rem', frames: { shadowColor: 'transparent' } } },
			head: [
				// For a browser that shows no SVG icon.
				{ tag: 'link', attrs: { rel: 'icon', type: 'image/png', sizes: '64x64', href: withBase('/favicon.png') } },
				// The development docs repeat most of a release's pages, and a search engine
				// should send a reader to the release's.
				...(channel === 'next' ? [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }] : []),
				// Google Search Console's proof that the site is ours.
				{ tag: 'meta', attrs: { name: 'google-site-verification', content: 'xpROJdr54LXtj4ZU42-KfJrLbymNsMIGi_1tUO_-Ml0' } },
				{ tag: 'meta', attrs: { property: 'og:image', content: `${SITE}/og.png` } },
				{ tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
				{ tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
				{ tag: 'meta', attrs: { property: 'og:image:alt', content: 'Dazzle programming language.' } },
				{ tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
				{ tag: 'meta', attrs: { name: 'twitter:image', content: `${SITE}/og.png` } },
			],
			sidebar: [
				{
					label: 'Start here',
					items: pages([
						'start/why-dazzle',
						'start/install',
						'start/first-program',
						{ label: 'Playground', link: '/playground/' },
						'start/agents',
					]),
				},
				{
					label: 'Tour',
					items: pages([
						'tour/overview',
						'tour/ownership',
						'tour/references',
						'tour/memory-placement',
						'tour/threads',
						'tour/safety',
						'tour/errors',
						'tour/types-and-generics',
						'tour/modules',
						'tour/cpp-interop',
						'tour/macros',
						'tour/standard-library',
						'tour/tooling',
					]),
				},
				{
					label: 'Specification',
					collapsed: true,
					items: [{ autogenerate: { directory: 'spec' } }],
				},
				{
					label: 'Project',
					items: pages([
						'project/status',
						'project/whats-new',
						// Written by the sync on the development docs alone, so a release's
						// sidebar leaves it out (`pages`).
						'project/roadmap',
						'project/benchmarks',
						{ label: 'Contributing', link: 'https://github.com/dazzle-lang/Dazzle/blob/master/CONTRIBUTING.md' },
						{ label: 'Backlog', link: 'https://github.com/dazzle-lang/Dazzle/blob/master/docs/tasks.md' },
					]),
				},
			],
		}),
	],
});
