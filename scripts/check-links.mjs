// Checks every internal link in the built site: the page must exist and, when the link
// names a heading, the page must have that id. Run after `npm run build`.
//
// The § links in the spec are computed by scripts/sync.mjs from heading text, so this is
// what catches the day Astro's heading ids and the sync script's stop agreeing.

import fs from 'node:fs';
import path from 'node:path';
import { base as built, channel } from './channel.mjs';

// `--whole <dir>` checks the site as it is deployed, a release's pages with the development
// docs under next/ inside them: every link is then to a page that is there, the ones from
// one version to the other included.
const whole = process.argv.indexOf('--whole');
const DIST = path.resolve(whole < 0 ? path.join(import.meta.dirname, '../dist') : process.argv[whole + 1]);
const base = whole < 0 ? built : '';
const pages = new Map(); // "/spec/06-…/" -> Set of ids

for (const file of walk(DIST)) {
	if (!file.endsWith('.html')) continue;
	const rel = '/' + path.relative(DIST, file).split(path.sep).join('/');
	const url = rel.replace(/index\.html$/, '').replace(/\.html$/, '/');
	const ids = new Set([...read(file).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
	pages.set(url, ids);
}

const broken = [];
for (const [url] of pages) {
	const html = read(path.join(DIST, url, 'index.html'), true) ?? '';
	for (const [tag, href] of html.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>/g)) {
		if (!href.startsWith('/') || href.startsWith('//')) continue;
		// The development docs are served under a base, which is not in dist/'s paths. A
		// link out of it is to the other version of the docs, built apart from this one.
		// To this page in the other version, which may not have it: the link's own script
		// goes to that version's home then (src/components/VersionLinks.astro).
		if (/\bdata-other-version\b/.test(tag)) continue;
		// One version's build has no page of the other's to check a link against.
		if (whole < 0 && channel === 'release' && (href === '/next' || href.startsWith('/next/'))) continue;
		if (base && href !== base && !href.startsWith(`${base}/`)) {
			broken.push(`${url}: ${href} (outside ${base}/)`);
			continue;
		}
		const [address, hash] = href.slice(base.length).split('#');
		const [p] = address.split('?');
		const target = p.endsWith('/') ? p : `${p}/`;
		if (/\.[a-z0-9]+\/$/i.test(target) && fs.existsSync(path.join(DIST, p))) continue; // a file
		const ids = pages.get(target);
		if (!ids) broken.push(`${url}: ${href} (no such page)`);
		else if (hash && !ids.has(decodeURIComponent(hash))) broken.push(`${url}: ${href} (no such heading)`);
	}
}

if (broken.length) {
	console.error(`${broken.length} broken internal links:\n  ${[...new Set(broken)].join('\n  ')}`);
	process.exit(1);
}
console.log(`check: every internal link on ${pages.size} pages resolves`);

function* walk(dir) {
	for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, e.name);
		if (e.isDirectory()) yield* walk(p);
		else yield p;
	}
}

function read(file, optional = false) {
	if (optional && !fs.existsSync(file)) return null;
	return fs.readFileSync(file, 'utf8');
}
