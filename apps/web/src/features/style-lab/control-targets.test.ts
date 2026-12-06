import { describe, expect, it } from "vite-plus/test";
import { defaults, groups, rangeKeys, settingKeys } from "./choices";
import { controlTargets, targetSelector } from "./control-targets";
import { currentDifferences, resetSetting } from "./style-differences";

describe("Style lab control targets", () => {
	it("maps every preference and rendered control exactly once", () => {
		const settings = [...settingKeys, ...rangeKeys, "customAccent", "customSecondary"].sort();
		expect(Object.keys(controlTargets).sort()).toEqual(settings);
		expect(["preset", ...groups.flatMap((group) => group.settings.map(([name]) => name))].sort()).toEqual(settings);
	});

	it("gives each control a hint and a valid selector", () => {
		for (const [name, { hint, targets }] of Object.entries(controlTargets)) {
			expect(hint.message, name).toBeTruthy();
			expect(new Set(targets).size, name).toBe(targets.length);
			expect(targets.length, name).toBeGreaterThan(0);
		}
	});

	it("only targets selected tabs, enabled primary actions and adjustable tags", () => {
		expect(targetSelector("selection")).toContain('[data-style-part~="segment"][data-checked]');
		expect(targetSelector("primary")).toContain(':not(:disabled, [aria-disabled="true"])');
		expect(targetSelector("tag")).toContain('[data-style-part~="tag"]');
		expect(targetSelector("tag")).not.toContain('[data-style-part~="status"]');
	});
});

describe("differences from Current", () => {
	it("includes the preset, explicit options, zero and custom color", () => {
		const look = { ...defaults, preset: "opus-pick", tag: "outline", shadow: 0, customAccent: "#28583e" } as const;
		expect(currentDifferences(defaults)).toHaveLength(0);
		expect(currentDifferences(look).map(({ name, value }) => [name, value])).toEqual([
			["preset", "opus-pick"],
			["customAccent", "#28583e"],
			["shadow", 0],
			["tag", "outline"],
		]);
		expect(resetSetting(look, "preset")).toEqual({ ...look, preset: "current" });
		expect(resetSetting(look, "tag")).toEqual({ ...look, tag: "preset" });
		expect(resetSetting(look, "shadow")).toEqual({ ...look, shadow: undefined });
		expect(resetSetting(look, "customAccent")).toEqual({ ...look, customAccent: undefined });
	});
});
