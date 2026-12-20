// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { AppShell } from "./app-shell";
import { getUiLocaleMessages } from "@/libs/locale";

const state = vi.hoisted(() => ({
	breakpoint: "desktop",
	collapsed: false,
	path: "/dashboard",
	view: undefined as string | undefined,
	renderedPath: null as string | null,
	trash: 0,
	count: 1,
	applicationsEnabled: true,
	admin: false,
	query: vi.fn(),
	open: vi.fn(),
	toggle: vi.fn(),
	locale: vi.fn(),
	theme: vi.fn(),
}));
const user = {
	id: "synthetic",
	name: "Sidebar Owner",
	email: "sidebar@example.test",
	username: "sidebar",
	image: null,
};
vi.mock("@tanstack/react-hotkeys", () => ({ useHotkey: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({
	useQuery: (options: { kind: string; enabled?: boolean }) => {
		state.query(options);
		const { kind } = options;
		if (kind === "users") return { data: options.enabled !== false && state.admin };
		return {
			data:
				kind === "master"
					? { profileRevision: 0, sections: [], facts: [], links: [] }
					: kind === "counts"
						? { resume: state.count, letter: 0, trash: state.trash }
						: Array.from({ length: state.count }, () => ({ status: "active" })),
		};
	},
	useQueryClient: () => ({ clear: vi.fn() }),
}));
vi.mock("@tanstack/react-router", () => ({
	Link: ({
		to,
		children,
		viewTransition: _transition,
		...props
	}: {
		to: string;
		children?: ReactNode;
		viewTransition?: boolean;
	}) => (
		<a href={to} {...props}>
			{children}
		</a>
	),
	useMatchRoute:
		() =>
		({ to, fuzzy }: { to: string; fuzzy?: boolean }) =>
			fuzzy ? state.path.startsWith(to) : state.path === to,
	useRouteContext: ({ from }: { from: string }) => {
		if (state.path === "/help" && from !== "__root__") throw new Error("Help has no dashboard route context");
		return {
			session: { user },
			flags: { personalToolsAvailability: { coverLetters: true, applications: state.applicationsEnabled } },
		};
	},
	useRouterState: ({ select }: { select: (value: unknown) => unknown }) =>
		select({
			location: { pathname: state.path },
			matches: [{ pathname: state.renderedPath ?? state.path, search: { view: state.view } }],
		}),
	useRouter: () => ({ invalidate: vi.fn() }),
}));
vi.mock("@reactive-resume/ui/hooks/use-breakpoint", () => ({ useBreakpoint: () => state.breakpoint }));
vi.mock("@/hooks/use-sidebar-preference", () => ({
	useSidebarPreference: () => ({ collapsed: state.collapsed, toggle: state.toggle }),
}));
vi.mock("@/hooks/use-current-session", () => ({ useCurrentSession: () => ({ user }) }));
vi.mock("@/dialogs/store", () => ({
	useDialogStore: (select: (value: unknown) => unknown) => select({ openDialog: state.open }),
}));
vi.mock("@/libs/orpc/client", () => ({
	orpc: {
		career: { master: { read: { queryOptions: () => ({ kind: "master" }) } } },
		documents: { counts: { queryOptions: () => ({ kind: "counts" }) } },
		userInsights: { access: { queryOptions: () => ({ kind: "users" }) } },
	},
}));
vi.mock("@/features/applications/queries", () => ({ applicationsListQueryOptions: () => ({ kind: "applications" }) }));
vi.mock("@/features/career/copy.generated", () => ({ useCareerCopy: () => () => "Career" }));
vi.mock("@/features/auth/components/guest-banner", () => ({ GuestBanner: () => null }));
vi.mock("@/features/command-palette/trigger", () => ({
	CommandPaletteTrigger: () => <button type="button">Search</button>,
}));
vi.mock("@/features/locale/switch", () => ({ LocaleSwitch: () => null }));
vi.mock("@/features/theme/toggle-button", () => ({ ThemeToggleButton: () => null }));
vi.mock("@/features/locale/provider", () => ({
	useUiLocale: () => ({ locale: "en-US", pending: false, changeLocale: state.locale }),
}));
vi.mock("@/features/theme/provider", () => ({ useTheme: () => ({ theme: "light", setTheme: state.theme }) }));
vi.mock("@/libs/auth/client", () => ({ authClient: { signOut: vi.fn() } }));
vi.mock("@/libs/browser-storage", () => ({ clearPersonalStorage: vi.fn() }));
vi.mock("@/features/resume/builder/draft", () => ({ isEditableElementFocused: () => false }));
vi.mock("@/components/query-skeleton", () => ({ QuerySkeleton: () => null }));
vi.mock("@/components/layout/mobile-tab-indicator", () => ({ MobileTabIndicator: () => null }));

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
	state.collapsed = false;
	state.breakpoint = "desktop";
	state.path = "/dashboard";
	state.view = undefined;
	state.renderedPath = null;
	state.trash = 0;
	state.count = 1;
	state.applicationsEnabled = true;
	state.admin = false;
});
function show() {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	render(
		<I18nProvider i18n={i18n}>
			<AppShell contentLabel="Workspace content">
				<h1>Workspace</h1>
			</AppShell>
		</I18nProvider>,
	);
}
it("links to the CV start screen and groups Trash with the main destinations", () => {
	show();
	const sidebar = screen.getByRole("complementary");
	expect(within(sidebar).getByRole("link", { name: "New CV" })).toHaveAttribute("href", "/cv/start");
	const nav = within(sidebar).getByRole("navigation");
	expect(
		within(nav)
			.getAllByRole("link")
			.map((link) => link.getAttribute("href")),
	).toEqual(["/dashboard/career/information", "/dashboard", "/dashboard/applications", "/dashboard/trash"]);
	expect(within(nav).getByRole("link", { name: "Trash" }).getAttribute("href")).toBe("/dashboard/trash");
	expect(within(nav).queryByRole("link", { name: "Settings" })).toBeNull();
	expect(within(nav).queryByRole("link", { name: "Review guide" })).toBeNull();
	expect(within(nav).getByRole("link", { name: "Trash" }).textContent).toBe("Trash");
});
it("marks Users as current for admins", () => {
	state.admin = true;
	state.path = "/dashboard/users";
	show();
	const sidebar = screen.getByRole("complementary");
	expect(within(sidebar).getByRole("link", { name: "Users" })).toHaveAttribute("aria-current", "page");
	expect(within(sidebar).getByRole("link", { name: /^My documents/u })).not.toHaveAttribute("aria-current");
});
it("keeps the account active on the Help deep link outside dashboard routing", () => {
	state.path = "/help";
	show();
	expect(screen.getByRole("button", { name: "Account" })).toHaveAttribute("aria-current", "page");
	expect(screen.getByRole("complementary")).toBeDefined();
});

