import { expect, it } from "vite-plus/test";
import { withDatabasePool } from "@reactive-resume/db/client";
import { withOwnerDatabase } from "@reactive-resume/db/owner-scope";
import { application, coverLetter, coverLetterVersion, resume } from "@reactive-resume/db/schema";
import { copyCoverLetterStyle } from "@reactive-resume/resume/cover-letter";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { documentsDto } from "../../dto/documents";
import { privacyTestDatabase } from "../privacy/testing/database";
import { documentsService } from "./service";

const database = privacyTestDatabase({ restrictedMigrationOwner: true });
const data = structuredClone(defaultResumeData);
data.metadata.template = "onyx";
data.metadata.page.locale = "en-US";
data.metadata.design.colors.primary = "rgba(20, 80, 120, 1)";
const style = copyCoverLetterStyle(defaultResumeData);
style.metadata.template = "azurill";
style.metadata.page.locale = "ar-SA";
const sentStyle = copyCoverLetterStyle(data);
const versionData = {
	name: "Sent English",
	recipient: "",
	content: "Immutable sent body",
	style: sentStyle,
	layout: "freeform" as const,
	recipientName: "",
	recipientCompany: "",
	letterDate: null,
};

it("projects saved identity and linked draft design without changing the letter locale or returning bodies", async () => {
	await database.run(() =>
		withOwnerDatabase("alice", async (tx) => {
			await tx
				.insert(application)
				.values({ id: "owned-job", userId: "alice", company: "Synthetic", role: "Engineer", status: "interview" });
			await tx
				.insert(resume)
				.values({ id: "source", userId: "alice", name: "Saved CV", slug: "source", data, applicationId: "owned-job" });
			await tx.insert(coverLetter).values({
				id: "linked",
				userId: "alice",
				name: "خطاب",
				style,
				designLinked: true,
				sourceResumeId: "source",
				sourceApplicationId: "owned-job",
			});
			const list = await documentsService.list({ userId: "alice", trashed: false });
			expect(list.find((item) => item.id === "source")).toMatchObject({
				letterStatus: null,
				metadata: { template: "onyx", locale: "en-US", accent: "rgba(20, 80, 120, 1)" },
			});
			expect(list.find((item) => item.id === "linked")).toMatchObject({
				letterStatus: "draft",
				sourceResumeId: "source",
				sourceFamilyId: "source",
				baseResumeName: "Saved CV",
				metadata: { template: "onyx", locale: "ar-SA", accent: "rgba(20, 80, 120, 1)" },
				application: { id: "owned-job", status: "interview" },
			});
			for (const item of list) {
				expect(Object.keys(item).sort()).toEqual(
					[
						"type",
						"id",
						"name",
						"tags",
						"isLocked",
						"isPublic",
						"slug",
						"trashedAt",
						"createdAt",
						"updatedAt",
						"metadata",
						"letterStatus",
						"application",
						...(item.type === "resume"
							? ["variantKind", "baseResumeId", "baseResumeName"]
							: ["sourceResumeId", "sourceFamilyId", "baseResumeName"]),
					].sort(),
				);
			}
		}),
	);
});

it("uses the newest sent snapshot with deterministic ties, ignoring later draft and linked-source edits", async () => {
	await database.run(() =>
		withOwnerDatabase("alice", async (tx) => {
			await tx.insert(resume).values({
				id: "sent-letter-source",
				userId: "alice",
				name: "Current linked CV",
				slug: "sent-letter-source",
				data,
			});
			await tx.insert(coverLetter).values({
				id: "sent-letter",
				userId: "alice",
				name: "Changed Arabic draft",
				style,
				designLinked: true,
				sourceResumeId: "sent-letter-source",
			});
			const date = new Date("2026-11-17T10:00:00Z");
			await tx.insert(coverLetterVersion).values([
				{
					id: "sent-1",
					userId: "alice",
					coverLetterId: "sent-letter",
					kind: "sent",
					data: { ...versionData, style },
					createdAt: new Date("2026-11-16T10:00:00Z"),
				},
				{
					id: "sent-2",
					userId: "alice",
					coverLetterId: "sent-letter",
					kind: "sent",
					data: versionData,
					createdAt: date,
				},
				{
					id: "sent-0",
					userId: "alice",
					coverLetterId: "sent-letter",
					kind: "sent",
					data: { ...versionData, style },
					createdAt: date,
				},
			]);
			const list = await documentsService.list({ userId: "alice", trashed: false });
			const summary = list.find((item) => item.id === "sent-letter");
			expect(list.filter((item) => item.id === "sent-letter")).toHaveLength(1);
			expect(summary).toMatchObject({
				letterStatus: "sent",
				metadata: { template: "onyx", locale: "en-US", accent: "rgba(20, 80, 120, 1)" },
			});
			expect(summary).not.toHaveProperty("data");
			expect(summary).not.toHaveProperty("content");
		}),
	);
	const saved = await database.admin().query("SELECT data FROM cover_letter_version WHERE id='sent-2'");
	expect(saved.rows[0].data).toEqual(versionData);
});

