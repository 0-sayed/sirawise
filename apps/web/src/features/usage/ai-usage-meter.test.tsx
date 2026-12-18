import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { AiUsageMeter } from "./ai-usage-meter";

vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: undefined, isError: false }) }));
vi.mock("@/libs/orpc/client", () => ({ orpc: { ai: { usage: { get: { queryOptions: () => ({}) } } } } }));

it("uses an announced skeleton while the allowance is unknown and shows zero when available", async () => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	const { rerender } = render(
		<I18nProvider i18n={i18n}>
			<AiUsageMeter />
		</I18nProvider>,
	);
	const status = await screen.findByText("Loading", { selector: '[role="status"]' });
	expect(status).toHaveClass("sr-only");
	expect(status.closest('[aria-busy="true"]')).toBeInTheDocument();

	rerender(
		<I18nProvider i18n={i18n}>
			<AiUsageMeter remaining={0} />
		</I18nProvider>,
	);
	expect(await screen.findByText("Remaining assistant operations: 0")).toBeInTheDocument();
});
