// Copies the language spec and the next release's plan out of the Dazzle repository and
// turns them into Starlight pages, so the site is never a second copy anyone has to keep in
// sync.
//
// The milestones are not shown (the user's call, 2026-12-09): spec §19's table read as
// features missing, so it is not a page, and a `§19` in the spec's prose stays text. The plan
// for the next release, docs/roadmap.md, is a page on the development docs only, `/next/`,
// which always shows it; a release's site, frozen at its tag, has none.
//
// The design decisions are not copied. Each is the record of a question as it was settled
// on its day, and some were changed since, so a page of them reads as the language where it
// is only its history. The spec says what the language is; what it cites, `D-NNNN`, is a
// link to that file in the repository.
//
//   DAZZLE_REPO=../Dazzle node scripts/sync.mjs
//
// What it changes on the way:
// - the `# N. Title` heading becomes the page's frontmatter title;
// - each page is dated by the last commit to its source there, since the copy here is in
//   no history of its own;
// - links between spec files point at the site's pages, and links to anything else in the
//   repository point at GitHub;
// - every `§N.M` in prose becomes a link to that section, and every `D-NNNN` one to the
//   decision's file on GitHub;
// - docs/releases/ becomes the "What's new" page, each release's notes under the one before,
//   and on the development docs the changelog's rows since the last release head it;
// - docs/roadmap.md becomes the roadmap page on the development docs, its task cells status
//   badges read from the task files, and each part's open rows are written for the page
//   that lists what is not built yet;
// - the VS Code extension's grammar is copied so `dz` code blocks are highlighted;
// - `dz` is built for WASI and copied, for the playground to run in the browser;
// - each example's screenshot is copied to public/examples/, for the landing page's gallery;
// - the installers are copied to public/, for the install page's one-liners.
//
// Everything it writes is generated and ignored by git.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import GithubSlugger from 'github-slugger';
import { channel, ref } from './channel.mjs';

const SITE = path.resolve(import.meta.dirname, '..');
/** The Dazzle repository: its history dates the pages, and a release is read out of it. */
const CHECKOUT = path.resolve(process.env.DAZZLE_REPO ?? '../Dazzle');
/** The commit this site documents: the checkout as it stands, or the release `dazzle.ref` names. */
const REV = ref === 'master' ? 'HEAD' : ref;
/** The tree the pages are read from, and `dz` is built in. */
const REPO = sourceTree();
/** The tree `read` reads, and the commit that dates a page: these, or today's inside `today`. */
let tree = REPO;
let at = REV;
const GITHUB = 'https://github.com/dazzle-lang/Dazzle';
/** Where a link to a file in the repository points: a release's own files, for a release. */
const BRANCH = ref;
/** Where "Edit page" goes: a page is edited on `master`, whichever release shows it. */
const EDIT = 'master';
const DOCS = path.join(SITE, 'src/content/docs');
const OUT_SPEC = path.join(DOCS, 'spec');
const OUT_DECISIONS = path.join(DOCS, 'decisions');
const OUT_GENERATED = path.join(SITE, 'generated');
/** The spec's roadmap, its milestones: not a page (see the top of this file). */
const ROADMAP_SECTION = '19';

if (!fs.existsSync(path.join(REPO, 'docs/spec/README.md'))) {
	console.error(`sync: no Dazzle checkout at ${CHECKOUT}; set DAZZLE_REPO to one.`);
	process.exit(1);
}

/**
 * `master` is read from the checkout as it stands, uncommitted changes and all, so a session
 * that changes the language sees its pages before it commits. A release is read from its
 * tag: the checkout itself where that is what it has out (the deploy's), or else the tag's
 * files written out under `.cache/`, once, where `dz` is then built too.
 */
