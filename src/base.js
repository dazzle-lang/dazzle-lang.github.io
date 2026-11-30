// Links from one version of the docs to itself, and to the other.
//
// The site is built twice (scripts/channel.mjs): a release's docs at the root, and the
// development docs under `/next/`. A page's own links get the base in astro.config.mjs; a
// component that builds one from a prop or a name uses `withBase` here.

import docs from '../generated/docs.json';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** A root-relative path as this build serves it; anything else as it is. */
export function withBase(url) {
	if (!BASE || !url.startsWith('/') || url.startsWith('//')) return url;
	return url === BASE || url.startsWith(`${BASE}/`) ? url : BASE + url;
}

/** Whether `pathname` is this build's home page. */
export function isHome(pathname) {
	return pathname.replace(/\/$/, '') === BASE;
}

/** Which Dazzle these pages are about: `{ channel, ref, release, released, revision }`. */
export { docs };

/** The page at `pathname` in the other version's docs: the release's for `/next/…`, and back. */
export function inOtherVersion(pathname) {
	const page = BASE && pathname.startsWith(BASE) ? pathname.slice(BASE.length) || '/' : pathname;
	return docs.channel === 'next' ? page : `/next${page}`;
}

/** The other version's home page, where its copy of this page may not exist. */
export const otherHome = docs.channel === 'next' ? '/' : '/next/';
