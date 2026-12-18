// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vite-plus/test";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./collapsible";

afterEach(cleanup);

it("uses the motion-aware clipping style and retains the trigger's expanded state", async () => {
	render(
		<Collapsible>
			<CollapsibleTrigger>Options</CollapsibleTrigger>
			<CollapsibleContent data-testid="panel">
				<input aria-label="File name" />
			</CollapsibleContent>
		</Collapsible>,
	);
	const trigger = screen.getByRole("button", { name: "Options" });
	expect(trigger.getAttribute("aria-expanded")).toBe("false");
	fireEvent.click(trigger);
	expect(trigger.getAttribute("aria-expanded")).toBe("true");
	expect(screen.getByTestId("panel").classList.contains("collapsible-panel")).toBe(true);
	expect(screen.getByRole("textbox", { name: "File name" }).closest("[hidden]")).toBeNull();
	fireEvent.click(trigger);
	await waitFor(() => expect(trigger.getAttribute("aria-expanded")).toBe("false"));
});
