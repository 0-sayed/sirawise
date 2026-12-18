// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { careerSections } from "./presentation";
import { CareerSectionIndex } from "./section-index";
vi.mock("@reactive-resume/ui/hooks/use-breakpoint", () => ({ useBreakpoint: () => "mobile" }));
const disconnect = vi.fn();
const scrollIntoView = vi.fn();
let tops = [0, 500, 1000, 1500, 2000];
beforeEach(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	tops = [0, 500, 1000, 1500, 2000];
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			disconnect = disconnect;
		},
	);
	vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
		const index = careerSections.findIndex((section) => this.id === `career-heading-${section}`);
		const indexHeight = 48;
		return { top: tops[index] ?? 0, height: indexHeight, left: 0 } as DOMRect;
	});
	HTMLElement.prototype.scrollIntoView = scrollIntoView;
});
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});
function mount() {
	const view = render(
		<I18nProvider i18n={i18n}>
			<main id="main-content">
				<CareerSectionIndex sections={careerSections.map((section, index) => ({ section, total: index + 1 }))} />
				{careerSections.map((section) => (
					<section key={section} id={`career-section-${section}`}>
						<h2 id={`career-heading-${section}`} tabIndex={-1}>
							{section} target
						</h2>
					</section>
				))}
			</main>
		</I18nProvider>,
	);
	Object.defineProperties(screen.getByRole("main"), {
		clientHeight: { value: 500 },
		clientWidth: { value: 480 },
		scrollHeight: { value: 2500 },
	});
	return view;
}
it("provides five ordered anchors with totals and an initial current location", () => {
	mount();
	const links = screen.getAllByRole("link");
	expect(links.map((link) => link.getAttribute("href"))).toEqual(
		careerSections.map((section) => `#career-section-${section}`),
	);
	expect(links[0]?.getAttribute("aria-current")).toBe("location");
	for (const [index, link] of links.entries()) expect(link.textContent).toContain(String(index + 1));
	expect(screen.getAllByRole("heading")).toHaveLength(5);
});
it("focuses the target heading without hiding any other section", () => {
	mount();
	fireEvent.click(screen.getByRole("link", { name: /Education/ }));
	expect(document.activeElement?.id).toBe("career-heading-education");
	expect(screen.getAllByRole("heading")).toHaveLength(5);
});
it("tracks scrolling in the dashboard root and cleans up", async () => {
	const view = mount();
	tops = [-900, -400, 30, 550, 1050];
	fireEvent.scroll(screen.getByRole("main"));
	await waitFor(() =>
		expect(screen.getByRole("link", { name: /Skills/ }).getAttribute("aria-current")).toBe("location"),
	);
	view.unmount();
	expect(disconnect).toHaveBeenCalled();
});
it("keeps a clicked final section active, then visits the short tail in order when scrolling by hand", () => {
	mount();
	const root = screen.getByRole("main");
	const position = (top: number) => {
		root.scrollTop = top;
		tops = [0, 500, 1650, 2050, 2170].map((point) => point - top);
		fireEvent.scroll(root);
	};
	fireEvent.click(screen.getByRole("link", { name: /Languages/ }));
	position(2000);
	expect(screen.getByRole("link", { name: /Languages/ })).toHaveAttribute("aria-current", "location");
	fireEvent.wheel(root, { deltaY: -10 });
	position(1990);
	expect(screen.getByRole("link", { name: /Languages/ })).toHaveAttribute("aria-current", "location");
	position(1800);
	expect(screen.getByRole("link", { name: /Skills/ })).toHaveAttribute("aria-current", "location");
	position(2000);
	expect(screen.getByRole("link", { name: /Certificates/ })).toHaveAttribute("aria-current", "location");
});
it("puts the target heading below the wrapped index and respects reduced motion", () => {
	const media = vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
	mount();
	fireEvent.click(screen.getByRole("link", { name: /Languages/ }));
	expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ behavior: "instant", block: "start" }));
	expect(screen.getByRole("main").style.getPropertyValue("--career-index-offset")).toBe("48px");
	media.mockRestore();
});

it.each([
	[
		"touch",
		(root: HTMLElement) => {
			fireEvent.touchStart(root, { touches: [{ clientX: 15, clientY: 150 }] });
			fireEvent.touchMove(root, { touches: [{ clientX: 15, clientY: 80 }] });
		},
	],
	["keyboard", () => fireEvent.keyDown(screen.getByRole("heading", { name: "languages target" }), { key: "End" })],
	["scrollbar", (root: HTMLElement) => fireEvent.pointerDown(root, { clientX: 485 })],
])("releases the click selection when the user scrolls by %s", (_input, scrollByHand) => {
	mount();
	const root = screen.getByRole("main");
	fireEvent.click(screen.getByRole("link", { name: /Languages/ }));
	scrollByHand(root);
	root.scrollTop = 2000;
	tops = [-2000, -1500, -350, 50, 170];
	fireEvent.scroll(root);
	expect(screen.getByRole("link", { name: /Certificates/ })).toHaveAttribute("aria-current", "location");
});

it("keeps the clicked section selected when swiping the phone index sideways", () => {
	mount();
	const root = screen.getByRole("main");
	const languages = screen.getByRole("link", { name: /Languages/ });
	fireEvent.click(languages);
	fireEvent.touchStart(languages, { touches: [{ clientX: 15, clientY: 150 }] });
	fireEvent.touchMove(languages, { touches: [{ clientX: 95, clientY: 145 }] });
	fireEvent.scroll(root);
	expect(languages).toHaveAttribute("aria-current", "location");
});

it("accounts for the shared toolbar offset when the mobile index is shorter", async () => {
	document.documentElement.style.setProperty("--app-toolbar-height", "64px");
	mount();
	tops = [-900, -400, 64, 550, 1050];
	fireEvent.scroll(screen.getByRole("main"));
	await waitFor(() =>
		expect(screen.getByRole("link", { name: /Skills/ }).getAttribute("aria-current")).toBe("location"),
	);
	document.documentElement.style.removeProperty("--app-toolbar-height");
});
