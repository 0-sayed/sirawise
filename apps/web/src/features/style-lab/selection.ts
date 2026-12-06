import type { LabSetting, StylePreferences } from "./choices";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { rangeKeys, settingKeys } from "./choices";
import { supportedHeadingWeight } from "./fonts";

const keys = [...settingKeys, ...rangeKeys, "customAccent", "customSecondary"] as const;
type Snapshot<Key extends LabSetting> = { value: StylePreferences[Key] };
type Selections = { [Key in LabSetting]: Snapshot<Key> };

function getValue(preferences: StylePreferences, name: LabSetting) {
	return name === "headingWeight" ? supportedHeadingWeight(preferences) : preferences[name];
}

export function createSelection(initial: StylePreferences) {
	const snapshots = Object.fromEntries(keys.map((name) => [name, { value: getValue(initial, name) }])) as Selections;
	const listeners = new Map<LabSetting, Set<() => void>>();
	const lookListeners = new Set<() => void>();
	let look = initial;
	return {
		look: () => look,
		subscribeLook(listener: () => void) {
			lookListeners.add(listener);
			return () => lookListeners.delete(listener);
		},
		read: <Key extends LabSetting>(name: Key): Snapshot<Key> => snapshots[name],
		subscribe(name: LabSetting, listener: () => void) {
			let subscribed = listeners.get(name);
			if (!subscribed) {
				subscribed = new Set();
				listeners.set(name, subscribed);
			}
			subscribed.add(listener);
			return () => {
				subscribed.delete(listener);
			};
		},
		publish(next: StylePreferences) {
			if (look === next) return;
			look = next;
			const changed: LabSetting[] = [];
			for (const name of keys) {
				const value = getValue(next, name);
				if (snapshots[name].value === value) continue;
				// Replace the snapshot even if Undo returns to an earlier value before React paints.
				Object.assign(snapshots, { [name]: { value } });
				changed.push(name);
			}
			for (const name of changed) {
				for (const listener of listeners.get(name) ?? []) listener();
			}
			for (const listener of lookListeners) listener();
		},
	};
}

export type Selection = ReturnType<typeof createSelection>;

function createLookSnapshot(selection: Selection, names?: readonly LabSetting[]) {
	let previous = selection.look();
	return () => {
		const next = selection.look();
		if (next !== previous && (!names || names.some((name) => next[name] !== previous[name]))) previous = next;
		return previous;
	};
}

export function useLook(selection: Selection, names?: readonly LabSetting[]) {
	const snapshot = useMemo(() => createLookSnapshot(selection, names), [selection, names]);
	return useSyncExternalStore(selection.subscribeLook, snapshot);
}

export function useSelection<Key extends LabSetting>(selection: Selection, name: Key) {
	const subscribe = useCallback((listener: () => void) => selection.subscribe(name, listener), [selection, name]);
	return useSyncExternalStore(subscribe, () => selection.read(name));
}
