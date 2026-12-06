import { describe, expect, it } from "vite-plus/test";
import { defaults } from "./choices";
import { parseStylePreferences } from "./preferences";
import { formatStyleLook } from "./share-look";

const translate = ({ message }: { message?: string }) => message ?? "";

describe("Style lab sharing", () => {
	it("lists the preset and selected overrides with readable values", () => {
		const text = formatStyleLook(
			{
				...defaults,
				preset: "warm-paper",
				appearance: "dark",
				accent: "teal",
				customAccent: "#129abc",
				pageTint: "warm",
				font: "readex",
				headingFont: "alexandria",
				baseSize: 18.5,
				shadow: 0,
				density: "compact",
			},
			translate,
		);
		expect(text.split("\n\n")[0]).toBe(
			[
				"Preset: Warm Paper",
				"- Appearance: Dark",
				"- Density: Compact",
				"- Base text size: 18.5px",
				"- Accent color: Teal (#83cec5)",
				"- Custom accent: #129ABC",
				"- Page tint: Warm (#201b16)",
				"- Body font: Readex Pro",
				"- Shadow depth: 0%",
			].join("\n"),
		);
	});

	it("lists just the preset when its defaults are selected", () => {
		expect(formatStyleLook(defaults, translate)).toBe('Preset: Current\n\n{"preset":"current"}');
	});

	it("restores the full settings from the readable message and from its code", () => {
		const look = { ...defaults, preset: "neon-pick", headingFont: "cairo", controlHeight: 48 } as const;
		const message = formatStyleLook(look, translate);
		const code = message.split("\n\n")[1] ?? "";
		expect(parseStylePreferences(`  ${message.replaceAll("\n", "\r\n")}\n`)).toEqual(look);
		expect(code).toContain('"preset":"paper-and-pine"');
		expect(parseStylePreferences(code)).toEqual(look);
		expect(parseStylePreferences(code.replace("paper-and-pine", "neon-pick"))).toEqual(look);
		expect(parseStylePreferences(message.replace('"controlHeight":48', '"controlHeight":10'))).toBeNull();
	});
});
