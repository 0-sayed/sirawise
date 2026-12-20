import { expect, it } from "vite-plus/test";
import { aggregateUsers, deviceFromAgent } from "./insights";

const now = new Date("2026-12-20T21:00:00Z");
const user = {
	createdAt: new Date("2026-12-13T21:00:00Z"),
	emailVerified: true,
	uiLocale: "ar-SA",
	lastActiveAt: null,
	sessionUpdatedAt: null,
	ipAddress: null,
	userAgent: null,
	google: true,
	credential: true,
};

it("counts the Riyadh week and rolling cutoff, with both sign-in methods", () => {
	const result = aggregateUsers([user, { ...user, createdAt: now }], now, () => null);
	expect(result.tiles).toMatchObject({ total: 2, new7: 2, previous7: 0, active7: 0 });
	expect(result.methods).toEqual({ google: 2, credential: 2 });
	expect(result.weeks).toHaveLength(8);
	expect(result.weeks.at(-1)).toEqual({ date: "2026-12-21", count: 1 });
	expect(result.countries).toEqual([{ code: null, count: 2 }]);
});

it("uses the later activity and tests day crossings and attention cutoffs", () => {
	const result = aggregateUsers(
		[
			{ ...user, lastActiveAt: new Date("2026-12-13T21:00:00Z"), sessionUpdatedAt: new Date("2026-12-14T21:00:00Z") },
			{ ...user, emailVerified: false, createdAt: new Date("2026-11-20T21:00:00Z") },
		],
		now,
		() => null,
	);
	expect(result.returned).toBe(1);
	expect(result.attention).toEqual({ unconfirmed: 1, inactive: 1 });
	expect(result.tiles.active7).toBe(1);
});

it("classifies the device without returning the agent", () => {
	expect(deviceFromAgent("Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile")).toBe("phone");
	expect(deviceFromAgent("Mozilla/5.0 (Linux; Android 13) Chrome/120 Safari")).toBe("tablet");
	expect(deviceFromAgent("Mozilla/5.0 (Windows NT 10.0) Chrome/120")).toBe("computer");
	expect(deviceFromAgent("Example Bot/1.0")).toBe("unknown");
});

it("does not count a user as both active and inactive exactly 30 days after activity", () => {
	const createdAt = new Date("2026-11-01T00:00:00Z");
	const lastActiveAt = new Date("2026-11-20T21:00:00Z");
	const result = aggregateUsers([{ ...user, createdAt, lastActiveAt }], now, () => null);
	expect(result.attention.inactive).toBe(1);
	expect(result.tiles.active30).toBe(0);
});
