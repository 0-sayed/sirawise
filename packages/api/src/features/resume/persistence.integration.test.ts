// oxlint-disable typescript/no-non-null-assertion -- Synthetic fixtures assert required IDs and rows before use.
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { withDatabaseOwner, withDatabasePool } from "@reactive-resume/db/client";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";

describe.skipIf(!process.env.COVER_LETTER_TEST_DATABASE_URL)("CV persistence", () => {
	const suffix = randomUUID().replaceAll("-", "");
	const name = `t004_persistence_${suffix}`;
	const role = `t004_runtime_${suffix}`;
	let admin: Pool;
	let migration: Pool;
	let runtime: Pool;
	let service: typeof import("./service").resumeService;
	const owned = <T>(work: () => T) => withDatabasePool(runtime, () => withDatabaseOwner("alice", work));
	const data = (value: string) => {
		const result = structuredClone(defaultResumeData);
		result.basics.name = value;
		return result;
	};
	async function fixture() {
		const id = randomUUID();
		await migration.query("INSERT INTO resume (id,user_id,name,slug,data) VALUES ($1,'alice','CV',$1,$2)", [
			id,
			data("Original"),
		]);
		await migration.query(
			"INSERT INTO resume_version (id,resume_id,user_id,data,kind) VALUES ($1,$2,'alice',$3,'named')",
			[id, id, data("Historical")],
		);
		return { id, versionId: id, userId: "alice" };
	}
	const state = async (id: string) => ({
		resume: (await migration.query("SELECT data,updated_at FROM resume WHERE id=$1", [id])).rows,
		versions: (await migration.query("SELECT id,data,kind FROM resume_version WHERE resume_id=$1 ORDER BY id", [id]))
			.rows,
	});
	it("replaces a base CV at its limit while preserving its history and identity", async () => {
		const { confirmImport } = await import("./import-review");
		const { careerMasterService } = await import("../career/master");
		await migration.query("DELETE FROM resume WHERE user_id='alice'");
		const existing = await fixture();
		const current = await owned(() => service.getById({ id: existing.id, userId: "alice" }));
		const master = await owned(() => careerMasterService.read("alice"));
		const input = {
			flowId: randomUUID(),
			name: "Reviewed CV",
			data: data("Reviewed"),
			expectedProfileRevision: master.profileRevision,
			acceptedFacts: [],
			destination: {
				kind: "replace" as const,
				resumeId: existing.id,
				expectedUpdatedAt: current.updatedAt.toISOString(),
			},
		};
		await expect(owned(() => confirmImport("alice", input))).resolves.toMatchObject({ resumeId: existing.id });
		await expect(owned(() => confirmImport("alice", input))).resolves.toMatchObject({ resumeId: existing.id });
		expect((await migration.query("SELECT id,data FROM resume WHERE user_id='alice'")).rows).toEqual([
			expect.objectContaining({ id: existing.id, data: data("Reviewed") }),
		]);
		const versions = (await state(existing.id)).versions;
		expect(versions).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ data: data("Historical") }),
				expect.objectContaining({ data: data("Original") }),
				expect.objectContaining({ data: data("Reviewed"), kind: "import" }),
			]),
		);
	});
	it("rejects stale replacement without changing the CV or history", async () => {
		const { confirmImport } = await import("./import-review");
		const { careerMasterService } = await import("../career/master");
		const existing = await fixture();
		const master = await owned(() => careerMasterService.read("alice"));
		const before = await state(existing.id);
		await expect(
			owned(() =>
				confirmImport("alice", {
					flowId: randomUUID(),
					name: "Stale",
					data: data("Stale"),
					expectedProfileRevision: master.profileRevision,
					acceptedFacts: [],
					destination: { kind: "replace", resumeId: existing.id, expectedUpdatedAt: new Date(0).toISOString() },
				}),
			),
		).rejects.toMatchObject({ code: "RESUME_VERSION_CONFLICT" });
		expect(await state(existing.id)).toEqual(before);
	});
	it.each(["foreign", "locked", "trashed", "variant"] as const)(
		"cannot replace a %s CV through import confirmation",
		async (kind) => {
			const { confirmImport } = await import("./import-review");
			const { careerMasterService } = await import("../career/master");
			const existing = await fixture();
			const current = await owned(() => service.getById({ id: existing.id, userId: "alice" }));
			if (kind === "locked") await migration.query("UPDATE resume SET is_locked=true WHERE id=$1", [existing.id]);
			if (kind === "trashed") await migration.query("UPDATE resume SET trashed_at=now() WHERE id=$1", [existing.id]);
			if (kind === "variant") {
				const root = await fixture();
				await migration.query("UPDATE resume SET variant_kind='language',base_resume_id=$2 WHERE id=$1", [
					existing.id,
					root.id,
				]);
			}
			const userId = kind === "foreign" ? "bob" : "alice";
			const asUser = <T>(work: () => T) => withDatabasePool(runtime, () => withDatabaseOwner(userId, work));
			const master = await asUser(() => careerMasterService.read(userId));
			const before = await state(existing.id);
			await expect(
				asUser(() =>
					confirmImport(userId, {
						flowId: randomUUID(),
						name: "Rejected",
						data: data("Rejected"),
						expectedProfileRevision: master.profileRevision,
						acceptedFacts: [],
						destination: { kind: "replace", resumeId: existing.id, expectedUpdatedAt: current.updatedAt.toISOString() },
					}),
				),
			).rejects.toMatchObject({ code: kind === "locked" ? "RESUME_LOCKED" : "NOT_FOUND" });
			expect(await state(existing.id)).toEqual(before);
		},
	);
	it("saves only confirmed facts at the limit without creating a CV or copying unconfirmed contact data", async () => {
		const { confirmImport } = await import("./import-review");
		const { careerMasterService } = await import("../career/master");
		const { buildCareerFactCandidates } = await import("@reactive-resume/import/career-facts");
		const master = await owned(() => careerMasterService.read("alice"));
		const imported = data("Unconfirmed contact");
		imported.basics.email = "unconfirmed@example.test";
		const entityId = randomUUID();
		imported.sections.skills.items = [
			{
				id: entityId,
				name: "Confirmed skill",
				proficiency: "",
				hidden: false,
				level: 0,
				icon: "",
				iconColor: "",
				keywords: [],
			},
		];
		const [fact] = buildCareerFactCandidates(imported, { kind: "manual", id: "", quote: "" });
		if (!fact) throw new Error("Missing synthetic candidate");
		const before = (await migration.query("SELECT id,data FROM resume WHERE user_id='alice' ORDER BY id")).rows;
		const profile = (await migration.query("SELECT data FROM career_profile WHERE user_id='alice'")).rows[0];
		const input = {
			flowId: randomUUID(),
			name: "Facts only",
			data: imported,
			expectedProfileRevision: master.profileRevision,
			acceptedFacts: [{ fact, decision: { kind: "new" as const } }],
			destination: { kind: "career" as const },
		};
		const result = await owned(() => confirmImport("alice", input));
		expect(result.resumeId).toBeNull();
		await expect(owned(() => confirmImport("alice", input))).resolves.toEqual(result);
		expect((await migration.query("SELECT id,data FROM resume WHERE user_id='alice' ORDER BY id")).rows).toEqual(
			before,
		);
		expect((await migration.query("SELECT data FROM career_profile WHERE user_id='alice'")).rows[0]).toEqual(profile);
		const saved = await owned(() => careerMasterService.read("alice"));
		expect(saved.facts.filter((entry) => entry.structured?.entityId === entityId)).toEqual([
			expect.objectContaining({
				confirmation: "confirmed",
				structured: expect.objectContaining({ value: "Confirmed skill" }),
			}),
		]);
	});
	beforeAll(async () => {
		const url = new URL(process.env.COVER_LETTER_TEST_DATABASE_URL!);
		if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.searchParams.has("host"))
			throw new Error("Local synthetic database required");
		admin = new Pool({ connectionString: url.toString() });
		await admin.query(`CREATE DATABASE "${name}"`);
		url.pathname = `/${name}`;
		migration = new Pool({ connectionString: url.toString() });
		await migrate(drizzle({ client: migration }), {
			migrationsFolder: fileURLToPath(new URL("../../../../../migrations", import.meta.url)),
		});
		await migration.query(
			"INSERT INTO \"user\" (id,name,email,username,display_username,email_verified) VALUES ('alice','Alice','alice@example.test','alice','alice',true),('bob','Bob','bob@example.test','bob','bob',true)",
		);
		const password = randomUUID();
		await migration.query(
			`CREATE ROLE "${role}" LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`,
		);
		await migration.query(`GRANT USAGE ON SCHEMA public TO "${role}"`);
		await migration.query(`GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO "${role}"`);
		await migration.query(`REVOKE UPDATE,DELETE ON career_fact_revision FROM "${role}"`);
		await migration.query(`REVOKE UPDATE,DELETE,TRUNCATE ON ai_usage_ledger FROM "${role}"`);
		await migration.query(`REVOKE ALL ON ai_platform_budget FROM "${role}"`);
		url.username = role;
		url.password = password;
		runtime = new Pool({ connectionString: url.toString(), max: 4 });
		({ resumeService: service } = await import("./service"));
	}, 30_000);
	// Retain the uniquely named synthetic database for failure evidence, as ci-browser does.
	afterAll(async () => {
		vi.restoreAllMocks();
		await runtime?.end();
		await migration?.end();
		await admin?.end();
	});
	it.each(["update", "patch", "restore"] as const)(
		"lets an account-locked review read the CV during %s",
		async (operation) => {
			const { id, versionId } = await fixture();
			const input = { id, userId: "alice" };
			const mutations = {
				update: () => service.update({ ...input, data: data("Updated") }),
				patch: () =>
					service.patch({ ...input, operations: [{ op: "replace", path: "/basics/name", value: "Patched" }] }),
				restore: () => service.versions.restore({ userId: input.userId, resumeId: id, versionId }),
			};
			const reader = await migration.connect();
			let mutation: Promise<unknown> | undefined;
			try {
				await reader.query("BEGIN");
				await reader.query(`SELECT id FROM "user" WHERE id = 'alice' FOR NO KEY UPDATE`);
				const {
					rows: [session],
				} = await reader.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
				mutation = owned<Promise<unknown>>(mutations[operation]);
				await expect
					.poll(async () => {
						const {
							rows: [status],
						} = await migration.query<{ waiting: boolean }>(
							`SELECT EXISTS (SELECT 1 FROM pg_stat_activity
					WHERE datname = current_database() AND $1 = ANY(pg_blocking_pids(pid))) AS waiting`,
							[session!.pid],
						);
						return status?.waiting;
					})
					.toBe(true);
				await expect(
					reader.query("SELECT id FROM resume WHERE id = $1 FOR UPDATE NOWAIT", [id]),
				).resolves.toMatchObject({
					rowCount: 1,
				});
			} finally {
				await reader.query("ROLLBACK");
				reader.release();
				await mutation;
			}
		},
	);
	it("has one winner for simultaneous saves from a shared baseline", async () => {
		const { id } = await fixture();
		const current = await owned(() => service.getById({ id, userId: "alice" }));
		const results = await Promise.allSettled(
			["First", "Second"].map((value) =>
				owned(() => service.update({ id, userId: "alice", data: data(value), expectedUpdatedAt: current.updatedAt })),
			),
		);
		expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
		expect(results.find((result) => result.status === "rejected")).toMatchObject({
			reason: { code: "RESUME_VERSION_CONFLICT" },
		});
	});
	it("uses distinct millisecond tokens even when the application clock moves backwards", async () => {
		const { id } = await fixture();
		let current: { updatedAt: Date } = await owned(() => service.getById({ id, userId: "alice" }));
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(current.updatedAt.getTime() - 10_000);
		try {
			for (const value of ["First", "Second"]) {
				const saved = await owned(() =>
					service.update({
						id,
						userId: "alice",
						data: data(value),
						expectedUpdatedAt: current.updatedAt,
						skipAutoSnapshot: true,
					}),
				);
				expect(saved.updatedAt.getTime()).toBeGreaterThan(current.updatedAt.getTime());
				current = saved;
			}
		} finally {
			vi.useRealTimers();
		}
	});
	it("rejects a stale restore without changing data or history", async () => {
		const input = await fixture();
		const before = await state(input.id);
		await expect(
			owned(() => service.versions.restore({ ...input, resumeId: input.id, expectedUpdatedAt: new Date(0) })),
		).rejects.toMatchObject({ code: "RESUME_VERSION_CONFLICT" });
		expect(await state(input.id)).toEqual(before);
	});
	it("rolls back the data and both snapshots if the restored snapshot fails", async () => {
		const input = await fixture();
		const before = await state(input.id);
		await migration.query(
			`CREATE FUNCTION reject_restore_${suffix}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.kind='restored' AND NEW.resume_id='${input.id}' THEN RAISE EXCEPTION 'synthetic restore failure'; END IF; RETURN NEW; END $$`,
		);
		await migration.query(
			`CREATE TRIGGER reject_restore BEFORE INSERT ON resume_version FOR EACH ROW EXECUTE FUNCTION reject_restore_${suffix}()`,
		);
		await expect(owned(() => service.versions.restore({ ...input, resumeId: input.id }))).rejects.toThrow();
		expect(await state(input.id)).toEqual(before);
	});
	it.each(["foreign", "locked", "trashed"] as const)("cannot restore a %s CV", async (kind) => {
		const input = await fixture();
		if (kind === "locked") await migration.query("UPDATE resume SET is_locked=true WHERE id=$1", [input.id]);
		if (kind === "trashed") await migration.query("UPDATE resume SET trashed_at=now() WHERE id=$1", [input.id]);
		const before = await state(input.id);
		await expect(
			withDatabasePool(runtime, () =>
				withDatabaseOwner(kind === "foreign" ? "bob" : "alice", () =>
					service.versions.restore({
						resumeId: input.id,
						versionId: input.versionId,
						userId: kind === "foreign" ? "bob" : "alice",
					}),
				),
			),
		).rejects.toMatchObject({ code: kind === "locked" ? "RESUME_LOCKED" : "NOT_FOUND" });
		expect(await state(input.id)).toEqual(before);
	});
	it("confirms more than 30 facts atomically and deduplicates concurrent flow retries", async () => {
		const { confirmImport } = await import("./import-review");
		// Prior persistence fixtures deliberately retain many bases; this case needs an empty creation slot.
		await migration.query("DELETE FROM resume WHERE user_id='alice'");
		const { buildCareerFactCandidates } = await import("@reactive-resume/import/career-facts");
		const inputData = data("Reviewed");
		inputData.sections.skills.items = Array.from({ length: 35 }, (_, i) => ({
			id: randomUUID(),
			hidden: false,
			name: `Skill ${i}`,
			proficiency: "",
			level: 0,
			icon: "",
			iconColor: "",
			keywords: [],
		}));
		const expectedProfileRevision =
			(await migration.query("SELECT profile_revision FROM career_profile WHERE user_id='alice'")).rows[0]
				?.profile_revision ?? 0;
		const input = {
			flowId: randomUUID(),
			name: "Reviewed",
			data: inputData,
			expectedProfileRevision,
			acceptedFacts: buildCareerFactCandidates(inputData, { kind: "manual", id: "", quote: "" }).map((fact) => ({
				fact,
				decision: { kind: "new" as const },
			})),
		};
		const results = await Promise.all([
			owned(() => confirmImport("alice", input)),
			owned(() => confirmImport("alice", input)),
		]);
		expect(results[0]).toEqual(results[1]);
		expect(
			(await migration.query("SELECT id FROM resume WHERE user_id='alice' AND import_flow_id=$1", [input.flowId])).rows,
		).toHaveLength(1);
		expect(
			(await migration.query("SELECT * FROM resume_fact_link WHERE resume_id=$1", [results[0]!.resumeId])).rows,
		).toHaveLength(35);
		await expect(owned(() => confirmImport("alice", { ...input, name: "Changed" }))).rejects.toMatchObject({
			code: "CONFLICT",
		});
	});
	it("saves all reviewed PDF candidates and fills contact and summary for a new account through confirmImport", async () => {
		const { confirmImport } = await import("./import-review");
		const { careerMasterService } = await import("../career/master");
		const { buildCareerFactCandidates } = await import("@reactive-resume/import/career-facts");
		const { parseResumeText } = await import("@reactive-resume/import/plain-text");
		const ownerId = `import-${randomUUID()}`;
		await migration.query(
			`INSERT INTO "user" (id,name,email,username,display_username,email_verified) VALUES ($1,'Importer',$2,$1,$1,true)`,
			[ownerId, `${ownerId}@example.test`],
		);
		const asOwner = <T>(work: () => T) => withDatabasePool(runtime, () => withDatabaseOwner(ownerId, work));
		const imported = parseResumeText(
			"Sara Example\nsara@example.test\n+966 50 123 4567\nRiyadh, Saudi Arabia\nSUMMARY\nEngineer with confirmed delivery experience.\nEXPERIENCE\nExample Labs | Engineer | 2020 - 2024\nBuilt reliable services.\nEDUCATION\nExample University | Bachelor of Science | 2016 - 2020\nSKILLS\nTypeScript\nLANGUAGES\nEnglish\nCERTIFICATIONS\nCloud Certificate",
		);
		const candidates = buildCareerFactCandidates(imported, { kind: "manual", id: "pdf-review", quote: "" });
		expect(new Set(candidates.map((fact) => fact.section)).size).toBe(5);
		expect(imported.basics.name).toBe("Sara Example");
		expect(imported.basics.email).toBe("sara@example.test");
		expect(imported.basics.phone).not.toBe("");
		expect(imported.basics.location).toBe("Riyadh, Saudi Arabia");
		expect(imported.summary.content).not.toBe("");
		const master = await asOwner(() => careerMasterService.read(ownerId));
		expect(master.facts).toEqual([]);
		const input = {
			flowId: randomUUID(),
			name: "Reviewed PDF",
			data: imported,
			expectedProfileRevision: master.profileRevision,
			acceptedFacts: candidates.map((fact) => ({ fact, decision: { kind: "new" as const } })),
		};
		const result = await asOwner(() => confirmImport(ownerId, input));
		const after = await asOwner(() => careerMasterService.read(ownerId));
		expect(after.facts).toHaveLength(candidates.length);
		expect(after.facts.every((fact) => fact.confirmation === "confirmed")).toBe(true);
		for (const candidate of candidates)
			expect(after.facts).toContainEqual(
				expect.objectContaining({
					structured: { ...candidate, source: expect.objectContaining({ kind: "resume", id: result.resumeId }) },
				}),
			);
		expect(after.contact).toEqual({
			name: imported.basics.name,
			email: imported.basics.email,
			phone: imported.basics.phone,
			location: imported.basics.location,
		});
		expect(after.summary).toBe("Engineer with confirmed delivery experience.");
		expect(after.links).toHaveLength(candidates.length);
		if (!result.resumeId) throw new Error("Expected a created CV");
		const resumeId = result.resumeId;
		const saved = await asOwner(() => service.getById({ id: resumeId, userId: ownerId }));
		expect(saved.data).toEqual(imported);
		expect(await asOwner(() => confirmImport(ownerId, input))).toEqual(result);
		expect((await asOwner(() => careerMasterService.read(ownerId))).facts).toHaveLength(candidates.length);
	});
	it("fills missing profile details when the import saves career facts", async () => {
		const { confirmImport } = await import("./import-review");
		const { careerMasterService } = await import("../career/master");
		const { buildCareerFactCandidates } = await import("@reactive-resume/import/career-facts");
		await migration.query("DELETE FROM resume WHERE user_id='alice'");
		await owned(() => careerMasterService.read("alice"));
		const profile = (await migration.query("SELECT data FROM career_profile WHERE user_id='alice'")).rows[0];
		if (!profile) throw new Error("Missing career profile fixture");
		await migration.query(
			"UPDATE career_profile SET data=$1,profile_revision=profile_revision+1 WHERE user_id='alice'",
			[
				{
					...profile.data,
					contact: { name: "Saved name", email: "", phone: "123", location: "" },
					summary: "Saved summary",
				},
			],
		);
		const master = await owned(() => careerMasterService.read("alice"));
		const imported = data("Imported contact");
		imported.basics.email = "imported@example.test";
		imported.basics.phone = "+1 555 0100";
		imported.basics.location = "Riyadh";
		imported.summary.content = "<p>Imported summary</p>";
		imported.sections.skills.items = [
			{
				id: randomUUID(),
				hidden: false,
				name: "Imported skill",
				proficiency: "",
				level: 0,
				icon: "",
				iconColor: "",
				keywords: [],
			},
		];
		const fact = buildCareerFactCandidates(imported, { kind: "manual", id: "", quote: "" }).find(
			(candidate) => candidate.section === "skills",
		);
		if (!fact) throw new Error("Missing imported skill fact fixture");
		const result = await owned(() =>
			confirmImport("alice", {
				flowId: randomUUID(),
				name: "Imported contact",
				data: imported,
				expectedProfileRevision: master.profileRevision,
				acceptedFacts: [{ fact, decision: { kind: "new" } }],
			}),
		);
		const after = (await migration.query("SELECT data,profile_revision FROM career_profile WHERE user_id='alice'"))
			.rows[0];
		expect(after.data).toMatchObject({
			contact: { name: "Saved name", email: "imported@example.test", phone: "123", location: "Riyadh" },
			summary: "Saved summary",
		});
		expect(after.profile_revision).toBe(master.profileRevision + 2);
		expect(result.profileRevision).toBe(master.profileRevision + 2);
	});
	it("leaves the career profile unchanged when the import saves no facts", async () => {
		const { confirmImport } = await import("./import-review");
		const { careerMasterService } = await import("../career/master");
		await migration.query("DELETE FROM resume WHERE user_id='alice'");
		const master = await owned(() => careerMasterService.read("alice"));
		const before = (await migration.query("SELECT data,profile_revision FROM career_profile WHERE user_id='alice'"))
			.rows[0];
		if (!before) throw new Error("Missing career profile fixture");
		const imported = data("Imported contact");
		imported.basics.email = "imported@example.test";
		imported.basics.phone = "+1 555 0100";
		imported.basics.location = "Riyadh";
		imported.summary.content = "<p>Imported summary</p>";
		await owned(() =>
			confirmImport("alice", {
				flowId: randomUUID(),
				name: "Imported contact",
				data: imported,
				expectedProfileRevision: master.profileRevision,
				acceptedFacts: [],
			}),
		);
		expect(
			(await migration.query("SELECT data,profile_revision FROM career_profile WHERE user_id='alice'")).rows[0],
		).toEqual(before);
	});
	it("rolls back the CV and master facts when confirmation fails", async () => {
		const { confirmImport } = await import("./import-review");
		// Prior persistence fixtures deliberately retain many bases; this case needs an empty creation slot.
		await migration.query("DELETE FROM resume WHERE user_id='alice'");
		const profile =
			(await migration.query("SELECT profile_revision FROM career_profile WHERE user_id='alice'")).rows[0]
				?.profile_revision ?? 0;
		const before = (await migration.query("SELECT count(*) FROM resume WHERE user_id='alice'")).rows;
		const inputData = data("Rollback");
		const input = {
			flowId: randomUUID(),
			name: "Rollback",
			data: inputData,
			expectedProfileRevision: profile,
			acceptedFacts: [
				{
					fact: {
						section: "skills" as const,
						entityId: "missing",
						field: "name" as const,
						value: "not in CV",
						source: { kind: "manual" as const, id: "", quote: "" },
					},
					decision: { kind: "new" as const },
				},
			],
		};
		await expect(owned(() => confirmImport("alice", input))).rejects.toMatchObject({ code: "BAD_REQUEST" });
		expect((await migration.query("SELECT count(*) FROM resume WHERE user_id='alice'")).rows).toEqual(before);
		expect((await migration.query("SELECT id FROM resume WHERE import_flow_id=$1", [input.flowId])).rows).toHaveLength(
			0,
		);
	});
	it.each(["stale", "foreign"] as const)(
		"rolls back an attempted %s master link after creating the CV",
		async (kind) => {
			const { confirmImport } = await import("./import-review");
			// Prior persistence fixtures deliberately retain many bases; this case needs an empty creation slot.
			await migration.query("DELETE FROM resume WHERE user_id='alice'");
			const { careerMasterService } = await import("../career/master");
			const master = await owned(() => careerMasterService.read("alice"));
			const saved = master.facts.find((f) => f.structured?.section === "skills");
			if (!saved?.structured || saved.structured.section !== "skills")
				throw new Error("Missing confirmed synthetic skill");
			const cv = data("Rejected link");
			cv.sections.skills.items = [
				{
					id: saved.structured.entityId,
					name: saved.structured.field === "name" ? saved.structured.value : "Skill",
					proficiency: "",
					hidden: false,
					level: 0,
					icon: "",
					iconColor: "",
					keywords: [],
				},
			];
			const before = (await migration.query("SELECT count(*) FROM resume WHERE user_id='alice'")).rows;
			await expect(
				owned(() =>
					confirmImport("alice", {
						flowId: randomUUID(),
						name: "Rejected link",
						data: cv,
						expectedProfileRevision: master.profileRevision,
						acceptedFacts: [
							{
								fact: saved.structured!,
								decision: {
									kind: "existing",
									id: kind === "foreign" ? randomUUID() : saved.id,
									expectedRevision: saved.revision + 1,
									expectedDraftRevision: saved.draftRevision,
								},
							},
						],
					}),
				),
			).rejects.toMatchObject({ code: kind === "foreign" ? "NOT_FOUND" : "IMPORT_REVIEW_CONFLICT" });
			expect((await migration.query("SELECT count(*) FROM resume WHERE user_id='alice'")).rows).toEqual(before);
		},
	);

	it("cannot replace a reused master fact by labelling its changed value new", async () => {
		const { confirmImport } = await import("./import-review");
		// Prior persistence fixtures deliberately retain many bases; this case needs an empty creation slot.
		await migration.query("DELETE FROM resume WHERE user_id='alice'");
		const { careerMasterService } = await import("../career/master");
		const master = await owned(() => careerMasterService.read("alice"));
		const saved = master.facts.find((f) => f.structured?.section === "skills" && f.structured.field === "name");
		if (!saved?.structured) throw new Error("Missing synthetic fact");
		const cv = data("Local correction");
		cv.sections.skills.items = [
			{
				id: saved.structured.entityId,
				name: "CV-only correction",
				proficiency: "",
				hidden: false,
				level: 0,
				icon: "",
				iconColor: "",
				keywords: [],
			},
		];
		await expect(
			owned(() =>
				confirmImport("alice", {
					flowId: randomUUID(),
					name: "Local correction",
					data: cv,
					expectedProfileRevision: master.profileRevision,
					acceptedFacts: [
						{
							fact: { ...saved.structured, value: "CV-only correction" } as typeof saved.structured,
							decision: { kind: "new" },
						},
					],
				}),
			),
		).rejects.toMatchObject({ code: "CONFLICT" });
		expect(await owned(() => careerMasterService.read("alice"))).toEqual(master);
	});
	it("rolls back confirmation when its first snapshot fails after the CV insert", async () => {
		const { confirmImport } = await import("./import-review");
		// Prior persistence fixtures deliberately retain many bases; this case needs an empty creation slot.
		await migration.query("DELETE FROM resume WHERE user_id='alice'");
		const flowId = randomUUID();
		const expectedProfileRevision =
			(await migration.query("SELECT profile_revision FROM career_profile WHERE user_id='alice'")).rows[0]
				?.profile_revision ?? 0;
		await migration.query(
			`CREATE FUNCTION reject_import_${suffix}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.kind='import' THEN RAISE EXCEPTION 'synthetic initial snapshot failure'; END IF; RETURN NEW; END $$`,
		);
		await migration.query(
			`CREATE TRIGGER reject_import BEFORE INSERT ON resume_version FOR EACH ROW EXECUTE FUNCTION reject_import_${suffix}()`,
		);
		const before = (await migration.query("SELECT count(*) FROM resume WHERE user_id='alice'")).rows;
		await expect(
			owned(() =>
				confirmImport("alice", {
					flowId,
					name: "Atomic snapshot",
					data: data("Atomic snapshot"),
					expectedProfileRevision,
					acceptedFacts: [],
				}),
			),
		).rejects.toThrow();
		expect((await migration.query("SELECT count(*) FROM resume WHERE user_id='alice'")).rows).toEqual(before);
	});
});
