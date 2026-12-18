import { render, screen } from "@testing-library/react";
import { expect, it } from "vite-plus/test";
import { ActionGroup } from "./action-group";
import { Button } from "./button";

it("keeps paired actions in shared equal tracks", () => {
	render(
		<ActionGroup responsive="equal">
			<Button>Resend link</Button>
			<Button variant="ghost">Back to sign in</Button>
		</ActionGroup>,
	);
	const primary = screen.getByRole("button", { name: "Resend link" });
	const secondary = screen.getByRole("button", { name: "Back to sign in" });
	expect(primary.parentElement).toBe(secondary.parentElement);
	expect(primary.parentElement).toHaveClass("equal-action-group");
});
