import type { StylePreferences } from "./choices";
import { useCallback, useEffect, useRef } from "react";
import { motionSampleTarget, targetSelector } from "./control-targets";

const motionFrames: Record<"preset" | "full" | "reduced", Keyframe[]> = {
	preset: [
		{ opacity: 0.45, transform: "translateY(var(--space-8))" },
		{ opacity: 1, transform: "translateY(0)" },
	],
	full: [
		{ opacity: 0.2, transform: "translateY(var(--space-16))" },
		{ opacity: 1, transform: "translateY(0)" },
	],
	reduced: [{ opacity: 0.65 }, { opacity: 1 }],
};
const durations = { preset: 220, full: 320, reduced: 140 };

export function usePageMotionSample(workspace: Element | null) {
	const animation = useRef<Animation | null>(null);
	const frame = useRef(0);
	const cancel = useCallback(() => {
		cancelAnimationFrame(frame.current);
		animation.current?.cancel();
		animation.current = null;
	}, []);
	useEffect(() => cancel, [cancel]);

	return useCallback(
		(choice: StylePreferences["motion"]) => {
			cancel();
			if (!workspace || choice === "none") return;
			const motion = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "reduced" : choice;
			frame.current = requestAnimationFrame(() => {
				const scope =
					workspace.querySelector("[data-style-lab-gallery]") ??
					workspace.querySelector("[data-style-lab-page]:not([hidden])");
				if (!scope) return;
				const viewport = workspace.getBoundingClientRect();
				const { left, right, top, bottom } = viewport.width
					? viewport
					: { left: 0, right: window.innerWidth, top: 0, bottom: window.innerHeight };
				const isVisible = (element: Element) => {
					const bounds = element.getBoundingClientRect();
					return (
						!element.closest("[inert], [data-style-lab-trigger]") &&
						bounds.width > 0 &&
						bounds.height > 0 &&
						bounds.bottom > Math.max(0, top) &&
						bounds.top < Math.min(window.innerHeight, bottom) &&
						bounds.right > Math.max(0, left) &&
						bounds.left < Math.min(window.innerWidth, right)
					);
				};
				const target =
					Array.from(scope.querySelectorAll(motionSampleTarget)).find(isVisible) ??
					Array.from(scope.querySelectorAll(targetSelector("motion"))).find(isVisible);
				// Animate one element while the lab's CSS animation and transition pause stays in effect.
				if (target)
					animation.current = target.animate(motionFrames[motion], { duration: durations[motion], easing: "ease-out" });
			});
		},
		[cancel, workspace],
	);
}
