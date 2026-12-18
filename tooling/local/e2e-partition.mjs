import { spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const weights = JSON.parse(readFileSync(new URL("./e2e-weights.json", import.meta.url), "utf8"));

function playwright(args) {
	// File-backed capture also works in workers where subprocess pipes are forbidden.
	const directory = mkdtempSync(join(tmpdir(), "e2e-discovery-"));
	const descriptors = [];
	try {
		const stdout = join(directory, "stdout");
		const stderr = join(directory, "stderr");
		descriptors.push(openSync(stdout, "w"), openSync(stderr, "w"));
		const result = spawnSync("pnpm", ["exec", "playwright", "test", ...args], {
			cwd: repository,
			stdio: ["ignore", ...descriptors],
		});
		if (result.error) throw result.error;
		const output = readFileSync(stdout, "utf8");
		if (result.status !== 0)
			throw new Error(`Playwright exited ${result.status}: ${readFileSync(stderr, "utf8")}\n${output}`);
		return output;
	} finally {
		for (const descriptor of descriptors) closeSync(descriptor);
		rmSync(directory, { recursive: true, force: true });
	}
}

export function discoverTests(args = []) {
	const report = JSON.parse(playwright(["--list", "--reporter=json", ...args]));
	if (report.errors?.length) throw new Error(JSON.stringify(report.errors));
	const tests = [];
	function visit(suite, parents = []) {
		// File suites supply the file separately; nested suites are describe titles.
		const titlePath = suite.column ? [...parents, suite.title] : parents;
		for (const spec of suite.specs ?? [])
			for (const test of spec.tests)
				tests.push({
					id: `${spec.id}:${test.projectName}`,
					file: spec.file,
					titlePath: [...titlePath, spec.title],
					project: test.projectName,
				});
		for (const child of suite.suites ?? []) visit(child, titlePath);
	}
	for (const suite of report.suites) visit(suite);
	if (!tests.length) throw new Error("Playwright discovered no tests");
	return tests;
}

export function partitionTests(tests, count, timing = weights) {
	if (!Number.isInteger(count) || count < 1) throw new Error("Partition count must be a positive integer");
	if (new Set(tests.map((test) => test.id)).size !== tests.length) throw new Error("Duplicate test discovery identity");
	const groups = new Map();
	for (const test of tests) {
		// Preserve file setup; split slow shell journeys and account locale/viewport inventories.
		const key =
			test.file === "cross-shell-motion.spec.ts"
				? `${test.file}:${test.id}`
				: test.file === "account-consistency.spec.ts"
					? `${test.project}:${test.file}:${test.titlePath[0]}`
					: `${test.project}:${test.file}`;
		const group = groups.get(key) ?? { key, tests: [], seconds: 0 };
		const measured = timing.specs[test.file];
		group.seconds += measured ? measured.seconds / measured.tests : timing.defaultTestSeconds;
		group.tests.push(test);
		groups.set(key, group);
	}
	const bins = Array.from({ length: count }, (_, index) => ({
		tests: [],
		seconds: (timing.runtimeSuites ?? [])
			.filter((suite) => suite.shard === index + 1)
			.reduce((sum, suite) => sum + suite.seconds, 0),
	}));
	for (const group of [...groups.values()].sort((a, b) => b.seconds - a.seconds || a.key.localeCompare(b.key, "en"))) {
		// Spread split files across distinct shards while there are shards available.
		const { file } = group.tests[0];
		const separate = file === "cross-shell-motion.spec.ts" || file === "account-consistency.spec.ts";
		const unused = separate ? bins.filter((bin) => !bin.tests.some((test) => test.file === file)) : bins;
		const candidates = unused.length ? unused : bins;
		const bin = candidates.reduce((best, candidate) => (candidate.seconds < best.seconds ? candidate : best));
		bin.tests.push(...group.tests);
		bin.seconds += group.seconds;
	}
	return bins;
}

export function testList(bin) {
	return bin.tests.map((test) => `[${test.project}] › ${test.file} › ${test.titlePath.join(" › ")}`).join("\n") + "\n";
}

/** CI and local partition reproduction run the same synthetic suites and preserve separate artifacts. */
export function runtimeCommands(selected, args, timing = weights) {
	const forwarded = [];
	let output = "test-results/browser";
	for (let index = 0; index < args.length; index++) {
		if (args[index] === "--output") output = args[++index];
		else if (args[index].startsWith("--output=")) output = args[index].slice("--output=".length);
		else forwarded.push(args[index]);
	}
	return (timing.runtimeSuites ?? [])
		.filter((suite) => suite.shard === selected)
		.map((suite) => [
			"exec",
			"playwright",
			"test",
			"--config",
			suite.config,
			...(suite.playwrightShard ? [`--shard=${suite.playwrightShard}`] : []),
			...forwarded,
			"--output",
			join(output, suite.output),
		]);
}

function main() {
	const [selection = "all", total = "10", ...args] = process.argv.slice(2);
	const count = Number(total);
	const selected = Number(selection);
	if (selection !== "all" && (!Number.isInteger(selected) || selected < 1 || selected > count))
		throw new Error("Usage: e2e-partition.mjs <all|partition> <count> [Playwright options]");
	const bins = partitionTests(discoverTests(), count);
	for (const [index, bin] of bins.entries())
		console.info(
			`Bin ${index + 1}/${count}: ${Math.round(bin.seconds)}s estimated; ${bin.tests.length} tests; ${[...new Set(bin.tests.map((test) => test.file + (test.file === "cross-shell-motion.spec.ts" ? ` (${test.titlePath[0].split(" ")[0]})` : "")))].join(", ")}`,
		);
	if (selection === "all") return;
	const bin = bins[selected - 1];
	const commands = runtimeCommands(selected, args);
	if (!bin.tests.length && !commands.length) throw new Error("Selected partition is empty");
	if (bin.tests.length) {
		const directory = mkdtempSync(join(tmpdir(), "e2e-partition-"));
		try {
			const path = join(directory, "tests.txt");
			writeFileSync(path, testList(bin));
			const result = spawnSync("pnpm", ["exec", "playwright", "test", "--test-list", path, ...args], {
				cwd: repository,
				stdio: "inherit",
			});
			if (result.error) throw result.error;
			process.exitCode = result.status ?? 1;
			if (process.exitCode !== 0) return;
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	}
	for (const command of commands) {
		const runtime = spawnSync("pnpm", command, { cwd: repository, stdio: "inherit" });
		if (runtime.error) throw runtime.error;
		process.exitCode = runtime.status ?? 1;
		if (process.exitCode !== 0) return;
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
