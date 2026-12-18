import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { ErrorScreen } from "./error-screen";

describe("boot error recovery", () => {
	it("offers a Documents link and can retry before the router mounts", () => {
		i18n.activate("en-US");
		const reset = vi.fn();
		render(
			<I18nProvider i18n={i18n}>
				<ErrorScreen boot reset={reset} />
			</I18nProvider>,
		);
		expect(screen.getByRole("link", { name: "Back to my documents" })).toHaveAttribute("href", "/dashboard");
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(reset).toHaveBeenCalledOnce();
	});
});
