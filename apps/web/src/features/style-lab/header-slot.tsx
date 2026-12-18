import { createContext, use, useCallback } from "react";

export type HeaderSlot = { node: HTMLSpanElement; compact: boolean; withTheme: boolean };
export const StyleLabAccountContext = createContext<((trigger: HTMLElement | null) => void) | null>(null);
export const StyleLabHeaderContext = createContext<((slot: HeaderSlot, present: boolean) => void) | null>(null);

export function StyleLabHeaderSlot({ compact = false, withTheme = false }: { compact?: boolean; withTheme?: boolean }) {
	const register = use(StyleLabHeaderContext);
	const ref = useCallback(
		(node: HTMLSpanElement | null) => {
			if (!node || !register) return;
			const slot = { node, compact, withTheme };
			register(slot, true);
			return () => register(slot, false);
		},
		[compact, register, withTheme],
	);
	return register ? <span ref={ref} className="contents" /> : null;
}
