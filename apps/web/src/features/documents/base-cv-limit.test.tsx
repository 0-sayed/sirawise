import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { BaseCvLimitNotice } from "./base-cv-limit";

const api = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/libs/orpc/client", () => ({ client: { resume: { list: api.list } } }));
beforeEach(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	api.list.mockReset().mockResolvedValue([
		{ id: "base-1", name: "My existing CV", variantKind: "base" },
		{ id: "language-1", name: "My translation", variantKind: "language" },
	]);
});
afterEach(cleanup);

it("uses the shared allowance recovery while retaining real open and replace targets", async () => {
	const opened = vi.fn();
	const replaced = vi.fn();
	render(
		<I18nProvider i18n={i18n}>
			<BaseCvLimitNotice onOpen={opened} onReplace={replaced} />
		</I18nProvider>,
	);
	expect(screen.getByText("Your main CV allowance is full.")).toBeDefined();
	const open = await screen.findByRole("button", { name: "Open existing CV" });
	await vi.waitFor(() => expect(open.hasAttribute("disabled")).toBe(false));
	fireEvent.click(open);
	fireEvent.click(screen.getByRole("button", { name: "Replace existing main CV" }));
	expect(opened).toHaveBeenCalledWith("base-1");
	expect(replaced).toHaveBeenCalledWith("base-1");
	expect(screen.getByRole("link", { name: "Help and contact" }).getAttribute("href")).toBe("/help");
});

it("recovers a failed CV lookup through the existing retry action", async () => {
	api.list.mockRejectedValueOnce(new Error("UNAVAILABLE"));
	render(
		<I18nProvider i18n={i18n}>
			<BaseCvLimitNotice onOpen={() => {}} fallbackToDocuments />
		</I18nProvider>,
	);
	await screen.findByText("Could not load your existing CV. Try again.");
	expect(screen.getByRole("link", { name: "My documents" }).getAttribute("href")).toBe("/dashboard");
	expect(screen.getByRole("button", { name: "Open existing CV" }).hasAttribute("disabled")).toBe(true);
	fireEvent.click(screen.getByRole("button", { name: "Try again" }));
	await vi.waitFor(() =>
		expect(screen.getByRole("button", { name: "Open existing CV" }).hasAttribute("disabled")).toBe(false),
	);
	expect(screen.queryByRole("link", { name: "My documents" })).toBeNull();
	expect(screen.queryByText("Could not load your existing CV. Try again.")).toBeNull();
});

it("shows proactive usage and lets the user reopen their current main CV", async () => {
	const onOpen = vi.fn();
	render(
		<I18nProvider i18n={i18n}>
			<BaseCvLimitNotice
				usage={{
					plan: "start",
					baseCvs: { limit: 1, used: 105 },
					operations: { limit: 5, used: 5, reserved: 0, remaining: 0 },
				}}
				onOpen={onOpen}
			/>
		</I18nProvider>,
	);
	expect(screen.queryByText("105 of 1 main CVs used.")).toBeNull();
	expect(screen.getByText(/includes one main CV/)).toBeDefined();
	const open = screen.getByRole("button", { name: "Open existing CV" });
	await vi.waitFor(() => expect(open.hasAttribute("disabled")).toBe(false));
	fireEvent.click(open);
	expect(onOpen).toHaveBeenCalledWith("base-1");
});

it("offers a job copy for the selected main CV in guided recovery", async () => {
	const tailor = vi.fn();
	render(
		<I18nProvider i18n={i18n}>
			<BaseCvLimitNotice onOpen={vi.fn()} onJobCopy={tailor} />
		</I18nProvider>,
	);
	const action = await screen.findByRole("button", { name: "Make a copy for a job" });
	await vi.waitFor(() => expect(action.hasAttribute("disabled")).toBe(false));
	fireEvent.click(action);
	expect(tailor).toHaveBeenCalledWith("base-1");
});
