export type DashboardWidth = "default" | "wide" | "form";

/** One route policy drives both the shell header and its page canvas before render. */
export function dashboardWidth(pathname: string): DashboardWidth {
	const path = pathname.replace(/\/$/u, "");
	if (/^\/dashboard\/applications(?:\/|$)/u.test(path)) return "wide";
	if (path === "/dashboard/welcome") return "form";
	if (path.startsWith("/dashboard/import/")) return "wide";
	if (/^\/dashboard\/settings(?:\/|$)/u.test(path)) return "wide";
	if (
		[
			"/dashboard",
			"/dashboard/resumes",
			"/dashboard/cover-letters",
			"/dashboard/applications",
			"/dashboard/review-guide",
			"/dashboard/career/information",
			"/dashboard/career/knowledge/facts",
			"/dashboard/trash",
			"/dashboard/users",
		].includes(path)
	)
		return "wide";
	// Workspaces, comparisons and individual records retain their existing canvas/form limits.
	return "default";
}
