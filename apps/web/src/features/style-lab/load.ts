function loadStyleLab() {
	if (import.meta.env.VITE_ENABLE_STYLE_LAB !== "false")
		return async () => {
			await import("./entry");
			return import("./panel-window");
		};
}

export const styleLab = loadStyleLab();
