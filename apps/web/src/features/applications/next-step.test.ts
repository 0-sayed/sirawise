import type { Application } from "./types";
import { describe, expect, it } from "vite-plus/test";
import { getNextStep } from "./next-step";

const NOW = new Date("2026-09-28T12:00:00Z");
const day = (offset: number) => new Date(NOW.getTime() + offset * 86_400_000);

type Source = Parameters<typeof getNextStep>[0];

const application = (patch: Partial<Source> = {}): Source => ({
	status: "applied",
	activity: [{ id: "s1", type: "stage", stage: "applied", at: day(-3) }],
	followUpAt: null,
	followUpNote: null,
	appliedAt: day(-3),
	...patch,
});

const interview = (at: Date, id = "i1"): Application["activity"][number] => ({
	id,
	type: "interview",
	at,
	kind: "onsite",
	durationMinutes: 60,
	location: "",
	notes: "",
	participants: [],
	audience: "other",
	timezone: "UTC",
});

describe("getNextStep", () => {
	it("chooses the earliest dated next action", () => {
		const step = getNextStep(
			application({
				status: "interview",
				followUpAt: day(1),
				activity: [interview(day(-2), "past"), interview(day(5), "later"), interview(day(2), "soon")],
			}),
			NOW,
		);
		expect(step).toMatchObject({ kind: "follow-up", at: day(1) });
	});

	it("suggests a follow-up after ten days without a reply, and counts the wait before that", () => {
		expect(getNextStep(application(), NOW)).toEqual({ kind: "waiting", days: 3 });
		const quiet = application({ activity: [{ id: "s1", type: "stage", stage: "applied", at: day(-12) }] });
		expect(getNextStep(quiet, NOW)).toEqual({ kind: "no-reply", days: 12 });
	});
});

it("prioritizes an ongoing interview and suppresses dated steps when closed", () => {
	const activity = [interview(new Date(NOW.getTime() - 30 * 60000), "ongoing")];
	expect(getNextStep(application({ activity, followUpAt: day(-1) }), NOW)).toMatchObject({
		kind: "interview",
		interview: { id: "ongoing" },
	});
	expect(getNextStep(application({ activity, followUpAt: day(-1), status: "closed" }), NOW)).toEqual({
		kind: "closed",
	});
});

it("keeps today's date-only follow-up out of the overdue state", () => {
	const now = new Date(2026, 11, 17, 15);
	const followUpAt = new Date(2026, 11, 17, 0);
	expect(getNextStep(application({ followUpAt }), now)).toMatchObject({ kind: "follow-up", overdue: false });
	expect(getNextStep(application({ followUpAt: new Date(2026, 11, 16, 23) }), now)).toMatchObject({
		kind: "follow-up",
		overdue: true,
	});
});

it("shows the waiting state when a follow-up note has no date", () => {
	const item = application({ followUpAt: null, followUpNote: "Private note without a date" });
	expect(getNextStep(item, NOW)).toMatchObject({ kind: "waiting" });
});
