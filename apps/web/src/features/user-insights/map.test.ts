import { expect, it } from "vite-plus/test";
import { countryIds } from "./country-codes";
import { buildMap } from "./map";

it("draws known countries with count-sized markers and skips unknown country", () => {
	const map = buildMap([
		{ code: "SA", count: 30 },
		{ code: "GB", count: 3 },
		{ code: "BH", count: 1 },
		{ code: null, count: 2 },
	]);
	expect(map.land.length).toBeGreaterThan(50);
	expect(map.markers.map(({ code }) => code)).toEqual(["SA", "GB", "BH"]);
	expect(map.markers[0]?.radius).toBeGreaterThan(map.markers[1]?.radius ?? Infinity);
});

it("keeps islands and city states inside the drawing bounds", () => {
	const codes = ["BH", "SG", "MT", "MC", "MV", "KW", "QA", "AE"];
	const { markers } = buildMap(codes.map((code) => ({ code, count: 1 })));
	expect(markers).toHaveLength(codes.length);
	for (const { x, y, radius } of markers) {
		expect(x).toBeGreaterThanOrEqual(radius);
		expect(y).toBeGreaterThanOrEqual(radius);
		expect(x + radius).toBeLessThanOrEqual(760);
		expect(y + radius).toBeLessThanOrEqual(280);
	}
});
it("does not invent a location for unknown users", () => {
	expect(buildMap([{ code: null, count: 1 }]).markers).toEqual([]);
});

it("places all supported countries and territories, including those absent from the outline", () => {
	const codes = Object.keys(countryIds);
	const { markers } = buildMap(codes.map((code) => ({ code, count: 1 })));
	expect(markers.map((m) => m.code).sort()).toEqual(codes.sort());
	expect(markers.every(({ x, y, radius: r }) => x >= r && x <= 760 - r && y >= r && y <= 280 - r)).toBe(true);
});