function sourceTree() {
	if (ref === 'master') return CHECKOUT;
	const at = (rev) =>
		spawnSync('git', ['-C', CHECKOUT, 'rev-parse', '--verify', '--quiet', `${rev}^{commit}`], { encoding: 'utf8' }).stdout.trim();
	const wanted = at(ref);
	if (!wanted) {
		console.error(`sync: ${CHECKOUT} has no \`${ref}\`, which dazzle.ref names; fetch its tags.`);
		process.exit(1);
	}
	if (at('HEAD') === wanted) return CHECKOUT;
	const out = path.join(SITE, '.cache', `dazzle-${ref}`);
	if (!fs.existsSync(path.join(out, 'docs/spec/README.md'))) {
		fs.mkdirSync(out, { recursive: true });
		const tar = spawnSync('sh', ['-c', `git -C "${CHECKOUT}" archive ${wanted} | tar -x -C "${out}"`], { stdio: 'inherit' });
		if (tar.status !== 0) {
			console.error(`sync: could not write ${ref} out of ${CHECKOUT}`);
			process.exit(1);
		}
	}
	return out;
}

/**
 * A recorded file of the Dazzle repository's, `rel`, as text: the tree's own, or else the
 * newest version of it committed at or before `REV`, or null where none ever was. For
 * measurements, which a page shows from the last run when the tree has none.
 */
function lastRecorded(rel) {
	const own = path.join(REPO, rel);
	if (fs.existsSync(own)) return fs.readFileSync(own, 'utf8');
	const git = (...args) => spawnSync('git', ['-C', CHECKOUT, ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });
	for (const commit of git('rev-list', REV, '--', rel).stdout.split('\n').filter(Boolean)) {
		const shown = git('show', `${commit}:${rel}`);
		if (shown.status === 0) {
			console.error(`sync: ${rel} is not in ${REV}; showing it as committed at ${commit.slice(0, 8)}`);
			return shown.stdout;
		}
	}
	return null;
}

// ---------------------------------------------------------------------------------------
// Read everything first: the § and D-NNNN maps need every page before any page is written.

const specFiles = fs
	.readdirSync(path.join(REPO, 'docs/spec'))
	.filter((f) => /^\d\d-.*\.md$/.test(f) && !f.startsWith(`${ROADMAP_SECTION}-`))
	.sort();

