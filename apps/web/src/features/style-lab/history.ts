import type { StylePreferences } from "./choices";
import { rangeKeys, settingKeys } from "./choices";

const historyLimit = 20;
type History = { past: StylePreferences[]; present: StylePreferences; future: StylePreferences[] };
type ScrubSetting = (typeof rangeKeys)[number] | "customAccent" | "customSecondary";
const keys = [...settingKeys, ...rangeKeys, "customAccent", "customSecondary"] as const;

export function sameLook(first: StylePreferences, second: StylePreferences) {
	return keys.every((key) => first[key] === second[key]);
}

export function createHistory(present: StylePreferences): History {
	return { past: [], present, future: [] };
}

export function advanceHistory(history: History, action: StylePreferences | "undo" | "redo"): History {
	const { past, present, future } = history;
	if (action === "undo") {
		const previous = past.at(-1);
		return previous ? { past: past.slice(0, -1), present: previous, future: [present, ...future] } : history;
	}
	if (action === "redo") {
		const [next, ...remaining] = future;
		return next ? { past: [...past, present], present: next, future: remaining } : history;
	}
	if (sameLook(present, action)) return history;
	return { past: [...past, present].slice(-historyLimit), present: action, future: [] };
}

export function bufferHistory(initial: StylePreferences) {
	let history = createHistory(initial);
	let pending: StylePreferences[] = [];
	let lastScrub: ScrubSetting | undefined;
	const present = () => pending.at(-1) ?? history.present;
	const flush = () => {
		for (const look of pending) history = advanceHistory(history, look);
		pending = [];
		lastScrub = undefined;
	};
	return {
		present,
		canUndo: () => pending.length > 0 || history.past.length > 0,
		canRedo: () => !pending.length && history.future.length > 0,
		flush,
		endScrub: () => {
			lastScrub = undefined;
		},
		change(look: StylePreferences, scrub?: ScrubSetting) {
			if (sameLook(present(), look)) return false;
			if (scrub !== undefined && scrub === lastScrub) {
				pending.pop();
				if (sameLook(present(), look)) {
					lastScrub = undefined;
					return true;
				}
			}
			pending.push(look);
			lastScrub = scrub;
			return true;
		},
		navigate(action: "undo" | "redo") {
			flush();
			const next = advanceHistory(history, action);
			if (next === history) return false;
			history = next;
			return true;
		},
	};
}
