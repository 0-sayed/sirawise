import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { Icon } from "./icon";

describe("Icon", () => {
	it("renders a decorative 24-unit glyph at the default wrapper size", () => {
		const { container } = render(<Icon name="download" />);
		const icon = container.firstElementChild;
		expect(icon).toHaveAttribute("data-slot", "icon");
		expect(icon).toHaveAttribute("aria-hidden", "true");
		expect(icon).toHaveAttribute("style", "font-size: 20px;");
		const svg = icon?.querySelector("svg");
		expect(svg).toHaveAttribute("viewBox", "0 0 24 24");
		expect(svg).toHaveStyle({ width: "100%", height: "100%" });
		expect(svg?.childElementCount).toBeGreaterThan(0);
	});

	it("honors size and style overrides", () => {
		const { container, rerender } = render(<Icon name="download" size={24} className="text-current" />);
		expect(container.firstElementChild).toHaveAttribute("style", "font-size: 24px;");
		expect(container.firstElementChild).toHaveClass("text-current");
		rerender(<Icon name="download" size={24} style={{ fontSize: "inherit" }} />);
		expect(container.firstElementChild).toHaveAttribute("style", "font-size: inherit;");
	});

	it("mirrors navigation arrows and leaves external link arrows fixed", () => {
		const { getByTestId } = render(
			<div dir="rtl">
				<Icon name="arrow-left" data-testid="back" />
				<Icon name="arrow-right" data-testid="forward" />
				<Icon name="arrow-square-out" data-testid="external" />
			</div>,
		);
		expect(getByTestId("back")).toHaveClass("rtl:-scale-x-100");
		expect(getByTestId("forward")).toHaveClass("rtl:-scale-x-100");
		expect(getByTestId("external")).not.toHaveClass("rtl:-scale-x-100");
	});

	it("keeps selected editor icons distinct and the stop icon solid", () => {
		const { getByTestId } = render(
			<>
				<Icon name="pencil-simple" data-testid="regular" />
				<Icon name="pencil-simple" filled data-testid="selected" />
				<Icon name="file-text" filled data-testid="page" />
				<Icon name="palette" filled data-testid="design" />
				<Icon name="list-checks" filled data-testid="check" />
				<Icon name="stop" filled data-testid="stop" />
			</>,
		);
		expect(getByTestId("regular").querySelector("svg")).not.toHaveAttribute("stroke-width", "2.5");
		for (const tab of ["selected", "page", "design", "check"]) {
			expect(getByTestId(tab).querySelector("svg")).toHaveAttribute("stroke-width", "2.5");
		}
		for (const tab of ["selected", "page", "design"]) {
			expect(getByTestId(tab).querySelector('svg > [fill="currentColor"]')).toBeInTheDocument();
		}
		expect(getByTestId("stop").querySelector("svg")).toHaveAttribute("fill", "currentColor");
	});
});