it("keeps the account active for nested settings and exposes account actions and inline theme choices", async () => {
	state.path = "/dashboard/settings/privacy";
	show();
	const trigger = screen.getByRole("button", { name: "Account" });
	expect(trigger.getAttribute("aria-current")).toBe("page");
	expect(within(screen.getByRole("banner")).getByRole("button", { name: "Account" })).toBe(trigger);
	expect(within(screen.getByRole("complementary")).queryByRole("button", { name: "Account" })).toBeNull();
	fireEvent.click(trigger);
	const menu = await screen.findByRole("menu");
	expect(within(menu).getByText(user.email)).toBeVisible();
	expect(
		within(menu)
			.getAllByRole("menuitem")
			.map((item) => item.textContent),
	).toEqual(["Settings", "Help", "Review guide", "Language", "Sign out"]);
	const themes = within(menu).getByRole("radiogroup", { name: "Theme" });
	expect(
		within(themes)
			.getAllByRole("radio")
			.map((choice) => choice.getAttribute("aria-label")),
	).toEqual(["Light", "Dark", "System"]);
});
it("retains creation and account access in the rail, with an accessible Trash total", () => {
	state.collapsed = true;
	state.trash = 2;
	show();
	expect(screen.getByRole("link", { name: "New CV" })).toBeDefined();
	expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeDefined();
	const trash = screen.getByRole("link", { name: "Trash, 2 items" });
	expect(trash.textContent).toBe("");
	expect(trash.querySelector('[data-slot="sidebar-count-badge"]')).toHaveAttribute("data-variant", "neutral");
	expect(screen.getByRole("button", { name: /Account/ })).toBeDefined();
});
it("keeps Trash in the bottom navigation and Account in the phone header", async () => {
	state.breakpoint = "mobile";
	show();
	expect(screen.queryByRole("complementary")).toBeNull();
	const brand = within(screen.getByRole("banner")).getByRole("link");
	expect(brand).toHaveAttribute("href", "/");
	expect(within(brand).getByText("Sirawise")).toBeInTheDocument();
	const nav = screen.getByRole("navigation");
	expect(within(nav).getByRole("link", { name: "Trash" })).toBeDefined();
	expect(within(nav).queryByRole("button", { name: "Account" })).toBeNull();
	fireEvent.click(within(screen.getByRole("banner")).getByRole("button", { name: "Account" }));
	expect(await screen.findByRole("menuitem", { name: "Settings" })).toBeDefined();
});

