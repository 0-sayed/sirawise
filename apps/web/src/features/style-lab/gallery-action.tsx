import type { PreviewOption } from "./use-style-highlight";
import { useLingui } from "@lingui/react";
import { createContext, useContext, useSyncExternalStore } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { panelCopy } from "./panel-copy";

export function createGalleryActions() {
	let current: PreviewOption | undefined;
	const listeners = new Set<() => void>();
	return {
		read: () => current,
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		set(next?: PreviewOption) {
			if (current?.name === next?.name && current?.value === next?.value && current?.group === next?.group) return;
			current = next;
			for (const listener of listeners) listener();
		},
	};
}

export const GalleryActionContext = createContext<{
	actions: ReturnType<typeof createGalleryActions>;
	open: (option: PreviewOption) => void;
} | null>(null);

const subscribeInactive = () => () => {};

export function GalleryAction({ group, value }: { group: string; value?: string | number }) {
	const { i18n } = useLingui();
	const context = useContext(GalleryActionContext);
	const visible = useSyncExternalStore(context?.actions.subscribe ?? subscribeInactive, () => {
		const option = context?.actions.read();
		return Boolean(
			option && (option.group ?? option.name) === group && (value === undefined || option.value === value),
		);
	});
	if (!context || !visible) return null;
	return (
		<Button
			size="compact"
			variant="secondary"
			dir={i18n.locale === "ar-SA" ? "rtl" : "ltr"}
			data-style-gallery-action
			onClick={() => {
				const option = context.actions.read();
				if (option) context.open(option);
			}}
		>
			<Icon name="arrow-up-right" />
			{i18n._(panelCopy.viewInGallery)}
		</Button>
	);
}
