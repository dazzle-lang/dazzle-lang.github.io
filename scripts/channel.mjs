// Which Dazzle this checkout of the site documents, and where it is served.
//
// `dazzle.ref` at the repository's root names it: `master` on this repository's `master`
// branch, which documents the language as it is being built and is served under `/next/`;
// a release's tag, `v0.2.0`, on the `release` branch, which is frozen at that release and is
// served at the root, since it is what someone who has just installed `dz` has.
//
// The deploy builds both and puts one inside the other. Nothing else differs between the
// two branches but their pages, so a fix to the site's code goes to both unchanged.

import fs from 'node:fs';
import path from 'node:path';

const SITE = path.resolve(import.meta.dirname, '..');

/** `master`, or a release's tag. */
export const ref = fs.readFileSync(path.join(SITE, 'dazzle.ref'), 'utf8').trim();

/** `next` for the development docs, `release` for a release's. */
export const channel = ref === 'master' ? 'next' : 'release';

/** The path the build is served under, with no trailing slash: `/next`, or nothing. */
export const base = channel === 'next' ? '/next' : '';

/** A root-relative path as this build serves it; anything else as it is. */
export function withBase(url) {
	if (!base || !url.startsWith('/') || url.startsWith('//')) return url;
	return url === base || url.startsWith(`${base}/`) ? url : base + url;
}