it("applies an inline account theme choice through the shared provider", async () => {
	show();
	fireEvent.click(screen.getByRole("button", { name: "Account" }));
	const menu = await screen.findByRole("menu");
	fireEvent.click(within(menu).getByRole("radio", { name: "Dark" }));
	expect(state.theme).toHaveBeenCalledExactlyOnceWith("dark");
});
it("switches only the interface locale through the account submenu", async () => {
	state.locale.mockResolvedValue(undefined);
	show();
	fireEvent.click(screen.getByRole("button", { name: "Account" }));
	fireEvent.click(await screen.findByRole("menuitem", { name: "Language" }));
	fireEvent.click(await screen.findByRole("menuitemradio", { name: "Arabic" }));
	expect(state.locale).toHaveBeenCalledExactlyOnceWith("ar-SA");
});

it("updates mounted sidebar labels after switching from Arabic to English", async () => {
	i18n.loadAndActivate(await getUiLocaleMessages("ar-SA"));
	render(
		<I18nProvider i18n={i18n}>
			<AppShell>
				<h1>Workspace</h1>
			</AppShell>
		</I18nProvider>,
	);
	expect(screen.getByRole("link", { name: "سلة المهملات" })).toBeDefined();
	fireEvent.click(screen.getByRole("button", { name: "الحساب" }));
	expect(await screen.findByRole("menuitem", { name: "الإعدادات" })).toBeDefined();
	const english = await getUiLocaleMessages("en-US");
	await act(() => i18n.loadAndActivate(english));
	expect(screen.getByRole("link", { name: "Trash" })).toBeDefined();
	expect(screen.queryByRole("link", { name: "سلة المهملات" })).toBeNull();
	expect(await screen.findByRole("menuitem", { name: "Settings" })).toBeDefined();
});

for (const collapsed of [false, true]) {
	it.each([1, 12, 120])(
		"exposes full totals and " + (collapsed ? "uses dots" : "caps visible badges") + " at %i in navigation",
		(count) => {
			state.collapsed = collapsed;
			state.count = count;
			state.trash = count;
			show();
			for (const label of ["My documents", "Applications", "Trash"]) {
				const link = screen.getByRole("link", { name: `${label}, ${count} ${count === 1 ? "item" : "items"}` });
				const badge = link.querySelector('[data-slot="sidebar-count-badge"]');
				expect(badge?.textContent).toBe(collapsed ? "" : count > 99 ? "99+" : String(count));
				expect(badge?.getAttribute("aria-hidden")).toBe("true");
				expect(badge?.getAttribute("dir")).toBeNull();
				expect(badge?.querySelector("bdi")?.getAttribute("dir")).toBe(collapsed ? undefined : "ltr");
			}
		},
	);
}

it("omits zero totals and uses the shared labelled panel toggle", () => {
	state.count = 0;
	show();
	expect(document.querySelector('[data-slot="sidebar-count-badge"]')).toBeNull();
	const toggle = screen.getByRole("button", { name: "Collapse sidebar" });
	expect(toggle.getAttribute("aria-expanded")).toBe("true");
	expect(toggle.getAttribute("data-variant")).toBe("quiet");
	fireEvent.click(toggle);
	expect(state.toggle).toHaveBeenCalledTimes(1);
});

it.each([1, 12, 120])("keeps Arabic accessible counts in Latin digits at %i", async (count) => {
	state.collapsed = true;
	state.trash = count;
	i18n.loadAndActivate(await getUiLocaleMessages("ar-SA"));
	render(
		<I18nProvider i18n={i18n}>
			<AppShell>
				<h1>Workspace</h1>
			</AppShell>
		</I18nProvider>,
	);
	const link = screen.getByRole("link", { name: new RegExp(`سلة المهملات، ${count} `) });
	expect(link.textContent).toBe("");
	expect(link).toHaveAttribute("aria-label", expect.stringContaining(String(count)));
});

