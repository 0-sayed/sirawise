import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { lstat, mkdir, mkdtemp, readdir, rm, statfs, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createConnection } from "node:net";
import { availableParallelism, freemem } from "node:os";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { provisionRuntimeRole } from "./database-roles.mjs";
import { assertNoAiCredentials } from "./test-ai-guard.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const { Pool } = createRequire(new URL("../../packages/db/package.json", import.meta.url))("pg");
const cache = resolve(repository, ".cache");
const runDatabase = /^ci_browser_(\d+_[0-9a-f]{6})$/u;
const runRole = /^ci_browser_runtime_(\d+_[0-9a-f]{6})$/u;
const runFolder = /^b-[a-z0-9]{6}$/iu;
const retentionMs = 2 * 60 * 60 * 1000;
const retainedFailureCount = 2;
const bytesPerGb = 1_000_000_000;

export async function requireCiBrowserDiskSpace(space = statfs) {
	const { bsize, bavail } = await space(repository);
	const freeGb = (bsize * bavail) / bytesPerGb;
	if (freeGb < 2) {
		const available = Math.floor(freeGb * 1000) / 1000;
		throw new Error(
			`ci-browser: ${available.toFixed(3)} GB free. At least 2 GB required on the repository filesystem. Browser artifacts are in ${cache}.`,
		);
	}
}

export async function createCiBrowserDirectory(database) {
	// Full Chromium needs room for its singleton socket within Unix's 108-byte path limit.
	await mkdir(cache, { recursive: true });
	const directory = await mkdtemp(resolve(cache, "b-"));
	if (database && runDatabase.test(database)) await writeFile(resolve(directory, database), "");
	return directory;
}

export async function cleanupCiBrowserRun({ query, remove, database, role, directory }) {
	const id = runDatabase.exec(database)?.[1];
	if (
		!id ||
		role !== `ci_browser_runtime_${id}` ||
		dirname(resolve(directory)) !== cache ||
		!runFolder.test(basename(directory))
	)
		throw new Error("Refusing to clean up resources outside this CI browser run");
	await query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
	await query(`DROP ROLE IF EXISTS "${role}"`);
	await remove(directory, { recursive: true, force: true });
}

