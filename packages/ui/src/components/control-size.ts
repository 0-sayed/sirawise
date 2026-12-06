/** Shared control heights. Paired toolbar controls expand together on touch. */
export const controlHeights = {
	default: "h-(--control-height)",
	sm: "h-(--control-height-sm)",
	lg: "h-(--control-height-lg)",
	toolbar: "h-(--control-height) pointer-coarse:h-(--control-height-lg)",
} as const;
