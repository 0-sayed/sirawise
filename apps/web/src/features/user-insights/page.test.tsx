import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useUserInsightsAccess } from "./access";
import { UsersPage } from "./page";

const { access, read } = vi.hoisted(() => ({ access: vi.fn(), read: vi.fn() }));
vi.mock("@/libs/orpc/client", () => ({
	orpc: {
		userInsights: {
			access: { queryOptions: () => ({ queryKey: ["access"], queryFn: access }) },
			read: { queryOptions: () => ({ queryKey: ["read"], queryFn: read }) },
		},
	},
}));
vi.mock("@/features/locale/provider", () => ({ useUiLocale: () => ({ locale: "en-US" }) }));

afterEach(() => {
	cleanup();
	vi.resetAllMocks();
});

function show(children = <UsersPage />) {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	return render(
		<I18nProvider i18n={i18n}>
			<QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
		</I18nProvider>,
	);
}

it("distinguishes pending, retryable error and empty results", async () => {
	read.mockReturnValueOnce(new Promise(() => {}));
	const rendered = show();
	expect(screen.getByRole("heading", { name: "Users" })).toBeVisible();
	expect(screen.queryByText("No users yet")).toBeNull();
	rendered.unmount();
	read.mockRejectedValueOnce(new Error("unavailable")).mockResolvedValueOnce({ tiles: { total: 0 } });
	show();
	expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load user insights");
	fireEvent.click(screen.getByRole("button", { name: "Try again" }));
	expect(await screen.findByText("No users yet")).toBeVisible();
});

it.each([false, true])("exposes navigation only for an explicit verified admin flag of %s", async (allowed) => {
	access.mockResolvedValue(allowed);
	function Navigation() {
		const visible = useUserInsightsAccess();
		return visible ? <a href="/dashboard/users">Users</a> : null;
	}
	show(<Navigation />);
	expect(screen.queryByRole("link")).toBeNull();
	await vi.waitFor(() => expect(access).toHaveBeenCalledOnce());
	if (allowed) expect(await screen.findByRole("link", { name: "Users" })).toBeVisible();
	else expect(screen.queryByRole("link")).toBeNull();
});

it.each(["mixed", "unknown", "many"])("shows the correct country and sign-up totals for %s data", async (mode) => {
	read.mockResolvedValue({
		tiles: {
			total: mode === "unknown" ? 1 : mode === "many" ? 12 : 2,
			new7: 1,
			new30: mode === "unknown" ? 1 : 2,
			previous7: 0,
			previous30: 0,
			active7: 1,
			active30: 1,
		},
		attention: { unconfirmed: mode === "unknown" ? 0 : 1, inactive: 0 },
		confirmed: 1,
		returned: 0,
		product: {
			madeCv: 0,
			main: 0,
			main30: 0,
			copies: 0,
			copies30: 0,
			letters: 0,
			letters30: 0,
			applications: 0,
			applications30: 0,
			arabicCv: 0,
			englishCv: 0,
			aiCompleted: 0,
			aiFailed: 0,
			aiRejected: 0,
			aiUsers: 0,
		},
		countries:
			mode === "unknown"
				? [{ code: null, count: 1 }]
				: mode === "many"
					? [
							{ code: null, count: 1 },
							...["QA", "AE", "US", "DE", "EG", "GB", "FR", "IT", "IN", "SA", "BH"].map((code) => ({ code, count: 1 })),
						]
					: [
							{ code: "BH", count: 1 },
							{ code: null, count: 1 },
						],
		weeks: [{ date: "2026-12-14", count: 1 }],
		methods: { google: 1, credential: 1 },
		languages: { arabic: 1, english: mode === "unknown" ? 0 : 1, unknown: mode === "many" ? 10 : 0 },
		devices: { computer: 1, phone: 0, tablet: 0, unknown: mode === "unknown" ? 0 : mode === "many" ? 11 : 1 },
	});
	show();
	const table = await screen.findByRole("table", { name: "Users by country" });
	expect(table.querySelector("tbody tr:last-child")).toHaveTextContent("Unknown");
	expect(screen.queryByRole("heading", { name: "Email confirmation" })).toBeNull();
	const total = mode === "unknown" ? 1 : mode === "many" ? 12 : 2;
	const rows = Array.from(table.querySelectorAll<HTMLTableRowElement>("tbody tr"));
	expect(rows.reduce((sum, row) => sum + Number(row.cells[1]?.textContent), 0)).toBe(total);
	const share = mode === "many" ? "8.3%" : mode === "mixed" ? "50%" : "100%";
	expect(Array.from(rows.at(-1)?.cells ?? [], (cell) => cell.textContent)).toEqual(["Unknown", "1", share]);
	if (mode !== "unknown")
		expect(Array.from(screen.getByText("Bahrain").closest("tr")?.cells ?? [], (cell) => cell.textContent)).toEqual([
			"Bahrain",
			"1",
			share,
		]);
	expect(screen.getByText("Signed up").parentElement).toHaveTextContent(total + " · 100%");
	expect(screen.getByText("Confirmed email").parentElement).toHaveTextContent("1 · " + share);
	expect(screen.getByText("Have a CV").parentElement).toHaveTextContent("0 · 0%");
	if (mode === "unknown") {
		expect(screen.queryByRole("img")).toBeNull();
		expect(table.querySelectorAll<HTMLTableRowElement>("tbody tr")).toHaveLength(1);
		return;
	}
	const marker = screen.getByRole("img", { name: /Bahrain.*1/ });
	fireEvent.mouseEnter(marker);
	expect(screen.getByRole("status")).toHaveTextContent("Bahrain");
	fireEvent.mouseLeave(marker);
	fireEvent.focus(marker);
	expect(screen.getByRole("status")).toHaveTextContent("Bahrain");
	expect(screen.getByText("New in the last 7 days")).toBeVisible();
	expect(screen.getByText("Have a CV")).toBeVisible();
	if (mode === "many") expect(screen.getByText("All unconfirmed emails")).toBeVisible();
	if (mode === "mixed") expect(screen.queryByText("All unconfirmed emails")).toBeNull();
	expect(screen.getByText(/this week so far/)).toBeVisible();
	expect(screen.queryByText("Inactive for 30 days or more")).toBeNull();
	expect(
		screen.getByRole("heading", { name: "Needs attention" }).compareDocumentPosition(table) &
			Node.DOCUMENT_POSITION_FOLLOWING,
	).toBeTruthy();
});