export async function pruneStaleCiBrowserRuns({ query, now = Date.now(), list = readdir, stat = lstat, remove = rm }) {
	const cutoff = now - retentionMs;
	const startedAt = (id) => Number(id.split("_", 1)[0]);
	const databases = await query(`SELECT datname AS name,
		EXISTS (SELECT FROM pg_stat_activity WHERE datid = pg_database.oid OR application_name = datname) AS active
		FROM pg_database WHERE datname ~ '^ci_browser_[0-9]+_[0-9a-f]{6}$'`);
	const roles = await query(`SELECT rolname AS name,
		EXISTS (SELECT FROM pg_stat_activity WHERE usesysid = pg_roles.oid
			OR application_name = replace(rolname, 'ci_browser_runtime_', 'ci_browser_')) AS active
		FROM pg_roles WHERE rolname ~ '^ci_browser_runtime_[0-9]+_[0-9a-f]{6}$'`);

	const runs = new Map();
	const folders = [];
	const getRun = (id) => {
		if (!runs.has(id)) runs.set(id, {});
		return runs.get(id);
	};
	for (const [rows, pattern, kind] of [
		[databases.rows, runDatabase, "DATABASE"],
		[roles.rows, runRole, "ROLE"],
	]) {
		for (const { name, active } of rows) {
			const id = pattern.exec(name)?.[1];
			if (!id) continue;
			const run = getRun(id);
			run[kind] = name;
			run.active ||= active;
		}
	}

	const entries = await list(cache, { withFileTypes: true }).catch(ignoreMissing);
	for (const entry of entries ?? []) {
		if (!entry.isDirectory() || !runFolder.test(entry.name)) continue;
		const directory = resolve(cache, entry.name);
		const metadata = await stat(directory).catch(ignoreMissing);
		if (!metadata || metadata.isSymbolicLink?.()) continue;
		const names = await list(directory).catch(ignoreMissing);
		if (!names) continue;
		const ids = names.map((name) => runDatabase.exec(name)?.[1]).filter(Boolean);
		for (const id of ids) getRun(id);
		folders.push({ directory, ids, modified: metadata.mtimeMs });
	}

	const hasActiveRuns = () => [...runs.values()].some((run) => run.active);
	const candidates = [...runs].filter(([, run]) => !run.active).map(([id]) => ({ key: id, time: startedAt(id) }));
	if (!hasActiveRuns()) {
		for (const { directory, ids, modified } of folders) {
			if (!ids.length) candidates.push({ key: directory, time: modified });
		}
	}
	const newest = candidates
		.filter(({ time }) => time >= cutoff)
		.sort((a, b) => b.time - a.time || b.key.localeCompare(a.key))
		.slice(0, retainedFailureCount);
	const retained = new Set(newest.map(({ key }) => key));
	for (const [id, run] of runs) {
		if (run.active || retained.has(id)) continue;
		try {
			for (const kind of ["DATABASE", "ROLE"]) {
				const name = run[kind];
				// A plain drop also protects connections established after the catalog query.
				if (name) await query(`DROP ${kind} IF EXISTS "${name}"`);
			}
		} catch (error) {
			if (error.code !== "55006" && error.code !== "2BP01") throw error;
			run.active = true;
		}
	}

	const preserveUnmarked = hasActiveRuns();
	for (const { directory, ids } of folders) {
		// Legacy folders have no database marker. Preserve them while a runner can still own them.
		if (
			ids.length
				? ids.some((id) => retained.has(id) || runs.get(id).active)
				: preserveUnmarked || retained.has(directory)
		)
			continue;
		await remove(directory, { recursive: true, force: true });
	}
}

function ignoreMissing(error) {
	if (error.code !== "ENOENT") throw error;
}

export function ciBrowserWorkers({ args, githubActions, cores, freeMemory }) {
	if (githubActions === "true" || args.some((arg) => /^(?:--workers(?:=|$)|-j(?:=?\d|$))/u.test(arg))) return null;
	if (args.some((arg) => arg.startsWith("--partition="))) return 1;
	return Math.max(1, Math.min(3, Math.floor(cores / 2), Math.floor(freeMemory / 1024 ** 3 / 1.5)));
}

export function ciBrowserTestCommand(args) {
	const partition = args.find((arg) => arg.startsWith("--partition="));
	if (!partition) return ["exec", "playwright", "test", ...args];
	const match = /^--partition=(\d+)\/(\d+)$/u.exec(partition);
	if (!match || Number(match[1]) < 1 || Number(match[1]) > Number(match[2]))
		throw new Error("--partition must be N/M with 1 <= N <= M");
	return [
		"exec",
		"node",
		"tooling/local/e2e-partition.mjs",
		match[1],
		match[2],
		...args.filter((arg) => arg !== partition),
	];
}