it("hides unavailable applications and disables their query", () => {
	state.applicationsEnabled = false;
	state.query.mockClear();
	try {
		show();
		expect(screen.queryAllByRole("link", { name: /Applications/ })).toHaveLength(0);
		expect(state.query).toHaveBeenCalledWith({ kind: "applications", enabled: false });
	} finally {
		state.applicationsEnabled = true;
	}
});

it.each([true, false])("matches mobile columns to available destinations (%s)", (enabled) => {
	state.breakpoint = "mobile";
	state.applicationsEnabled = enabled;
	show();
	expect(screen.getByRole("navigation").closest("[style]")?.getAttribute("style")).toContain(
		`--app-mobile-nav-columns: ${enabled ? 4 : 3}`,
	);
	expect(screen.queryByRole("link", { name: "Applications" }) !== null).toBe(enabled);
});

it("uses the product order in mobile navigation", () => {
	state.breakpoint = "mobile";
	show();
	const nav = document.querySelector('[data-slot="app-bottom-nav"]');
	if (!nav) throw new Error("Missing mobile navigation");
	expect(Array.from(nav.querySelectorAll("a"), (link) => link.getAttribute("href"))).toEqual([
		"/dashboard/career/information",
		"/dashboard",
		"/dashboard/applications",
		"/dashboard/trash",
	]);
});
it("retains the header on the application detail page", () => {
	state.path = "/dashboard/applications/application-id";
	show();
	expect(screen.getByRole("complementary")).toBeDefined();
	expect(screen.getByRole("link", { name: "New CV" })).toBeDefined();
});

it("keeps the rendered documents canvas while the editor destination is pending", () => {
	state.path = "/builder/cv";
	state.renderedPath = "/dashboard";
	show();
	expect(document.querySelector('[data-slot="dashboard-page"]')).toHaveAttribute("data-width", "wide");
	expect(document.querySelector("header[data-width]")).toHaveAttribute("data-width", "wide");
});

it("puts the only account trigger in the Welcome header", () => {
	state.path = "/dashboard/welcome";
	show();
	const account = within(screen.getByRole("banner")).getByRole("button", { name: "Account" });
	expect(screen.getAllByRole("button", { name: "Account" })).toEqual([account]);
});

it.each([
	"/dashboard",
	"/dashboard/applications",
	"/dashboard/career/information",
	"/dashboard/settings/account",
	"/dashboard/users",
])("keeps navigation and header outside the named scroll panel on %s", (path) => {
	state.path = path;
	show();
	const panel = screen.getByRole("main", { name: "Workspace content" });
	expect(panel).toHaveAttribute("data-slot", "dashboard-scroll-panel");
	expect(panel).toHaveAttribute("tabindex", "-1");
	expect(within(panel).getByRole("heading", { name: "Workspace" })).toBeVisible();
	expect(panel).not.toContainElement(screen.getByRole("banner"));
	expect(panel).not.toContainElement(screen.getByRole("complementary"));
	expect(screen.getByRole("complementary")).toHaveAttribute("data-slot", "app-sidebar");
});

it.each([
	["/dashboard", undefined, "reading"],
	["/dashboard/trash", undefined, "reading"],
	["/dashboard/users", undefined, "reading"],
	["/dashboard/settings/preferences", undefined, "reading"],
	["/dashboard/applications", "list", "reading"],
	["/dashboard/applications", "insights", "reading"],
	["/dashboard/applications", "board", "workspace"],
	["/dashboard/applications", "calendar", "reading"],
	["/dashboard/applications/example", undefined, "reading"],
	["/dashboard/career/today", undefined, "reading"],
	["/dashboard/career/knowledge/facts", undefined, "reading"],
	["/dashboard/career/offers", undefined, "reading"],
	["/dashboard/career/information", undefined, "reading"],
	["/dashboard/career/coach/example", undefined, "workspace"],
])("uses the shared scroll mode for %s (%s)", (path, view, mode) => {
	state.path = path;
	state.view = view;
	show();
	expect(screen.getByRole("main")).toHaveAttribute("data-scroll-mode", mode);
});