it("rejects foreign linked metadata, application and version while retaining stored draft identity", async () => {
	await database.run(() =>
		withOwnerDatabase("bob", async (tx) => {
			await tx
				.insert(resume)
				.values({ id: "foreign-source", userId: "bob", name: "Private CV", slug: "private", data });
			await tx.insert(application).values({
				id: "foreign-job",
				userId: "bob",
				company: "Private company",
				role: "Private role",
				status: "offer",
			});
		}),
	);
	await database.run(() =>
		withOwnerDatabase("alice", async (tx) => {
			await tx
				.insert(coverLetter)
				.values({ id: "foreign-links", userId: "alice", name: "My draft", style, designLinked: true });
		}),
	);
	// Inject legacy malformed links in the disposable fixture only, beyond the write-time owner triggers.
	await database
		.admin()
		.query("ALTER TABLE cover_letter DISABLE TRIGGER USER; ALTER TABLE cover_letter_version DISABLE TRIGGER USER");
	try {
		await database
			.admin()
			.query(
				"UPDATE cover_letter SET source_resume_id='foreign-source', source_application_id='foreign-job' WHERE id='foreign-links'",
			);
		await database
			.admin()
			.query(
				"INSERT INTO cover_letter_version(id,user_id,cover_letter_id,kind,data) VALUES ('foreign-version','bob','foreign-links','sent',$1)",
				[versionData],
			);
	} finally {
		await database
			.admin()
			.query("ALTER TABLE cover_letter ENABLE TRIGGER USER; ALTER TABLE cover_letter_version ENABLE TRIGGER USER");
	}
	await database.run(() =>
		withOwnerDatabase("alice", async () => {
			const summary = (await documentsService.list({ userId: "alice", trashed: false })).find(
				(item) => item.id === "foreign-links",
			);
			expect(summary).toMatchObject({
				application: null,
				letterStatus: "draft",
				metadata: { template: "azurill", locale: "ar-SA", accent: style.metadata.design.colors.primary },
			});
		}),
	);
});

it("falls back to stored style for a deleted source and preserves Trash, ordering, counts and letters gate", async () => {
	await database.run(() =>
		withOwnerDatabase("alice", async (tx) => {
			await tx.insert(resume).values({
				id: "deleted-source",
				userId: "alice",
				name: "Removed",
				slug: "removed",
				data,
				trashedAt: new Date(),
			});
			await tx.insert(coverLetter).values([
				{ id: "missing-source", userId: "alice", name: "Stored", style, designLinked: true },
				{
					id: "trashed-source",
					userId: "alice",
					name: "Stored with deleted source",
					style,
					designLinked: true,
					sourceResumeId: "deleted-source",
				},
				{ id: "trash-letter", userId: "alice", name: "Trash", style, trashedAt: new Date() },
			]);
			const list = await documentsService.list({ userId: "alice", trashed: false });
			for (const id of ["missing-source", "trashed-source"])
				expect(list.find((item) => item.id === id)?.metadata).toMatchObject({ template: "azurill", locale: "ar-SA" });
			expect(list.map((item) => item.updatedAt.getTime())).toEqual(
				list.map((item) => item.updatedAt.getTime()).toSorted((a, b) => b - a),
			);
			const cvs = await documentsService.list({ userId: "alice", trashed: false, includeLetters: false });
			expect(cvs.every((item) => item.type === "resume")).toBe(true);
			const trash = await documentsService.list({ userId: "alice", trashed: true });
			expect(trash.map((item) => item.id).sort()).toEqual(["deleted-source", "trash-letter"]);
			const counts = await documentsService.counts({ userId: "alice" });
			expect(counts).toEqual({ resume: cvs.length, letter: list.length - cvs.length, trash: trash.length });
		}),
	);
});

