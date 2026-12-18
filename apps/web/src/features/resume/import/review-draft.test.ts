// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vite-plus/test";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import {
	createReviewState,
	listReviewDrafts,
	readReviewDraft,
	removeReviewDraft,
	saveReviewDraft,
	updateReviewDraft,
} from "./review-draft";

const identity = { ownerId: "review-owner", flowId: "550e8400-e29b-41d4-a716-446655440000" };
type FakeRequest = { result?: unknown; onsuccess?: () => void; onupgradeneeded?: () => void };
const rows = new Map<string, unknown>();
const database = {
	createObjectStore: () => {},
	close: () => {},
	transaction: () => {
		const tx: { oncomplete?: () => void; onerror?: () => void; onabort?: () => void } = {};
		const store = {
			openCursor: () => {
				const request: FakeRequest = {};
				const entries = rows.entries();
				const next = () => {
					const row = entries.next();
					request.result = row.done
						? null
						: { key: row.value[0], value: row.value[1], continue: next, delete: () => rows.delete(row.value[0]) };
					queueMicrotask(() => {
						request.onsuccess?.();
						if (row.done) queueMicrotask(() => tx.oncomplete?.());
					});
				};
				next();
				return request;
			},
			put: (value: unknown, key: string) => {
				rows.set(key, value);
				queueMicrotask(() => tx.oncomplete?.());
			},
			get: (key: string) => {
				const request: FakeRequest = {};
				queueMicrotask(() => {
					request.result = rows.get(key);
					request.onsuccess?.();
					queueMicrotask(() => tx.oncomplete?.());
				});
				return request;
			},
			delete: (key: string) => {
				rows.delete(key);
				queueMicrotask(() => tx.oncomplete?.());
			},
		};
		return Object.assign(tx, { objectStore: () => store });
	},
};
afterEach(async () => {
	await removeReviewDraft(identity);
	rows.clear();
	vi.unstubAllGlobals();
});

function stubDatabase() {
	vi.stubGlobal("indexedDB", {
		open: () => {
			const request: FakeRequest = {};
			queueMicrotask(() => {
				request.result = database;
				request.onupgradeneeded?.();
				request.onsuccess?.();
			});
			return request;
		},
	});
}

it.each(["pdf", "docx"])("saves and restores %s issue targets and confirmed resolutions", async (kind) => {
	stubDatabase();
	const issue = {
		field: "location" as const,
		source: "Cairo",
		section: "experience" as const,
		entryIndex: 0,
		...(kind === "docx" ? { sourceLines: { start: 1, end: 2 } } : {}),
	};
	const state = { ...createReviewState(defaultResumeData, identity.flowId), resolvedIssues: { 0: true } };
	const docxSourceText = kind === "docx" ? "نُورة مثال\nCairo" : undefined;
	await saveReviewDraft({
		version: 1,
		...identity,
		expiresAt: Date.now() + 60_000,
		file: new File(["resume"], `resume.${kind}`),
		...(docxSourceText ? { docxSourceText } : {}),
		initial: defaultResumeData,
		pages: [{ page: 1, text: "Resume" }],
		issues: [issue],
		partial: false,
		state,
	});

	const restored = await readReviewDraft(identity);
	expect(restored?.docxSourceText).toBe(docxSourceText);
	expect(await readReviewDraft({ ...identity, ownerId: "other-owner" })).toBeNull();

	expect(restored?.issues).toEqual([issue]);
	expect(restored?.state.resolvedIssues).toEqual({ 0: true });
	const legacyFlowId = "550e8400-e29b-41d4-a716-446655440001";
	await saveReviewDraft({
		version: 1,
		...identity,
		flowId: legacyFlowId,
		expiresAt: Date.now() + 60_000,
		file: new File(["resume"], "resume.pdf"),
		initial: defaultResumeData,
		pages: [{ page: 1, text: "Resume" }],
		issues: [{ field: "position", source: "Engineer" }],
		partial: false,
		state: createReviewState(defaultResumeData, legacyFlowId),
	});
	expect(await readReviewDraft({ ...identity, flowId: legacyFlowId })).toMatchObject({
		issues: [{ field: "position", source: "Engineer" }],
	});
});

it("lists only the current owner's unexpired checkpoints in newest-first order", async () => {
	stubDatabase();
	const now = Date.now();
	const draft = {
		version: 1 as const,
		...identity,
		expiresAt: now + 60_000,
		file: new File(["pdf"], "example.pdf"),
		initial: defaultResumeData,
		pages: [],
		issues: [],
		partial: false,
		state: createReviewState(defaultResumeData, identity.flowId),
	};
	const newer = { ...draft, flowId: crypto.randomUUID(), expiresAt: now + 90_000 };
	const expired = { ...draft, flowId: crypto.randomUUID(), expiresAt: now - 1 };
	await saveReviewDraft(draft);
	await saveReviewDraft(newer);
	await saveReviewDraft({ ...draft, ownerId: "other-owner" });
	rows.set(JSON.stringify([expired.ownerId, expired.flowId]), expired);

	expect(await listReviewDrafts(identity.ownerId)).toEqual([
		{ flowId: newer.flowId, fileName: "example.pdf", expiresAt: newer.expiresAt },
		{ flowId: draft.flowId, fileName: "example.pdf", expiresAt: draft.expiresAt },
	]);
	expect(await listReviewDrafts("missing-owner")).toEqual([]);
	expect(await readReviewDraft(expired)).toBeNull();

	await removeReviewDraft(identity);
	await expect(updateReviewDraft(draft)).rejects.toThrow();
	expect(await readReviewDraft(identity)).toBeNull();
});
