import { createContext, use, useCallback } from "react";

type HeaderSlot = { node: HTMLSpanElement; withTheme: boolean };
export const StyleLabHeaderContext = createContext<((slot: HeaderSlot, present: boolean) => void) | null>(null);

export function StyleLabHeaderSlot({ withTheme = false }: { withTheme?: boolean }) {
	const register = use(StyleLabHeaderContext);
	const ref = useCallback(
		(node: HTMLSpanElement | null) => {
			if (!node || !register) return;
			const slot = { node, withTheme };
			register(slot, true);
			return () => register(slot, false);
		},
		[register, withTheme],
	);
	return register ? <span ref={ref} className="contents" /> : null;
}
