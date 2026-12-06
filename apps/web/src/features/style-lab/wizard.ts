import type { StylePreferences, StyleSetting } from "./choices";

function round<K extends StyleSetting>(setting: K, first: StylePreferences[K], second: StylePreferences[K]) {
	return { setting, values: [first, second] as const };
}

export const wizardRounds = [
	round("neutralTone", "warm", "cool"),
	round("titleScale", "subtle", "pronounced"),
	round("density", "roomy", "compact"),
	round("corners", "round", "sharp"),
	round("brandCoverage", "actions", "surfaces"),
	round("headingWeight", "medium", "bold"),
] as const;

export type WizardPick = 0 | 1 | null;

export function wizardResult(initial: StylePreferences, picks: readonly WizardPick[]) {
	return picks.reduce<StylePreferences>((look, pick, index) => {
		const round = wizardRounds[index];
		return round && pick !== null ? { ...look, [round.setting]: round.values[pick] } : look;
	}, initial);
}
