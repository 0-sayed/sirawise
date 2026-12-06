import { expect, it } from "vite-plus/test";
import { defaults } from "./choices";
import { advanceHistory, bufferHistory, createHistory } from "./history";
import { formatLookFragment, parseLookFragment } from "./look-link";
import { wizardResult, wizardRounds } from "./wizard";

it("shares only validated settings and ignores unknown link keys", () => {
	const look = { ...defaults, preset: "warm-paper", customAccent: "#115e59" } as const;
	expect(parseLookFragment(formatLookFragment(look))).toEqual(look);
	const fragment = (value: unknown) => `#style-lab=${encodeURIComponent(JSON.stringify(value))}`;
	expect(parseLookFragment(fragment({ density: "roomy", unknown: false }))).toEqual({ ...defaults, density: "roomy" });
	expect(parseLookFragment(fragment({ density: "large", accent: "teal" }))).toBeNull();
	expect(parseLookFragment(fragment({ baseSize: 13 }))).toBeNull();
});

it("keeps 20 history steps, including presets, and clears redo on a new edit", () => {
	let history = createHistory(defaults);
	for (let index = 0; index < 21; index++) {
		history = advanceHistory(history, { ...defaults, preset: index % 2 ? "warm-paper" : "clean-white" });
	}
	expect(history.past).toHaveLength(20);
	history = advanceHistory(history, "undo");
	expect(history.present.preset).toBe("warm-paper");
	expect(advanceHistory(history, "redo").present.preset).toBe("clean-white");
	expect(advanceHistory(history, { ...history.present, appearance: "dark" }).future).toEqual([]);
});

it("changes one setting per wizard round and keeps unrelated choices", () => {
	expect(wizardRounds).toHaveLength(6);
	const initial = { ...defaults, preset: "warm-paper", customAccent: "#115e59" } as const;
	const all = wizardResult(initial, [0, 1, 0, 1, 1, 0]);
	expect(wizardRounds.every(({ setting }) => all[setting] !== initial[setting])).toBe(true);
	expect(all.customAccent).toBe(initial.customAccent);
	expect(all.preset).toBe(initial.preset);
	expect(wizardResult(initial, [])).toBe(initial);
});

it("buffers discrete steps and combines repeated slider input before undo or persistence", () => {
	const history = bufferHistory(defaults);
	const warm = { ...defaults, preset: "warm-paper" } as const;
	const compact = { ...warm, density: "compact" } as const;
	history.change(warm);
	history.change({ ...warm, baseSize: 17 }, "baseSize");
	const larger = { ...warm, baseSize: 18 };
	history.change(larger, "baseSize");
	history.change({ ...larger, density: compact.density });
	expect(history.canUndo()).toBe(true);
	expect(history.navigate("undo")).toBe(true);
	expect(history.present()).toEqual(larger);
	expect(history.navigate("undo")).toBe(true);
	expect(history.present()).toEqual(warm);
	expect(history.navigate("undo")).toBe(true);
	expect(history.present()).toEqual(defaults);
	expect(history.canRedo()).toBe(true);
	history.change({ ...defaults, baseSize: 17 }, "baseSize");
	history.change(defaults, "baseSize");
	history.flush();
	expect(history.canUndo()).toBe(false);
	expect(history.canRedo()).toBe(true);
});
