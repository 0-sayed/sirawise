// @vitest-environment happy-dom
import type { UiLocale } from "@reactive-resume/utils/locale";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { ClosingCta } from "./cta";
import { LandingHeader } from "./header";
import { Hero } from "./hero";
import { sessionQueryKey } from "@/libs/auth/identity";
import { getUiLocaleMessages } from "@/libs/locale";

const state = vi.hoisted(() => ({ locale: "en-US" as UiLocale }));
vi.mock("@/features/locale/provider", () => ({ useUiLocale: () => ({ locale: state.locale }) }));
vi.mock("@/features/user/dropdown-menu", () => ({ UserDropdownMenu: () => null }));
vi.mock("@/libs/auth/session", () => ({ getSession: () => new Promise(() => {}) }));

async function setup(locale: UiLocale, signedIn = false, resolved = true) {
	state.locale = locale;
	i18n.loadAndActivate(await getUiLocaleMessages(locale));
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	if (resolved)
		queryClient.setQueryData(
			sessionQueryKey,
			signedIn ? { user: { id: "synthetic", name: "Demo", emailVerified: true } } : null,
		);
	const root = createRootRoute({
		component: () => (
			<>
				<header>
					<LandingHeader workspaceOnly />
				</header>
				<Hero />
				<ClosingCta />
			</>
		),
	});
	const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
	await router.load();
	render(
		<QueryClientProvider client={queryClient}>
			<I18nProvider i18n={i18n}>
				<RouterProvider router={router} />
			</I18nProvider>
		</QueryClientProvider>,
	);
	return queryClient;
}

it.each(["ar-SA", "en-US"] as const)("carries each hero choice in %s", async (locale) => {
	const queryClient = await setup(locale);
	const region = screen.getByRole("heading", { level: 1 }).closest("section");
	if (!region) throw new Error("Hero region missing");
	const hero = within(region);
	const [create, improve] =
		locale === "ar-SA"
			? (["أنشئ سيرة ذاتية جديدة", "ارفع السيرة"] as const)
			: (["Create a new CV", "Upload CV"] as const);
	const choices = [
		["create", create],
		["improve", improve],
	] as const;
	for (const [intent, label] of choices) {
		const link = hero.getByRole("link", { name: label });
		const url = new URL(link.getAttribute("href") ?? "", "https://sirawise.test");
		expect(url.pathname).toBe("/cv/start");
		expect(url.searchParams.get("locale")).toBe(locale);
		expect(url.searchParams.get("cvIntent")).toBe(intent);
	}
	await act(() => queryClient.setQueryData(sessionQueryKey, { user: { id: "synthetic", emailVerified: true } }));
	await waitFor(() =>
		expect(hero.getByRole("link", { name: create })).toHaveAttribute("href", expect.stringMatching(/^\/cv\/start/)),
	);
	for (const [intent, label] of choices) {
		const url = new URL(hero.getByRole("link", { name: label }).getAttribute("href") ?? "", "https://sirawise.test");
		expect(url.pathname).toBe("/cv/start");
		expect(url.searchParams.get("cvIntent")).toBe(intent);
		expect(url.searchParams.get("locale")).toBe(locale);
	}
});

it("keeps the closing action hidden until identity resolves, then opens the workspace for an account", async () => {
	const client = await setup("en-US", false, false);
	const closing = screen.getByRole("region", { name: "Ready to put your CV in order?" });
	expect(within(closing).queryByRole("link")).toBeNull();
	await act(() => client.setQueryData(sessionQueryKey, null));
	await waitFor(() =>
		expect(within(closing).getByRole("link", { name: "Start free" })).toHaveAttribute("href", "/cv/start?locale=en-US"),
	);
	await act(() => client.setQueryData(sessionQueryKey, { user: { id: "synthetic", emailVerified: true } }));
	await waitFor(() =>
		expect(within(closing).getByRole("link", { name: "Open my workspace" })).toHaveAttribute(
			"href",
			"/dashboard?locale=en-US",
		),
	);
});
