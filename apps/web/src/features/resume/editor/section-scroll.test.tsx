// @vitest-environment happy-dom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { scrollEditorSection, useEditorSectionScroll } from "./section-scroll";

function Sections() {
	const { active, contentRef, scrollRef, setActive } = useEditorSectionScroll("first");
	return (
		<div ref={scrollRef} data-testid="scroller">
			<div ref={contentRef}>
				<div id="first" data-editor-section data-testid="first" />
				<div id="second" data-editor-section data-testid="second" />
			</div>
			<button onClick={() => setActive("first")}>First tab</button>
			<button onClick={() => setActive("second")}>Second tab</button>
			<output>{active}</output>
		</div>
	);
}

it("centers a focused control with space on both sides of a fractional scroll position", () => {
	render(
		<div data-editor-section-scroll data-testid="form-scroll">
			<button>Focused field</button>
		</div>,
	);
	const scroller = screen.getByTestId("form-scroll");
	const field = screen.getByRole("button", { name: "Focused field" });
	Object.defineProperty(scroller, "clientHeight", { value: 300 });
	scroller.scrollTop = 50;
	vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 100, 100, 300));
	vi.spyOn(field, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 449.5, 100, 100));
	const scrollTo = vi.spyOn(scroller, "scrollTo");
	scrollEditorSection(field, "instant", "center");
	expect(scrollTo).toHaveBeenCalledWith({ top: 299.5, behavior: "instant" });
});

it("follows the visible section when a scroll position rounds to a whole pixel", () => {
	render(<Sections />);
	const scroller = screen.getByTestId("scroller");
	Object.defineProperty(scroller, "clientHeight", { value: 300 });
	Object.defineProperty(scroller, "scrollHeight", { value: 900 });
	scroller.scrollTop = 300;
	vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 108));
	vi.spyOn(screen.getByTestId("first"), "getBoundingClientRect").mockReturnValue(new DOMRect(0, -192));
	const secondBounds = vi.spyOn(screen.getByTestId("second"), "getBoundingClientRect");
	secondBounds.mockReturnValue(new DOMRect(0, 110));
	fireEvent.scroll(scroller);
	expect(screen.getByRole("status")).toHaveTextContent("first");

	secondBounds.mockReturnValue(new DOMRect(0, 108.015625));
	fireEvent.scroll(scroller);
	expect(screen.getByRole("status")).toHaveTextContent("second");
});

it("preserves a selected visible tab at the clamped end position", () => {
	render(<Sections />);
	const scroller = screen.getByTestId("scroller");
	Object.defineProperty(scroller, "clientHeight", { value: 300 });
	Object.defineProperty(scroller, "scrollHeight", { value: 600 });
	scroller.scrollTop = 300;
	vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 100, 100, 300));
	vi.spyOn(screen.getByTestId("first"), "getBoundingClientRect").mockReturnValue(new DOMRect(0, 50, 100, 150));
	vi.spyOn(screen.getByTestId("second"), "getBoundingClientRect").mockReturnValue(new DOMRect(0, 200, 100, 200));
	fireEvent.scroll(scroller);
	expect(screen.getByRole("status")).toHaveTextContent("second");
	fireEvent.click(screen.getByRole("button", { name: "First tab" }));
	fireEvent.scroll(scroller);
	expect(screen.getByRole("status")).toHaveTextContent("first");
});

it("holds the clicked section through intermediate scroll events and releases it on manual scrolling", () => {
	render(<Sections />);
	const scroller = screen.getByTestId("scroller");
	Object.defineProperties(scroller, { clientHeight: { value: 300 }, scrollHeight: { value: 700 } });
	vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 100, 100, 300));
	vi.spyOn(screen.getByTestId("first"), "getBoundingClientRect").mockReturnValue(new DOMRect(0, 40, 100, 300));
	vi.spyOn(screen.getByTestId("second"), "getBoundingClientRect").mockReturnValue(new DOMRect(0, 340, 100, 300));
	fireEvent.click(screen.getByRole("button", { name: "Second tab" }));
	fireEvent.scroll(scroller);
	expect(screen.getByRole("status")).toHaveTextContent("second");
	fireEvent.wheel(scroller, { deltaY: -30 });
	fireEvent.scroll(scroller);
	expect(screen.getByRole("status")).toHaveTextContent("first");
});
