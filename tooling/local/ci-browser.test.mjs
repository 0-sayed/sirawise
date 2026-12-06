import { readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it, vi } from "vite-plus/test";
import {
	ciBrowserEnvironment,
	ciBrowserWorkers,
	ciBrowserTestCommand,
	cleanupCiBrowserRun,
	createCiBrowserDirectory,
	pruneStaleCiBrowserRuns,
	requireCiBrowserDiskSpace,
} from "./ci-browser.mjs";

it("keeps Chromium singleton sockets within the Unix path limit inside the repository", async () => {
	const directory = await createCiBrowserDirectory();
	try {
		expect(directory.startsWith(fileURLToPath(new URL("../../.cache/", import.meta.url)))).toBe(true);
		expect(Buffer.byteLength(`${directory}/org.chromium.Chromium.123456/SingletonSocket`) + 1).toBeLessThanOrEqual(108);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
});

it("uses one local worker when reproducing a weighted CI partition", () => {
	expect(ciBrowserWorkers({ args: ["--partition=3/10"], cores: 16, freeMemory: 23 * 1024 ** 3 })).toBe(1);
});

it("uses explicitly selected owned ports without changing the default development runtime", () => {
	const env = ciBrowserEnvironment({
		...fixture,
		parent: { ...fixture.parent, E2E_PORT: "3130", E2E_SMTP_PORT: "3133" },
	});
	expect(env).toMatchObject({ APP_URL: "http://localhost:3130", PORT: "3130", E2E_SMTP_PORT: "3133" });
});

it("passes an explicitly configured local design auditor to the owned browser runtime", () => {
	const env = ciBrowserEnvironment({ ...fixture, parent: { ...fixture.parent, IMPECCABLE_BIN: "/tools/impeccable" } });
	expect(env.IMPECCABLE_BIN).toBe("/tools/impeccable");
});

it.each([
	{ E2E_PORT: "0" },
	{ E2E_PORT: "65536" },
	{ E2E_PORT: "3130/path" },
	{ E2E_SMTP_PORT: "invalid" },
	{ E2E_PORT: "3133", E2E_SMTP_PORT: "3133" },
])("rejects invalid or conflicting owned runtime ports: %j", (ports) => {
	expect(() => ciBrowserEnvironment({ ...fixture, parent: { ...fixture.parent, ...ports } })).toThrow(
		"Distinct valid runtime ports required",
	);
});

it("runs weighted CI partitions through the same partitioner as GitHub", () => {
	expect(ciBrowserTestCommand(["--workers=1", "--partition=3/10"])).toEqual([
		"exec",
		"node",
		"tooling/local/e2e-partition.mjs",
		"3",
		"10",
		"--workers=1",
	]);
});

it("preserves ordinary spec selection and native Playwright shards", () => {
	expect(ciBrowserTestCommand(["account-data-rights.spec.ts", "--shard=1/2"])).toEqual([
		"exec",
		"playwright",
		"test",
		"account-data-rights.spec.ts",
		"--shard=1/2",
	]);
});

it.each(["--partition=0/6", "--partition=7/6", "--partition=4"])("rejects invalid %s", (arg) => {
	expect(() => ciBrowserTestCommand([arg])).toThrow("--partition must be N/M");
});

it.each([
	[16, 23, 3],
	[8, 23, 3],
	[7, 23, 3],
	[16, 5, 3],
	[1, 23, 1],
	[16, 1, 1],
])("chooses local workers for %i cores and %i GB of free memory", (cores, gb, expected) => {
	expect(ciBrowserWorkers({ args: [], cores, freeMemory: gb * 1024 ** 3 })).toBe(expected);
});

it.each(["--workers=4", "--workers", "-j", "-j4", "-j=4"])("preserves explicit %s", (arg) => {
	expect(ciBrowserWorkers({ args: [arg, "4"], cores: 16, freeMemory: 23 * 1024 ** 3 })).toBeNull();
});

it("leaves GitHub Actions worker selection unchanged", () => {
	expect(ciBrowserWorkers({ args: [], githubActions: "true", cores: 16, freeMemory: 23 * 1024 ** 3 })).toBeNull();
	expect(ciBrowserWorkers({ args: [], githubActions: "false", cores: 8, freeMemory: 23 * 1024 ** 3 })).toBe(3);
});

const fixture = {
	parent: {
		PATH: "/fixture/bin",
		HOME: "/fixture",
		PLAYWRIGHT_CHANNEL: "chrome",
		E2E_REUSE_SERVER: "true",
		GOOGLE_CLIENT_SECRET: "synthetic",
		FLAG_ENABLE_GUEST_LOGIN: "true",
	},
	databaseUrl: "postgresql://runtime:synthetic@localhost/fresh_test",
	migrationUrl: "postgresql://migration:synthetic@localhost/fresh_test",
	directory: "/tmp/fresh-ci-browser",
};
it("keeps launched browser temporary files in the synthetic run directory", () => {
	expect(ciBrowserEnvironment({ ...fixture, parent: { ...fixture.parent, TMPDIR: "/external" } }).TMPDIR).toBe(
		fixture.directory,
	);
});
it("writes JUnit directly into the owned directory regardless of the Playwright configuration path", () => {
	const env = ciBrowserEnvironment({
		...fixture,
		parent: { ...fixture.parent, PLAYWRIGHT_JUNIT_OUTPUT_FILE: "/external.xml" },
	});
	expect(env.PLAYWRIGHT_JUNIT_OUTPUT_FILE).toBe(`${fixture.directory}/junit.xml`);
});
it("preloads isolation for child builds and production runtimes without inherited Node options", () => {
	const env = ciBrowserEnvironment({ ...fixture, parent: { ...fixture.parent, NODE_OPTIONS: "--require /private" } });
	expect(env.NODE_OPTIONS).toMatch(/^--import=file:.*\/tooling\/local\/test-isolation\.mjs$/u);
	expect(env.NODE_OPTIONS).not.toContain("/private");
	expect(env.TEST_INFERENCE_ISOLATION).toBe("true");
	expect(env).not.toHaveProperty("NODE_ENV");
});
it("ignores inherited browser, server, provider and product overrides", () => {
	const env = ciBrowserEnvironment(fixture);
	expect(env).toMatchObject({
		CI: "true",
		TZ: "UTC",
		LANG: "C.UTF-8",
		LC_ALL: "C.UTF-8",
		APP_URL: "http://localhost:3030",
		PORT: "3030",
		DATABASE_URL: fixture.databaseUrl,
		DATABASE_MIGRATION_URL: fixture.migrationUrl,
	});
	for (const key of ["PLAYWRIGHT_CHANNEL", "E2E_REUSE_SERVER", "GOOGLE_CLIENT_SECRET"])
		expect(env).not.toHaveProperty(key);
});
it("keeps the browser workflow's feature flags, isolated storage and SMTP settings", () => {
	const env = ciBrowserEnvironment(fixture);
	const workflow = readFileSync(new URL("../../.github/workflows/e2e.yml", import.meta.url), "utf8");
	for (const [, key, value] of workflow.matchAll(/^  (FLAG_\w+): "(true|false)"$/gm)) expect(env[key], key).toBe(value);
	expect(env).toMatchObject({
		STORAGE_BACKEND: "local",
		LOCAL_STORAGE_PATH: fixture.directory + "/storage",
		E2E_SMTP_PORT: "3033",
		E2E_MAIL_DIRECTORY: fixture.directory + "/mail",
	});
});

it.each(["OPENROUTER_API_KEY", "OPENROUTER_BENCHMARK_KEY"])(
	"refuses inherited %s before filtering the browser environment",
	(key) => {
		expect(() => ciBrowserEnvironment({ ...fixture, parent: { ...fixture.parent, [key]: "fake-key" } })).toThrow(
			`TEST_AI_CREDENTIAL_FORBIDDEN: ${key}`,
		);
	},
);
it("passes only an explicitly requested public evidence directory to browser children", () => {
	expect(
		ciBrowserEnvironment({ ...fixture, parent: { ...fixture.parent, E2E_PUBLIC_EVIDENCE_DIR: "/owner/evidence" } })
			.E2E_PUBLIC_EVIDENCE_DIR,
	).toBe("/owner/evidence");
	expect(ciBrowserEnvironment(fixture)).not.toHaveProperty("E2E_PUBLIC_EVIDENCE_DIR");
});

const runDirectory = new URL("../../.cache/b-abc123", import.meta.url).pathname;

it("drops the run database, its runtime role and its artifact directory after a passing run", async () => {
	const statements = [];
	const removed = [];
	await cleanupCiBrowserRun({
		query: async (sql) => statements.push(sql),
		remove: async (path, options) => removed.push([path, options]),
		database: "ci_browser_1_abc123",
		role: "ci_browser_runtime_1_abc123",
		directory: runDirectory,
	});
	expect(statements).toEqual([
		'DROP DATABASE IF EXISTS "ci_browser_1_abc123" WITH (FORCE)',
		'DROP ROLE IF EXISTS "ci_browser_runtime_1_abc123"',
	]);
	expect(removed).toEqual([[runDirectory, { recursive: true, force: true }]]);
});

it.each([
	["sirawise", "ci_browser_runtime_1_abc123"],
	["ci_browser_1_abc123", "postgres"],
])("refuses to drop database %s or role %s outside the CI browser naming", async (database, role) => {
	const statements = [];
	await expect(
		cleanupCiBrowserRun({
			query: async (sql) => statements.push(sql),
			remove: async () => {},
			database,
			role,
			directory: runDirectory,
		}),
	).rejects.toThrow();
	expect(statements).toEqual([]);
});

it("refuses to clean up mismatched run resources or paths outside the run cache", async () => {
	const run = {
		database: "ci_browser_1_abc123",
		role: "ci_browser_runtime_1_abc123",
		directory: runDirectory,
	};
	const statements = [];
	const query = async (sql) => statements.push(sql);
	const remove = async () => {};
	await expect(cleanupCiBrowserRun({ ...run, query, remove, role: "ci_browser_runtime_2_abc123" })).rejects.toThrow();
	await expect(cleanupCiBrowserRun({ ...run, query, remove, directory: "/tmp/b-abc123" })).rejects.toThrow();
	expect(statements).toEqual([]);
});

it("prunes expired runner resources and preserves active, newer and unrelated resources", async () => {
	const now = 2_000_000_000_000;
	const expired = now - 7_200_001;
	const stale = `ci_browser_${expired}_abc123`;
	const active = `ci_browser_${expired}_def456`;
	const fresh = `ci_browser_${now - 7_000_000}_aabbcc`;
	const orphan = `ci_browser_runtime_${expired}_aabbcc`;
	const removed = vi.fn();
	const query = vi.fn(async (sql) => {
		if (sql.includes("pg_database"))
			return { rows: [{ name: stale }, { name: active, active: true }, { name: fresh }, { name: "ci_browser_other" }] };
		if (sql.includes("pg_roles")) return { rows: [{ name: orphan }, { name: "ci_browser_runtime_customer" }] };
		return { rows: [] };
	});
	const folders = {
		"b-abc123": { time: expired, markers: [stale] },
		"b-def456": { time: expired, markers: [active] },
		"b-fedcba": { time: expired, markers: [] },
		"b-654321": { time: now, markers: [] },
		"b-other": { time: expired, markers: [] },
		"b-000000": { time: expired, markers: [], directory: false },
	};
	const list = async (path) => {
		const folder = folders[basename(path)];
		return folder
			? folder.markers
			: Object.entries(folders).map(([name, entry]) => ({ name, isDirectory: () => entry.directory !== false }));
	};
	await pruneStaleCiBrowserRuns({
		query,
		list,
		stat: async (path) => ({ mtimeMs: folders[basename(path)].time }),
		remove: removed,
		now,
	});
	expect(query.mock.calls.map(([sql]) => sql).filter((sql) => sql.startsWith("DROP"))).toEqual([
		`DROP DATABASE IF EXISTS "${stale}"`,
		`DROP ROLE IF EXISTS "${orphan}"`,
	]);
	expect(removed.mock.calls.map(([path]) => basename(path))).toEqual(["b-abc123"]);
});

it("preserves the role and artifacts when a database gains connections during cleanup", async () => {
	const now = 2_000_000_000_000;
	const id = `${now - 90_000_000}_abc123`;
	const database = `ci_browser_${id}`;
	const role = `ci_browser_runtime_${id}`;
	const query = vi.fn(async (sql) => {
		if (sql.includes("pg_database")) return { rows: [{ name: database }] };
		if (sql.includes("pg_roles")) return { rows: [{ name: role }] };
		throw Object.assign(new Error("Database in use"), { code: "55006" });
	});
	await pruneStaleCiBrowserRuns({ query, list: async () => [], now });
	expect(query).toHaveBeenCalledWith(`DROP DATABASE IF EXISTS "${database}"`);
	expect(query).not.toHaveBeenCalledWith(`DROP ROLE IF EXISTS "${role}"`);
});

it("retains only the two newest inactive runs, including artifacts without a database", async () => {
	const now = 2_000_000_000_000;
	const [newest, second, older, active] = [1, 2, 3, 4].map((age) => `${now - age}_abc123`);
	const db = (id) => `ci_browser_${id}`;
	const role = (id) => `ci_browser_runtime_${id}`;
	const query = vi.fn(async (sql) => {
		if (sql.includes("pg_database")) return { rows: [{ name: db(older) }, { name: db(active), active: true }] };
		if (sql.includes("pg_roles")) return { rows: [{ name: role(second) }, { name: role(older) }] };
		return { rows: [] };
	});
	const folders = { "b-111111": newest, "b-222222": second, "b-333333": older, "b-444444": active };
	const list = async (path) =>
		folders[basename(path)]
			? [db(folders[basename(path)])]
			: Object.keys(folders).map((name) => ({ name, isDirectory: () => true }));
	const remove = vi.fn();
	await pruneStaleCiBrowserRuns({ query, list, stat: async () => ({ mtimeMs: now }), remove, now });
	expect(query.mock.calls.map(([sql]) => sql).filter((sql) => sql.startsWith("DROP"))).toEqual([
		`DROP DATABASE IF EXISTS "${db(older)}"`,
		`DROP ROLE IF EXISTS "${role(older)}"`,
	]);
	expect(remove.mock.calls.map(([path]) => basename(path))).toEqual(["b-333333"]);
});

it("checks space available to the repository user and names the cache on failure", async () => {
	const space = vi.fn(async () => ({ bsize: 1000, bavail: 1_999_999, bfree: 3_000_000 }));
	await expect(requireCiBrowserDiskSpace(space)).rejects.toThrow(/1\.999 GB.*2 GB.*\.cache/);
	expect(space).toHaveBeenCalledWith(fileURLToPath(new URL("../../", import.meta.url)));
	await expect(requireCiBrowserDiskSpace(async () => ({ bsize: 1000, bavail: 2_000_000 }))).resolves.toBeUndefined();
});

it("counts unmarked folders against the two-run budget when no runner is active", async () => {
	const now = 2_000_000_000_000;
	const database = `ci_browser_${now - 2}_abc123`;
	const folders = { "b-111111": now - 1, "b-222222": now - 3, "b-333333": now - 4 };
	const list = async (path) =>
		folders[basename(path)] ? [] : Object.keys(folders).map((name) => ({ name, isDirectory: () => true }));
	const remove = vi.fn();
	await pruneStaleCiBrowserRuns({
		query: async (sql) => ({ rows: sql.includes("pg_database") ? [{ name: database }] : [] }),
		list,
		stat: async (path) => ({ mtimeMs: folders[basename(path)] }),
		remove,
		now,
	});
	expect(remove.mock.calls.map(([path]) => basename(path))).toEqual(["b-222222", "b-333333"]);
});