it("retains neutral identity when saved metadata is unavailable", async () => {
	await database
		.admin()
		.query("INSERT INTO resume(id,user_id,name,slug,data) VALUES ('malformed','alice','Unknown','unknown','{}')");
	await database.run(() =>
		withOwnerDatabase("alice", async () => {
			const list = await documentsService.list({ userId: "alice", trashed: false });
			expect(list.find((item) => item.id === "malformed")).toMatchObject({ metadata: null, letterStatus: null });
		}),
	);
	// A privileged fixture connection proves explicit predicates, independently of forced RLS.
	const list = await withDatabasePool(database.admin(), () =>
		documentsService.list({ userId: "alice", trashed: false }),
	);
	expect(list.find((item) => item.id === "foreign-links")).toMatchObject({
		application: null,
		letterStatus: "draft",
		metadata: { template: "azurill", locale: "ar-SA" },
	});
	expect(list.some((item) => item.id === "foreign-source")).toBe(false);
});

it("counts each live owned document once per tag and respects the letters gate", async () => {
	const admin = database.admin();
	await admin.query(
		"INSERT INTO resume (id, user_id, name, slug, tags, data, trashed_at) VALUES " +
			"('tag-a','alice','A','tag-a',ARRAY['Product Design','product  design','Alpha'],$1,NULL)," +
			"('tag-b','alice','B','tag-b',ARRAY['product design','Zulu'],$1,NULL)," +
			"('tag-trash','alice','Trash','tag-trash',ARRAY['Hidden'],$1,now())," +
			"('tag-private','bob','Private','tag-private',ARRAY['Private'],$1,NULL)",
		[data],
	);
	await admin.query(
		"INSERT INTO cover_letter (id, user_id, name, tags, style, trashed_at) VALUES " +
			"('tag-letter','alice','Letter',ARRAY['PRODUCT DESIGN','Letter'],$1,NULL)," +
			"('tag-letter-trash','alice','Trash',ARRAY['Hidden letter'],$1,now())," +
			"('tag-letter-private','bob','Private',ARRAY['Private letter'],$1,NULL)",
		[style],
	);

	// Use the privileged fixture connection to prove the explicit ownership predicates.
	await withDatabasePool(admin, async () => {
		const tags = await documentsService.tags({ userId: "alice" });
		expect(tags.map(({ tag, count }) => [tag.toLowerCase(), count])).toEqual([
			["product design", 3],
			["alpha", 1],
			["letter", 1],
			["zulu", 1],
		]);
		const resumeTags = await documentsService.tags({ userId: "alice", includeLetters: false });
		expect(resumeTags.map(({ tag, count }) => [tag.toLowerCase(), count])).toEqual([
			["product design", 2],
			["alpha", 1],
			["zulu", 1],
		]);
		await expect(
			documentsService.setTags({ userId: "alice", type: "resume", id: "tag-private", tags: ["Changed"] }),
		).rejects.toMatchObject({ code: "NOT_FOUND" });
		await expect(
			documentsService.setTags({ userId: "alice", type: "letter", id: "tag-letter-private", tags: ["Changed"] }),
		).rejects.toMatchObject({ code: "NOT_FOUND" });
	});
	const stored = await admin.query("SELECT tags FROM resume WHERE id = 'tag-a'");
	expect(stored.rows[0].tags).toEqual(["Product Design", "product  design", "Alpha"]);
});