/** "6.4" -> { page: "/spec/06-…/", anchor: "64-move-semantics" } */
const sections = new Map();
const specPages = specFiles.map((file) => {
	const text = read(`docs/spec/${file}`);
	const slug = file.replace(/\.md$/, '');
	const url = `/spec/${slug}/`;
	const h1 = text.match(/^# (\d+)\. (.+)$/m);
	if (!h1) throw new Error(`sync: ${file} does not start with "# N. Title"`);
	const number = Number(h1[1]);
	sections.set(String(number), { page: url, anchor: '' });

	// Starlight gives every heading an id the way GitHub does, counting repeats per page,
	// so every heading goes through the slugger in order, numbered or not.
	const slugger = new GithubSlugger();
	for (const heading of headings(text)) {
		const anchor = slugger.slug(plainText(heading.text));
		const numbered = heading.text.match(/^(\d+(?:\.\d+)+)\s/);
		if (numbered && heading.level >= 2) sections.set(numbered[1], { page: url, anchor });
	}
	return { file, slug, url, number, title: `${h1[1]}. ${h1[2]}`, text };
});

const decisionFiles = fs
	.readdirSync(path.join(REPO, 'docs/decisions'))
	.filter((f) => /^D-\d{4}-.*\.md$/.test(f))
	.sort();

/** "D-0032" -> { url, title, status } */
const decisions = new Map();
const decisionPages = decisionFiles.map((file) => {
	const raw = read(`docs/decisions/${file}`);
	const { meta, body } = frontmatter(raw, file);
	const slug = file.replace(/\.md$/, '').toLowerCase();
	const url = `${GITHUB}/blob/${BRANCH}/docs/decisions/${file}`;
	const page = { file, slug, url, ...meta, body };
	decisions.set(meta.id, page);
	return page;
});

// ---------------------------------------------------------------------------------------
// Write.

for (const dir of [OUT_SPEC, OUT_GENERATED]) {
	fs.rmSync(dir, { recursive: true, force: true });
	fs.mkdirSync(dir, { recursive: true });
}
// The pages an earlier sync wrote: the decisions, which left the site, and the roadmap, which
// a release's site has none of and the development docs' is written again below.
fs.rmSync(OUT_DECISIONS, { recursive: true, force: true });
fs.rmSync(path.join(DOCS, 'project/roadmap.mdx'), { force: true });

{
	const text = read('docs/spec/README.md');
	const body = text.replace(/^# .*\n+/, '').replace(new RegExp(`^\\| §${ROADMAP_SECTION} \\|.*\\n`, 'm'), '');
	write(path.join(OUT_SPEC, 'index.md'), {
		title: 'The Dazzle language specification',
		description:
			'The specification of the Dazzle programming language: its syntax, types, ownership rules, generics, errors, C++ interop and code generation.',
		sidebar: { label: 'Overview', order: 0 },
		editUrl: `${GITHUB}/edit/${EDIT}/docs/spec/README.md`,
		...updated('docs/spec/README.md'),
	}, transform(body, 'docs/spec'));
}

for (const page of specPages) {
	let body = page.text.replace(/^# .*\n+/, '');
	if (page.number === 18) body = withDecisionLists(body);
	write(path.join(OUT_SPEC, `${page.slug}.md`), {
		title: page.title,
		description: describe(body),
		sidebar: { order: page.number + 1 },
		editUrl: `${GITHUB}/edit/${EDIT}/docs/spec/${page.file}`,
		...updated(`docs/spec/${page.file}`),
	}, transform(body, 'docs/spec'));
}

// What a tour page lists as not built yet is the release's own, where the release has a
// roadmap to read it from; the plan itself is a page on the development docs alone. The
// release notes are about the project today, whichever release the pages around them
// document: a release's site still says what has come out since.
if (fs.existsSync(path.join(REPO, 'docs/roadmap.md'))) writeRoadmap({ page: channel === 'next' });
if (channel === 'release') today(writeWhatsNew);
else writeWhatsNew();

fs.copyFileSync(
	path.join(REPO, 'editors/vscode/syntaxes/dazzle.tmLanguage.json'),
	path.join(OUT_GENERATED, 'dazzle.tmLanguage.json'),
);

// The landing page's gallery shows each example's screenshot, from the examples themselves,
// so a new screenshot reaches the site on the next build.
const OUT_EXAMPLES = path.join(SITE, 'public/examples');
fs.rmSync(OUT_EXAMPLES, { recursive: true, force: true });
fs.mkdirSync(OUT_EXAMPLES, { recursive: true });
let screenshots = 0;
for (const example of fs.readdirSync(path.join(REPO, 'examples'))) {
	const dir = path.join(REPO, 'examples', example);
	if (!fs.statSync(dir).isDirectory()) continue;
	for (const file of fs.readdirSync(dir)) {
		const ext = file.match(/^screenshot\.(png|gif|avif|jpg|webp)$/)?.[1];
		if (!ext) continue;
		fs.copyFileSync(path.join(dir, file), path.join(OUT_EXAMPLES, `${example}.${ext}`));
		screenshots++;
	}
}

// The benchmarks page's newest point: the last whole run recorded in the Dazzle repository
// (`tools/bench_programs.py --record` writes `tests/bench_programs/latest.json`), shown as
// the language as it is being built, so the page follows every recorded run with nothing
// copied by hand. Only on `/next/`: a release's page shows the runs made at the releases,
// in `src/data/benchmarks/`. A run older than the newest of those is left out, since the
// release measured after it says more.
const OUT_BENCH = path.join(OUT_GENERATED, 'benchmarks');
fs.rmSync(OUT_BENCH, { recursive: true, force: true });
const latestRun = path.join(REPO, 'tests/bench_programs/latest.json');
if (channel === 'next' && fs.existsSync(latestRun)) {
	const run = JSON.parse(fs.readFileSync(latestRun, 'utf8'));
	const when = (r) => `${r.date} ${r.time ?? ''}`;
	const released = fs
		.readdirSync(path.join(SITE, 'src/data/benchmarks'))
		.filter((f) => f.endsWith('.json'))
		.map((f) => when(JSON.parse(fs.readFileSync(path.join(SITE, 'src/data/benchmarks', f), 'utf8'))))
		.sort();
	if (run.version !== 'current') {
		console.error(`sync: ${latestRun} is version ${run.version}, not "current"; left out`);
	} else if (released.length && when(run) <= released.at(-1)) {
		console.error(`sync: the last run recorded (${run.date}) is older than the newest release's; left out`);
	} else {
		fs.mkdirSync(OUT_BENCH, { recursive: true });
		fs.writeFileSync(path.join(OUT_BENCH, 'current.json'), JSON.stringify(run));
	}
}
// The last run recorded on Windows, run time and peak memory only (`tools/bench_programs.py
// --runs-only --record` writes `tests/bench_programs/runs-windows.json`), shown in a tab of its
// own beside the Linux run. Read from the tree the pages are, so a release's page shows the
// run its tag holds and `/next/` master's. The tab is never left empty while any run was
// ever recorded (the user's rule, 2026-12-14): the 0.4.1 page showed none because this was
// `/next/` only, though its tag held one. Where the tree has no run, the last one committed
// before it is shown, and the chart's caption names the commit it was measured at.
const OUT_BENCH_WINDOWS = path.join(OUT_GENERATED, 'benchmarks-windows');
fs.rmSync(OUT_BENCH_WINDOWS, { recursive: true, force: true });
const windowsRun = lastRecorded('tests/bench_programs/runs-windows.json');
if (windowsRun) {
	fs.mkdirSync(OUT_BENCH_WINDOWS, { recursive: true });
	fs.writeFileSync(path.join(OUT_BENCH_WINDOWS, 'current.json'), windowsRun);
} else {
	console.error(`sync: no Windows run was ever recorded at or before ${REV}; the tab says so`);
}
// And where regions keep their memory, against the heap and the last release, one run per
// operating system (`tools/bench_memory.py --record` writes `memory-<system>.json`). Read
// from the tree the pages are, so a release's site shows the runs its tag holds.
const OUT_MEMORY = path.join(OUT_GENERATED, 'memory');
fs.rmSync(OUT_MEMORY, { recursive: true, force: true });
const memoryDir = path.join(REPO, 'tests/bench_programs');
for (const file of fs.readdirSync(memoryDir).filter((f) => /^memory-[a-z]+\.json$/.test(f))) {
	fs.mkdirSync(OUT_MEMORY, { recursive: true });
	fs.copyFileSync(path.join(memoryDir, file), path.join(OUT_MEMORY, file));
}

// The installers, served from the site's root so the one-liners on the install page are
// short: `curl -fsSL https://dazzle-lang.github.io/install.sh | sh`. They download the
// latest GitHub release, so the site never carries a compiler of its own. They are the
// repository's as it is today, a release's pages included: a fix to one has to reach them.
for (const file of ['install.sh', 'install.ps1']) {
	fs.copyFileSync(path.join(CHECKOUT, 'install', file), path.join(SITE, 'public', file));
}

// The playground runs the compiler itself in the browser: `dz` built for WASI, from the same
// checkout as the pages. `DAZZLE_WASM` names one already built, to skip cargo.
let wasm = process.env.DAZZLE_WASM;
if (!wasm) {
	const args = ['build', '--release', '-p', 'dz', '--target', 'wasm32-wasip1'];
	const built = spawnSync('cargo', args, { cwd: REPO, stdio: 'inherit' });
	if (built.status !== 0) {
		console.error(
			`sync: \`cargo ${args.join(' ')}\` failed in ${REPO}; the playground needs it ` +
				'(rustup target add wasm32-wasip1), or set DAZZLE_WASM to a built dz.wasm.',
		);
		process.exit(1);
	}
	wasm = path.join(REPO, 'target/wasm32-wasip1/release/dz.wasm');
}
fs.copyFileSync(wasm, path.join(OUT_GENERATED, 'dz.wasm'));

// Which compiler that is, for the playground to say: the language is young and
// changes, so a reader needs to know which `dz` their program met. The playground builds
// from master, between releases, so the commit is what tells it apart. A `DAZZLE_WASM` built elsewhere
// is taken to come from this checkout too.
const git = (...args) => spawnSync('git', ['-C', CHECKOUT, ...args], { encoding: 'utf8' }).stdout?.trim() || null;
const version = fs.readFileSync(path.join(REPO, 'Cargo.toml'), 'utf8').match(/\[workspace\.package\][^[]*?\bversion\s*=\s*"([^"]+)"/)?.[1] ?? null;
fs.writeFileSync(
	path.join(OUT_GENERATED, 'dz-build.json'),
	JSON.stringify({ version, commit: git('rev-parse', '--short', REV), date: git('log', '-1', '--format=%cs', REV) }, null, '\t') + '\n',
);

// Which Dazzle these pages are about, for the header's version and the notice on the
// development docs: the spec's own first line says it, "0.2 (released …), revision 143".
{
	const line = read('docs/spec/README.md').match(/^\*\*Version:\*\*\s*(\S+)\s*\(released ([\d-]+)\),\s*revision (\d+)/m);
	if (!line) throw new Error('sync: docs/spec/README.md does not start with "**Version:** N (released DATE), revision N"');
	fs.writeFileSync(
		path.join(OUT_GENERATED, 'docs.json'),
		JSON.stringify({ channel, ref, release: line[1], released: line[2], revision: Number(line[3]) }, null, '\t') + '\n',
	);
}

console.log(
	`sync: ${specPages.length + 1} spec pages and ${screenshots} screenshots from ${REPO}, and the compiler for the playground`,
);

// ---------------------------------------------------------------------------------------

/**
 * The roadmap page, from docs/roadmap.md, when `page` is set, and for each part of it the rows
 * still open, as generated/open/<part>.md, which a hand-written page imports as its "not built
 * yet" table. A row of a part's `| What | Tasks |` table is done when its cell says so or
 * every task it names is, so a status changes here when a task is closed, and nowhere else.
 */
function writeRoadmap({ page: writePage }) {
	const tasks = new Map();
	for (const file of fs.readdirSync(path.join(tree, 'docs/tasks'))) {
		if (!/^T-\d{4}-.*\.md$/.test(file)) continue;
		const { meta } = frontmatter(read(`docs/tasks/${file}`), file);
		tasks.set(meta.id, { status: meta.status });
	}

	const { meta, body } = frontmatter(read('docs/roadmap.md'), 'docs/roadmap.md');
	// Comments are for whoever edits the file, and MDX would refuse them. A link to the site
	// itself is written in full there, so that it works on GitHub too.
	const text = body.replace(/<!--[\s\S]*?-->\n*/g, '').replaceAll('](https://dazzle-lang.github.io/', '](/');
	const title = text.match(/^# (.+)$/m)?.[1];
	if (!title) throw new Error('sync: docs/roadmap.md has no "# Title"');
	const [intro, ...sections] = text.replace(/^# .*\n+/m, '').split(/^## /m);

	// The site names no task (the user's call, 2026-12-09): a row is planned, working or done.
	// A task is open or done, with nothing between, so a row is working once some of the tasks
	// it names are done and not all, and a part once some of its rows are done or working.
	const variants = { planned: 'default', working: 'caution', done: 'success' };
	const badge = (status) => `<Badge text="${status}" variant="${variants[status]}" />`;
	const slugger = new GithubSlugger();
	const openDir = path.join(OUT_GENERATED, 'open');
	fs.mkdirSync(openDir, { recursive: true });
	const parts = [];
	const out = sections.map((section) => {
		const lines = section.trimEnd().split('\n');
		const name = lines[0].trim();
		const start = lines.findIndex((l) => l.trim() === '| What | Tasks |');
		if (start < 0) return `## ${section.trimEnd()}`;

		let end = start + 2;
		while (lines[end]?.startsWith('|')) end++;
		const rows = lines.slice(start + 2, end).map((line) => {
			const row = line.match(/^\|(.*)\|([^|]*)\|\s*$/);
			const cell = row?.[2].trim();
			if (!cell || !/^(done|T-\d{4}(, T-\d{4})*)$/.test(cell)) {
				throw new Error(`sync: docs/roadmap.md: the Tasks cell is "done" or "T-0001, T-0002": ${line}`);
			}
			const ids = cell === 'done' ? [] : cell.split(', ');
			for (const id of ids) {
				if (!tasks.has(id)) throw new Error(`sync: docs/roadmap.md: ${id} does not exist`);
			}
			const closed = ids.filter((id) => tasks.get(id).status === 'done').length;
			const status = closed === ids.length ? 'done' : closed ? 'working' : 'planned';
			return { what: row[1].trim(), status };
		});

		const statuses = new Set(rows.map((r) => r.status));
		const status =
			statuses.size === 1 && statuses.has('done') ? 'done'
			: statuses.has('done') || statuses.has('working') ? 'working'
			: 'planned';
		const heading = `${parts.length + 1}. ${name}`;
		parts.push(`| ${parts.length + 1} | [${name}](#${slugger.slug(heading)}) | ${badge(status)} |`);

		// Imported into a page as Markdown, where a component cannot be, so the status is a word.
		const open = rows.filter((r) => r.status !== 'done');
		const notBuilt = open.length
			? `| | |\n|---|---|\n${open.map((r) => `| ${r.what} | ${r.status} |`).join('\n')}`
			: 'Everything planned here for this release is built.';
		fs.writeFileSync(
			path.join(openDir, `${new GithubSlugger().slug(name)}.md`),
			`${transform(notBuilt, 'docs')}\n`,
		);

		const table = [
			'| What | Status |',
			'|---|---|',
			...rows.map((r) => `| ${r.what} | ${badge(r.status)} |`),
		];
		return `## ${[heading, ...lines.slice(1, start), ...table, ...lines.slice(end)].join('\n')}`;
	});

	if (!writePage) return;
	const summary = `| | Part | Status |\n|---|---|---|\n${parts.join('\n')}`;
	const page = transform([intro.trim(), summary, ...out].join('\n\n'), 'docs');
	write(path.join(DOCS, 'project/roadmap.mdx'), {
		title,
		description: meta.description,
		editUrl: `${GITHUB}/edit/${EDIT}/docs/roadmap.md`,
		// Its statuses are read from the task files, so a task closed is a change to it.
		...updated('docs/roadmap.md', 'docs/tasks'),
	}, `import { Badge } from '@astrojs/starlight/components';\n\n${page}`);
}

/**
 * "What's new", from docs/releases/<tag>.md: what changed in each release, newest first,
 * which is the history a reader wants, by version. The development docs head it with what
 * has changed since the last release, one line a revision from §21, where the rest of each
 * row is.
 */
function writeWhatsNew() {
	const dir = path.join(tree, 'docs/releases');
	const notes = (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
		.filter((f) => /^v\d+\.\d+\.\d+\.md$/.test(f))
		.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
		.map((f) => read(`docs/releases/${f}`).replaceAll('](https://dazzle-lang.github.io/', '](/').trim());

	const parts = [];
	if (channel === 'next') {
		// The last release's revision is in the spec as that release's tag has it.
		const tag = spawnSync('git', ['-C', CHECKOUT, 'describe', '--tags', '--abbrev=0', '--match', 'v*', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
		const then = tag && spawnSync('git', ['-C', CHECKOUT, 'show', `${tag}:docs/spec/README.md`], { encoding: 'utf8' }).stdout;
		const released = then?.match(/^\*\*Version:\*\*\s*(\S+)\s*\(released [\d-]+\),\s*revision (\d+)/m);
		if (released) {
			const rows = [...read('docs/spec/21-changelog.md').matchAll(/^\| r(\d+) \| ([\d-]+) \| \*\*(.+?)\*\*/gm)]
				.filter((m) => Number(m[1]) > Number(released[2]))
				.map((m) => `- **r${m[1]}**, ${m[2]}: ${m[3]}`);
			if (rows.length) {
				parts.push(
					`## Since ${released[1]}: not released yet\n\n` +
						`What has changed in the language since ${released[1]}, newest first. None of it is in a release: it is what \`dz\` built from \`master\` has. Each line is a row of the [changelog](/spec/21-changelog/), which says the rest.\n\n` +
						rows.join('\n'),
				);
			}
		}
	}
	parts.push(...notes);
	if (!parts.length) parts.push('No release has notes yet.');

	write(path.join(DOCS, 'project/whats-new.md'), {
		title: "What's new",
		description: 'What changed in each release of the Dazzle programming language, newest first.',
		editUrl: false,
		...updated('docs/releases', 'docs/spec/21-changelog.md'),
	}, transform(parts.join('\n\n'), 'docs/releases'));
}

/** Run `f` reading the repository as it is today, not the release the pages document. */
function today(f) {
	const [was, rev] = [tree, at];
	[tree, at] = [CHECKOUT, 'HEAD'];
	try {
		f();
	} finally {
		[tree, at] = [was, rev];
	}
}

function read(rel) {
	// The repository may be checked out with CRLF line endings on Windows.
	return fs.readFileSync(path.join(tree, rel), 'utf8').replace(/\r\n?/g, '\n');
}

/**
 * `{ lastUpdated }` for a page made from `rels`: when any of them last changed in the Dazzle
 * repository. Empty where its history cannot be read, a checkout with no `.git`, and the
 * page then shows no date rather than a wrong one.
 */
function updated(...rels) {
	const log = spawnSync('git', ['log', '-1', '--format=%cI', at, '--', ...rels], { cwd: CHECKOUT, encoding: 'utf8' });
	const when = log.status === 0 ? new Date(log.stdout.trim()) : null;
	return when && !Number.isNaN(when.getTime()) ? { lastUpdated: when } : {};
}

function write(file, meta, body) {
	// A date is written bare, as YAML's own, which is what the page's schema takes.
	const yaml = Object.entries(meta)
		.map(([k, v]) => `${k}: ${v instanceof Date ? v.toISOString() : JSON.stringify(v)}`)
		.join('\n');
	fs.writeFileSync(file, `---\n${yaml}\n---\n\n${body.trim()}\n`);
}

function frontmatter(text, file) {
	const m = text.match(/^---\n([\s\S]*?)\n---\n+/);
	if (!m) throw new Error(`sync: ${file} has no frontmatter`);
	const meta = {};
	for (const line of m[1].split('\n')) {
		const kv = line.match(/^(\w+):\s*(.*)$/);
		if (kv) meta[kv[1]] = kv[2].trim();
	}
	return { meta, body: text.slice(m[0].length) };
}

/** Headings outside fenced code, as { level, text }. */
function headings(text) {
	const out = [];
	let fence = null;
	for (const line of text.split('\n')) {
		const f = line.match(/^\s*(`{3,}|~{3,})/);
		if (f) {
			if (!fence) fence = f[1];
			else if (f[1][0] === fence[0] && f[1].length >= fence.length) fence = null;
			continue;
		}
		if (fence) continue;
		const h = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
		if (h) out.push({ level: h[1].length, text: h[2] });
	}
	return out;
}

/** Markdown inline syntax reduced to the text a reader sees. */
function plainText(md) {
	return md
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/`+([^`]*)`+/g, '$1')
		.replace(/\*\*|__/g, '')
		.replace(/(^|\W)[*_]([^*_]+)[*_](?=\W|$)/g, '$1$2');
}

/** A meta description: the first paragraph of prose, cut to about 155 characters. */
function describe(body) {
	// Prose paragraphs only, and more than one when the first is too short to say much.
	const paragraphs = body
		.split(/\n\s*\n/)
		.map((p) => p.trim())
		.filter((p) => p && !/^(#|\||```|~~~|:::|>|[-*+]\s|\d+\.\s)/.test(p));
	let text = '';
	for (const p of paragraphs) {
		text = `${text} ${plainText(p)}`.replace(/\s+/g, ' ').trim();
		if (text.length >= 100) break;
	}
	text = text.replace(/:$/, '.');
	if (text.length <= 155) return text;
	return `${text.slice(0, 154).replace(/\s+\S*$/, '')}…`;
}

function withDecisionLists(body) {
	const list = (status) =>
		decisionPages
			.filter((d) => d.status === status)
			.map((d) => `- ${d.id}: ${d.title}`)
			.join('\n');
	return body
		.replace(/^The decisions with `status: decided`.*$/m, list('decided'))
		.replace(/^The decisions with `status: open`.*$/m, list('open'));
}

/**
 * Rewrites a page's links and adds § and D-NNNN links, leaving fenced code, code spans,
 * existing links and headings alone. `dir` is the page's folder in the repository, which
 * relative links are resolved against.
 */
function transform(text, dir) {
	const out = [];
	let fence = null;
	let prose = [];
	const flush = () => {
		if (prose.length) out.push(inline(prose.join('\n'), dir));
		prose = [];
	};
	for (const line of text.split('\n')) {
		const f = line.match(/^\s*(`{3,}|~{3,})/);
		if (fence) {
			out.push(line);
			if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = null;
		} else if (f) {
			flush();
			fence = f[1];
			out.push(line);
		} else {
			prose.push(line);
		}
	}
	flush();
	return out.join('\n');
}

function inline(text, dir) {
	let out = '';
	let i = 0;
	let plain = '';
	let headingLine = /^#/.test(text);
	const emitPlain = () => {
		// Link only what is not on a heading line: a link inside a heading is noise.
		out += plain
			.split('\n')
			.map((part, k) => {
				if (k > 0) headingLine = /^#/.test(part);
				return headingLine ? part : crossReference(part);
			})
			.join('\n');
		plain = '';
	};
	const track = (s) => {
		const nl = s.lastIndexOf('\n');
		if (nl >= 0) headingLine = /^#/.test(s.slice(nl + 1));
	};
	while (i < text.length) {
		const ch = text[i];
		if (ch === '`') {
			const run = text.slice(i).match(/^`+/)[0];
			// A code span closes on a run of exactly as many backticks, within its paragraph.
			const rest = text.slice(i + run.length);
			const close = new RegExp(`(?<!\`)${run}(?!\`)`).exec(rest);
			const blank = rest.search(/\n\s*\n/);
			if (close && (blank < 0 || close.index < blank)) {
				const span = run + rest.slice(0, close.index + run.length);
				emitPlain();
				// A status marker, `[DECIDED — §18.53]`, links to the decision it cites.
				const marker = !headingLine && span.match(/^`\[(?:DECIDED|PROPOSED|OPEN)\b[^`]*?(§[\d.]+|D-\d{4})/);
				const target = marker && (marker[1].startsWith('§')
					? section(marker[1].slice(1))
					: decisions.get(marker[1])?.url);
				out += target ? `[${span}](${target})` : span;
				track(span);
				i += span.length;
				continue;
			}
			plain += run;
			i += run.length;
			continue;
		}
		if (ch === '[' || (ch === '!' && text[i + 1] === '[')) {
			const m = text
				.slice(i)
				.match(/^!?\[((?:[^[\]]|\[[^\]]*\])*)\]\(([^)\s]+)((?:\s+"[^"]*")?)\)/);
			if (m) {
				emitPlain();
				const link = `${m[0].startsWith('!') ? '!' : ''}[${m[1]}](${rewriteUrl(m[2], dir)}${m[3]})`;
				out += link;
				track(link);
				i += m[0].length;
				continue;
			}
		}
		plain += ch;
		i += 1;
	}
	emitPlain();
	return out;
}

function crossReference(s) {
	return s
		.replace(/§(\d+(?:\.\d+)*)/g, (whole, num) => {
			const target = section(num);
			return target ? `[${whole}](${target})` : whole;
		})
		.replace(/\bD-(\d{4})\b/g, (whole) => {
			const d = decisions.get(whole);
			return d ? `[${whole}](${d.url})` : whole;
		});
}

/** The URL for a section number, falling back to the nearest enclosing section. */
function section(num) {
	const m = num.match(/^18\.(\d+)$/);
	if (m) {
		const d = decisions.get(`D-${m[1].padStart(4, '0')}`);
		if (d) return d.url;
	}
	let key = num;
	while (key) {
		const s = sections.get(key);
		if (s) return s.anchor ? `${s.page}#${s.anchor}` : s.page;
		key = key.includes('.') ? key.slice(0, key.lastIndexOf('.')) : '';
	}
	return null;
}

function rewriteUrl(url, dir) {
	if (/^[a-z]+:|^#|^\//i.test(url)) return url;
	const [target, hash = ''] = url.split('#');
	const anchor = hash ? `#${hash}` : '';
	const resolved = path.posix.normalize(path.posix.join(dir, target));
	const spec = resolved.match(/^docs\/spec\/(\d\d-[^/]+)\.md$/);
	if (spec) return `/spec/${spec[1]}/${anchor}`;
	if (resolved === 'docs/spec/README.md') return `/spec/${anchor}`;
	const kind = fs.existsSync(path.join(REPO, resolved)) &&
		fs.statSync(path.join(REPO, resolved)).isDirectory() ? 'tree' : 'blob';
	return `${GITHUB}/${kind}/${BRANCH}/${resolved}${anchor}`;
}
