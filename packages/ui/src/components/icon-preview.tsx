import type { IconName } from "./icon";
import { useSyncExternalStore } from "react";

type Preview = (name: IconName) => string;
const listeners = new Set<() => void>();
let preview: Preview | undefined;

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function setIconPreview(next: Preview | undefined) {
	if (preview === next) return;
	preview = next;
	for (const listener of listeners) listener();
}

export function useIconPreview(name: IconName) {
	return useSyncExternalStore(
		subscribe,
		() => preview?.(name),
		() => undefined,
	);
}
