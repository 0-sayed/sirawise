// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { messages as arabicMessages } from "../../../locales/ar-SA.po";
import { SelectionBar, SelectionBarAction } from "./selection-bar";

afterEach(cleanup);
i18n.loadAndActivate({ locale: "en-US", messages: {} });

it("keeps selected actions outside scrolling containers and keyboard reachable", () => {
	const clear = vi.fn();
	const view = render(
		<I18nProvider i18n={i18n}>
			<SelectionBar label="Selected applications" count={2} onClear={clear}>
				<SelectionBarAction icon="trash" tone="danger">
					Delete
				</SelectionBarAction>
			</SelectionBar>
		</I18nProvider>,
	);
	const bar = screen.getByRole("toolbar", { name: "Selected applications" });
	expect(view.container.contains(bar)).toBe(false);
	expect(bar.className).toContain("fixed");
	expect(bar.firstElementChild).toHaveTextContent("2 selected");
	const button = screen.getByRole("button", { name: "Clear selection" });
	expect(bar.lastElementChild).toBe(button);
	const remove = screen.getByRole("button", { name: "Delete" });
	expect(remove).toHaveClass("text-danger-text");
	expect(remove.querySelector("svg")).not.toBeNull();
	button.focus();
	expect(document.activeElement).toBe(button);
	fireEvent.click(button);
	expect(clear).toHaveBeenCalledOnce();
});

it.each([
	[1, "تم تحديد عنصر واحد"],
	[2, "تم تحديد عنصرين"],
])("announces %i selected items in Arabic", (count, label) => {
	i18n.loadAndActivate({ locale: "ar-SA", messages: arabicMessages });
	try {
		render(
			<I18nProvider i18n={i18n}>
				<SelectionBar label="Selected documents" count={count} onClear={() => {}}>
					<button>Delete</button>
				</SelectionBar>
			</I18nProvider>,
		);
		expect(screen.getByText(label)).toBeInTheDocument();
	} finally {
		i18n.loadAndActivate({ locale: "en-US", messages: {} });
	}
});

it("hides inactive actions from keyboard and screen readers", () => {
	render(
		<I18nProvider i18n={i18n}>
			<SelectionBar label="Selected documents" count={0} onClear={() => {}}>
				<button>Delete</button>
			</SelectionBar>
		</I18nProvider>,
	);
	expect(screen.queryByRole("toolbar")).toBeNull();
	expect(document.querySelector("[inert]")).not.toBeNull();
});
