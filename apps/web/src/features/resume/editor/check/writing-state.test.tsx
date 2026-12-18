import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { WritingTab } from "./writing-tab";

const summary = vi.hoisted(() => ({ state: "off", pendingCount: null }));
vi.mock("../proposals/review-panel", () => ({
	useResumeReviewSummary: () => summary,
	ResumeReviewWorkspace: () => <p>Review controls</p>,
}));
vi.mock("@/features/usage/start-plan-usage", () => ({ StartPlanUsage: () => <p>Start plan</p> }));
afterEach(cleanup);
it("shows a clear disabled state without offering unavailable review controls", () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	render(
		<I18nProvider i18n={i18n}>
			<WritingTab />
		</I18nProvider>,
	);
	expect(screen.getByText("The assistant is currently unavailable")).toBeVisible();
	expect(screen.getByText("You can keep writing and exporting.")).toBeVisible();
	expect(screen.queryByText("Start plan")).not.toBeInTheDocument();
	expect(screen.queryByText("Review controls")).toBeNull();
});
