import { defineRouteMiddleware } from '@astrojs/starlight/route-data';

// The benchmarks page's date follows the newest run it shows. Its numbers come from the
// Dazzle repository as the site is built (`scripts/sync.mjs`), so a run recorded there
// changes the page without changing its source here, and the date Starlight reads from this
// repository's history would stay on the last edit to the prose. The page is dated by
// whichever is newer: that edit, or the newest run among the releases', the Linux and
// Windows runs and the memory tables. A run records the day it was made, not its time zone,
// so it counts from the start of that day.
const RUNS: Record<string, { date?: string }> = import.meta.glob(
	[
		'./data/benchmarks/*.json',
		'../generated/benchmarks/*.json',
		'../generated/benchmarks-windows/*.json',
		'../generated/memory/*.json',
	],
	{ import: 'default', eager: true },
);
const newestRun = Object.values(RUNS)
	.map((run) => (run.date ? new Date(`${run.date}T00:00:00Z`) : null))
	.filter((d): d is Date => d !== null && !Number.isNaN(d.getTime()))
	.reduce<Date | undefined>((a, d) => (a && a >= d ? a : d), undefined);

export const onRequest = defineRouteMiddleware((context) => {
	const route = context.locals.starlightRoute;
	if (route.id !== 'project/benchmarks' || !newestRun) return;
	if (!route.lastUpdated || route.lastUpdated < newestRun) route.lastUpdated = newestRun;
});
