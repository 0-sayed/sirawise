function loadStyleLab() {
	if (import.meta.env.VITE_ENABLE_STYLE_LAB !== "false") return () => import("./entry");
}

export const styleLab = loadStyleLab();
