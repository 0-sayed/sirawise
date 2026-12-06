/** Shared control heights. Paired toolbar controls expand together on touch. */
export const controlHeights = {
	default: "h-(--control-height) pointer-coarse:min-h-12",
	sm: "h-(--control-height-sm) pointer-coarse:min-h-12",
	lg: "h-(--control-height-lg) pointer-coarse:min-h-12",
	toolbar: "h-(--control-height) pointer-coarse:h-(--control-height-lg) pointer-coarse:min-h-12",
} as const;