it("saves existing long tags from owned documents and rejects new or foreign long tags", async () => {
	const ownTag = "Career portfolio · November 2026 · Calendar";
	const otherTag = "Career portfolio · December 2026 · Calendar";
	const admin = database.admin();
	await admin.query(
		"INSERT INTO resume (id, user_id, name, slug, tags, data) VALUES " +
			"('legacy-tag-source','alice','Source','legacy-tag-source',ARRAY[$1::text],$3)," +
			"('legacy-tag-foreign','bob','Foreign','legacy-tag-foreign',ARRAY[$2::text],$3)",
		[ownTag, otherTag, data],
	);
	await admin.query(
		"INSERT INTO cover_letter (id, user_id, name, tags, style) VALUES ('legacy-tag-letter','alice','Letter',ARRAY[$1::text],$2)",
		[ownTag, style],
	);
	await withDatabasePool(admin, async () => {
		const update = (tags: string[]) =>
			documentsService.setTags({
				...documentsDto.setTags.input.parse({ id: "legacy-tag-letter", type: "letter", tags }),
				userId: "alice",
			});
		await update([ownTag, "d"]);
		await update(["d"]);
		await update(["d", ownTag]);
		for (const tag of [otherTag, "x".repeat(41)]) {
			await expect(update([tag])).rejects.toMatchObject({ code: "BAD_REQUEST" });
		}
	});
	const stored = await admin.query("SELECT tags FROM cover_letter WHERE id = 'legacy-tag-letter'");
	expect(stored.rows[0].tags).toEqual(["d", ownTag]);
});

it("returns each CV kind and resolves the same-owner main CV even when trashed", async () => {
	await database.run(() =>
		withOwnerDatabase("alice", async (tx) => {
			await tx.insert(resume).values([
				{ id: "main", userId: "alice", name: "Current main", slug: "main", data: defaultResumeData },
				{
					id: "trashed-main",
					userId: "alice",
					name: "Trashed main",
					slug: "trashed-main",
					data: defaultResumeData,
					trashedAt: new Date(),
				},
			]);
			await tx.insert(resume).values([
				{
					id: "language-copy",
					userId: "alice",
					name: "Language copy",
					slug: "language-copy",
					data: defaultResumeData,
					variantKind: "language",
					baseResumeId: "main",
				},
				{
					id: "job-copy",
					userId: "alice",
					name: "Job copy",
					slug: "job-copy",
					data: defaultResumeData,
					variantKind: "job",
					baseResumeId: "trashed-main",
				},
			]);
			const list = documentsDto.list.output.parse(await documentsService.list({ userId: "alice", trashed: false }));
			expect(list).toEqual(
				expect.arrayContaining([
					expect.objectContaining({ id: "main", variantKind: "base", baseResumeName: null }),
					expect.objectContaining({ id: "language-copy", variantKind: "language", baseResumeName: "Current main" }),
					expect.objectContaining({ id: "job-copy", variantKind: "job", baseResumeName: "Trashed main" }),
				]),
			);
			expect(list.some((item) => item.id === "trashed-main")).toBe(false);
		}),
	);
});

it("does not project another owner's main CV even for a malformed legacy link", async () => {
	const admin = database.admin();
	const fixture = await admin.connect();
	try {
		await fixture.query("BEGIN");
		await fixture.query("SET LOCAL session_replication_role = replica");
		await fixture.query(
			"INSERT INTO resume (id,user_id,name,slug,data,variant_kind,base_resume_id) VALUES " +
				"('foreign-main','bob','Private title','foreign-main',$1,'base',NULL)," +
				"('invalid-copy','alice','My copy','invalid-copy',$1,'language','foreign-main')",
			[data],
		);
		await fixture.query("COMMIT");
	} catch (error) {
		await fixture.query("ROLLBACK");
		throw error;
	} finally {
		fixture.release();
	}
	// Exercise the explicit owner predicates with a connection that bypasses RLS.
	const list = await withDatabasePool(admin, () => documentsService.list({ userId: "alice", trashed: false }));
	expect(list.find((item) => item.id === "invalid-copy")).toMatchObject({
		variantKind: "language",
		baseResumeName: null,
	});
	expect(list.some((item) => item.id === "foreign-main")).toBe(false);
});
