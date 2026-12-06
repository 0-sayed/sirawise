import type { StylePreferences } from "./choices";

export const sharedPresetKeys = {
	current: "current",
	"clean-white": "pure-white",
	"warm-paper": "warm-paper",
	"opus-pick": "deep-forest",
	"sol-pick": "calm-mint",
	"astra-pick": "ink-and-green",
	"neon-pick": "paper-and-pine",
} as const satisfies Record<StylePreferences["preset"], string>;

export function readPresetKey(value: unknown) {
	return Object.entries(sharedPresetKeys).find(([, code]) => code === value)?.[0] ?? value;
}
