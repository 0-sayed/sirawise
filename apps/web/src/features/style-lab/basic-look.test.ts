import { describe, expect, it } from "vite-plus/test";
import { chooseReading, chooseStyle, chooseSurface, chooseTypeScale, typeScales } from "./basic-look";
import { defaults, ranges } from "./choices";

describe("grouped style choices", () => {
	it("applies both reading presets and preserves accessible status colors", () => {
		const base = { ...defaults, statusColors: "accessible" as const };
		const easier = chooseReading(chooseStyle(base, "palette", "burgundy"), true);
		expect(easier).toMatchObject({
			baseSize: 19,
			textSize: "larger",
			contrast: "high",
			motion: "reduced",
			statusColors: "accessible",
		});
		expect(chooseReading(easier, false)).toMatchObject({ ...base, palette: "burgundy" });
	});

	it("makes a chosen shape replace a saved fine radius", () => {
		for (const value of ["sharp", "medium", "round"] as const) {
			expect(chooseStyle({ ...defaults, radius: 18 }, "corners", value)).toMatchObject({
				corners: value,
				radius: undefined,
			});
		}
	});

	it("replaces fine density settings as a group", () => {
		const look = { ...defaults, controlHeight: 52, headerHeight: "compact", applicationSpacing: "compact" } as const;
		expect(chooseStyle(look, "density", "roomy")).toMatchObject({
			density: "roomy",
			controlHeight: undefined,
			headerHeight: "preset",
			applicationSpacing: "preset",
			cardPadding: "preset",
		});
	});

	it("pairs surface edges and shadows and locks the type scale", () => {
		expect(chooseSurface({ ...defaults, shadow: 15, borderStrength: 60 }, "bordered")).toMatchObject({
			surfaces: "bordered",
			border: "strong",
			shadow: undefined,
			borderStrength: undefined,
		});
		expect(
			chooseTypeScale({ ...defaults, textSize: "larger", lineHeight: ranges.lineHeight.min }, "large"),
		).toMatchObject({
			textSize: "preset",
			baseSize: 19,
			lineHeight: typeScales.large.lineHeight,
			arabicLeading: "most",
			titleScale: "pronounced",
		});
	});
});
