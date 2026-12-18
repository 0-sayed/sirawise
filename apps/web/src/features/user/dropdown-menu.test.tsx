// @vitest-environment happy-dom

import type { ReactElement, ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cloneElement } from "react";
import { LocaleProvider } from "@/features/locale/provider";

const router = vi.hoisted(() => ({ invalidate: vi.fn(), navigate: vi.fn() }));
const session = vi.hoisted(() => ({ user: { id: "user-1", name: "سارة العتيبي", email: "sara@example.test" } }));
const pending = vi.hoisted(() => ({ value: false }));
const signOut = vi.hoisted(() => vi.fn(async () => ({ error: null })));

vi.mock("@tanstack/react-router", () => ({
	useRouter: () => router,
	useRouteContext: () => ({ session }),
	Link: ({ to, children }: { to: string; children?: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@/libs/auth/client", () => ({
	authClient: { signOut, useSession: () => ({ data: pending.value ? null : session, isPending: pending.value }) },
}));
vi.mock("@/features/theme/provider", () => ({ useTheme: () => ({ theme: "light", setTheme: vi.fn() }) }));
vi.mock("@reactive-resume/ui/components/toast", () => ({ toast: { add: vi.fn(), close: vi.fn() } }));
vi.mock("@reactive-resume/ui/components/dropdown-menu", () => {
	const Passthrough = ({ children }: { children?: ReactNode }) => <>{children}</>;
	return {
		DropdownMenu: Passthrough,
		DropdownMenuContent: ({ children, side, align }: { children?: ReactNode; side: string; align: string }) => (
			<div role="menu" data-side={side} data-align={align}>
				{children}
			</div>
		),
		DropdownMenuGroup: Passthrough,
		DropdownMenuControl: Passthrough,
		DropdownMenuLabel: Passthrough,
		DropdownMenuRadioGroup: Passthrough,
		DropdownMenuRadioItem: Passthrough,
		DropdownMenuSeparator: () => null,
		DropdownMenuSub: Passthrough,
		DropdownMenuSubContent: Passthrough,
		DropdownMenuSubTrigger: Passthrough,
		DropdownMenuTrigger: () => null,
		DropdownMenuItem: ({
			children,
			onClick,
			render: element,
		}: {
			children?: ReactNode;
			onClick?: () => void;
			render?: ReactNode;
		}) =>
			element ? (
				cloneElement(element as ReactElement<{ children: ReactNode }>, { children })
			) : (
				<button type="button" onClick={onClick}>
					{children}
				</button>
			),
	};
});

i18n.loadAndActivate({ locale: "en", messages: {} });

const { StyleLabAccountContext } = await import("@/features/style-lab/header-slot");

const { HeaderAccountMenu, UserDropdownMenu } = await import("./dropdown-menu");

describe("UserDropdownMenu", () => {
	it("keeps the resolved account menu visible while the live auth session initializes", () => {
		pending.value = true;
		try {
			render(
				<I18nProvider i18n={i18n}>
					<QueryClientProvider client={new QueryClient()}>
						<LocaleProvider locale="en-US" session={null}>
							<HeaderAccountMenu />
						</LocaleProvider>
					</QueryClientProvider>
				</I18nProvider>,
			);
			expect(screen.getByRole("button", { name: "Sign out" })).toBeVisible();
			expect(screen.getByRole("menu")).toHaveAttribute("data-side", "bottom");
			expect(screen.getByRole("menu")).toHaveAttribute("data-align", "end");
			expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/dashboard/settings");
			expect(screen.getByText("سارة العتيبي")).toBeVisible();
			expect(screen.getByText("sara@example.test")).toBeVisible();
		} finally {
			pending.value = false;
		}
	});
	it("exposes the Style lab action only when the launcher is enabled", () => {
		const open = vi.fn();
		const { rerender } = render(
			<I18nProvider i18n={i18n}>
				<QueryClientProvider client={new QueryClient()}>
					<LocaleProvider locale="en-US" session={null}>
						<HeaderAccountMenu />
					</LocaleProvider>
				</QueryClientProvider>
			</I18nProvider>,
		);
		expect(screen.queryByText("Style lab")).not.toBeInTheDocument();
		rerender(
			<I18nProvider i18n={i18n}>
				<QueryClientProvider client={new QueryClient()}>
					<LocaleProvider locale="en-US" session={null}>
						<StyleLabAccountContext value={open}>
							<HeaderAccountMenu />
						</StyleLabAccountContext>
					</LocaleProvider>
				</QueryClientProvider>
			</I18nProvider>,
		);
		fireEvent.click(screen.getByText("Style lab"));
		expect(open).toHaveBeenCalledOnce();
	});

	it("keeps the public header account menu unchanged when Style lab is enabled", () => {
		render(
			<I18nProvider i18n={i18n}>
				<QueryClientProvider client={new QueryClient()}>
					<LocaleProvider locale="en-US" session={null}>
						<StyleLabAccountContext value={vi.fn()}>
							<UserDropdownMenu>{() => <button type="button" />}</UserDropdownMenu>
						</StyleLabAccountContext>
					</LocaleProvider>
				</QueryClientProvider>
			</I18nProvider>,
		);
		expect(screen.queryByText("Style lab")).not.toBeInTheDocument();
	});

	it("clears the previous user's cached queries when signing out", async () => {
		const queryClient = new QueryClient();
		queryClient.setQueryData(["resumes"], [{ id: "resume-1" }]);
		for (const key of [
			"reactive-resume:unsaved:cv",
			"letter-sender:letter",
			"career-context:thread",
			"career:offers-pair",
			"new-documents",
			"career-offers:thread",
		])
			localStorage.setItem(key, "personal");
		sessionStorage.setItem("career-debrief-draft:application:round", "personal");
		localStorage.setItem("documents-view", "list");

		render(
			<I18nProvider i18n={i18n}>
				<QueryClientProvider client={queryClient}>
					<LocaleProvider locale="en-US" session={null}>
						<UserDropdownMenu>{() => <button type="button" />}</UserDropdownMenu>
					</LocaleProvider>
				</QueryClientProvider>
			</I18nProvider>,
		);

		expect(screen.getAllByRole("button").map((button) => button.textContent?.trim())).toEqual(["Sign out"]);

		for (const label of ["Settings", "Help", "Review guide"])
			expect(screen.getByRole("link", { name: label })).toBeVisible();

		fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

		await waitFor(() => expect(router.invalidate).toHaveBeenCalled());
		expect(router.navigate).toHaveBeenCalledWith({ to: "/auth/login", search: { locale: "en-US" }, replace: true });
		expect(queryClient.getQueryData(["resumes"])).toBeUndefined();
		expect(queryClient.getQueryData(["auth", "session"])).toBeNull();
		expect(localStorage.getItem("reactive-resume:unsaved:cv")).toBeNull();
		expect(localStorage.getItem("letter-sender:letter")).toBeNull();
		expect(localStorage.getItem("career-context:thread")).toBeNull();
		expect(localStorage.getItem("career:offers-pair")).toBeNull();
		expect(localStorage.getItem("new-documents")).toBeNull();
		expect(localStorage.getItem("career-offers:thread")).toBeNull();
		expect(sessionStorage.getItem("career-debrief-draft:application:round")).toBeNull();
		expect(localStorage.getItem("documents-view")).toBe("list");
	});
});