/** Allowlist the browser CI environment; personal .env/browser settings must never alter the contract. */
export function ciBrowserEnvironment({ parent, databaseUrl, migrationUrl, directory }) {
	assertNoAiCredentials(parent);
	const { port, smtpPort } = ciBrowserPorts(parent);
	return {
		PATH: resolve(repository, ".cache/document-toolchain/bin") + ":" + parent.PATH,
		HOME: parent.HOME,
		TMPDIR: directory,
		PLAYWRIGHT_JUNIT_OUTPUT_FILE: resolve(directory, "junit.xml"),
		...(parent.E2E_PUBLIC_EVIDENCE_DIR ? { E2E_PUBLIC_EVIDENCE_DIR: parent.E2E_PUBLIC_EVIDENCE_DIR } : {}),
		...(parent.IMPECCABLE_BIN ? { IMPECCABLE_BIN: parent.IMPECCABLE_BIN } : {}),
		NODE_OPTIONS: `--import=${new URL("./test-isolation.mjs", import.meta.url).href}`,
		TEST_INFERENCE_ISOLATION: "true",
		npm_config_verify_deps_before_run: "false",
		// Match GitHub Ubuntu: Chromium must encode Arabic download filenames as UTF-8.
		LANG: "C.UTF-8",
		LC_ALL: "C.UTF-8",
		CI: "true",
		TZ: "UTC",
		APP_URL: `http://localhost:${port}`,
		PORT: String(port),
		DATABASE_URL: databaseUrl,
		COVER_LETTER_TEST_DATABASE_URL: databaseUrl,
		DATABASE_MIGRATION_URL: migrationUrl,
		AUTH_SECRET: randomBytes(32).toString("hex"),
		ENCRYPTION_SECRET: randomBytes(32).toString("hex"),
		FLAG_DISABLE_SIGNUPS: "false",
		FLAG_DISABLE_EMAIL_AUTH: "false",
		FLAG_ENABLE_GUEST_LOGIN: "false",
		FLAG_ENABLE_DOCX_EXPORT: parent.FLAG_ENABLE_DOCX_EXPORT === "true" ? "true" : "false",
		FLAG_DISABLE_API_RATE_LIMIT: "true",
		FLAG_ALLOW_UNSAFE_AI_BASE_URL: "true",
		STORAGE_BACKEND: "local",
		LOCAL_STORAGE_PATH: resolve(directory, "storage"),
		E2E_MAIL_DIRECTORY: resolve(directory, "mail"),
		E2E_SMTP_PORT: String(smtpPort),
		DOCUMENT_TOOLCHAIN_DIRECTORY: resolve(repository, ".cache/document-toolchain"),
	};
}

function ciBrowserPorts(parent) {
	const port = Number(parent.E2E_PORT ?? 3030);
	const smtpPort = Number(parent.E2E_SMTP_PORT ?? 3033);
	if (![port, smtpPort].every((value) => Number.isInteger(value) && value > 0 && value <= 65535) || port === smtpPort)
		throw new Error("Distinct valid runtime ports required");
	return { port, smtpPort };
}

async function requireFreePort(port) {
	await new Promise((accept, reject) => {
		const socket = createConnection({ host: "127.0.0.1", port });
		socket.once("connect", () => {
			socket.destroy();
			reject(new Error(`Port ${port} is occupied; stop only your own test runtime before running CI browsers.`));
		});
		socket.once("error", (error) => (error.code === "ECONNREFUSED" ? accept() : reject(error)));
	});
}

async function main() {
	await requireCiBrowserDiskSpace();
	const adminUrl = process.env.E2E_DATABASE_ADMIN_URL;
	if (!adminUrl) throw new Error("E2E_DATABASE_ADMIN_URL must name a local synthetic PostgreSQL admin connection.");
	const url = new URL(adminUrl);
	if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.searchParams.has("host"))
		throw new Error("Local database required");
	const { port, smtpPort } = ciBrowserPorts(process.env);
	await requireFreePort(port);
	await requireFreePort(smtpPort);
	assertNoAiCredentials(process.env);
	const id = `${Date.now()}_${randomBytes(3).toString("hex")}`;
	const database = `ci_browser_${id}`;
	const role = `ci_browser_runtime_${id}`;
	// Keep a catalog connection tagged with the run name through build and test, including idle periods.
	const pool = new Pool({ connectionString: adminUrl, application_name: database, idleTimeoutMillis: 0, max: 1 });
	try {
		await pruneStaleCiBrowserRuns({ query: (sql) => pool.query(sql) });
		await pool.query(`CREATE DATABASE "${database}"`);
		await runCiBrowser({ adminUrl, url, database, role, pool });
	} finally {
		await pool.end();
	}
}

async function runCiBrowser({ adminUrl, url, database, role, pool }) {
	const directory = await createCiBrowserDirectory(database);
	url.pathname = "/" + database;
	const migrationUrl = url.toString();
	const env = ciBrowserEnvironment({ parent: process.env, databaseUrl: migrationUrl, migrationUrl, directory });
	const redact = (line) =>
		[adminUrl, migrationUrl, env.DATABASE_URL, env.AUTH_SECRET, env.ENCRYPTION_SECRET].reduce(
			(text, value) => text.replaceAll(value, "[REDACTED]"),
			line,
		);
	const run = (args) =>
		new Promise((accept, reject) => {
			const child = spawn("pnpm", ["--config.verifyDepsBeforeRun=false", ...args], { cwd: repository, env });
			const interrupt = () => child.kill("SIGINT");
			process.once("SIGINT", interrupt);
			process.once("SIGTERM", interrupt);
			for (const [source, target] of [
				[child.stdout, process.stdout],
				[child.stderr, process.stderr],
			]) {
				let pending = "";
				source.on("data", (chunk) => {
					pending += chunk.toString();
					const lines = pending.split("\n");
					pending = lines.pop();
					for (const line of lines) target.write(redact(line) + "\n");
				});
				source.on("end", () => {
					if (pending) target.write(redact(pending));
				});
			}
			child.once("error", reject);
			child.once("exit", (code) => {
				process.removeListener("SIGINT", interrupt);
				process.removeListener("SIGTERM", interrupt);
				accept(code ?? 1);
			});
		});
	console.info(`Fresh synthetic database: ${database}; restricted role: ${role}; artifacts: ${directory}`);
	await mkdir(env.LOCAL_STORAGE_PATH, { recursive: true, mode: 0o700 });
	if (await run(["--filter", "@reactive-resume/db", "db:migrate"])) throw new Error("CI database migration failed");
	env.DATABASE_URL = await provisionRuntimeRole(migrationUrl, role);
	env.COVER_LETTER_TEST_DATABASE_URL = env.DATABASE_URL;
	const args = process.argv.slice(2);
	const cores = availableParallelism();
	const freeMemory = freemem();
	const workers = ciBrowserWorkers({ args, githubActions: process.env.GITHUB_ACTIONS, cores, freeMemory });
	if (workers !== null) {
		args.push(`--workers=${workers}`);
		console.info(
			`ci-browser: using ${workers} workers (cores ${cores}, free memory ${(freeMemory / 1024 ** 3).toFixed(1)} GB)`,
		);
	}
	const skipBuild = args.includes("--skip-build");
	if (!skipBuild) {
		// Avoid Turbo's .env* input hashing: sanitized synthetic builds must not read local environment files.
		if (
			(await run(["pdf:translations"])) ||
			(await run(["--recursive", "--workspace-concurrency=1", "--if-present", "run", "build"]))
		)
			throw new Error("Production build failed");
	}
	// Synthetic retention policy is runner-only; production startup stays disabled.
	const retentionWorker = spawn(process.execPath, ["--import", "tsx", "../../tests/e2e/privacy-retention-worker.ts"], {
		cwd: resolve(repository, "apps/server"),
		env: { ...env, TSX_TSCONFIG_PATH: "../../tsconfig.json" },
		stdio: "inherit",
	});
	const retentionClosed = once(retentionWorker, "close");
	void retentionClosed.catch(() => {});
	try {
		process.exitCode = await run([
			...ciBrowserTestCommand(args.filter((arg) => arg !== "--skip-build")),
			"--output",
			resolve(directory, "browser"),
		]);
	} finally {
		retentionWorker.kill("SIGTERM");
		await retentionClosed;
	}
	// A failed run keeps its synthetic database and storage for investigation; never reuse them on the next run.
	if (process.exitCode !== 0) return;
	await cleanupCiBrowserRun({
		query: (sql) => pool.query(sql),
		remove: rm,
		database,
		role,
		directory,
	});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main().catch((error) => {
		console.error(error instanceof Error ? error.message : "CI browser runner failed");
		process.exitCode = 1;
	});
}
