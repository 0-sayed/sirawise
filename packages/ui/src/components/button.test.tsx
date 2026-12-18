import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { Button, buttonVariants } from "./button";

describe("Button", () => {
	it.each(["quiet", "ghost"] as const)("keeps %s actions borderless until interaction", (variant) => {
		expect(buttonVariants({ variant }).split(" ")).not.toContain("border-line-2");
		expect(buttonVariants({ variant }).split(" ")).toContain("border-transparent");
	});

	it("keeps secondary actions neutral", () => {
		expect(buttonVariants({ variant: "secondary" }).split(" ")).toEqual(
			expect.arrayContaining(["border-line-2", "bg-surface", "text-ink"]),
		);
	});

	it("keeps the neutral presentation available with a subtle boundary", () => {
		expect(buttonVariants({ variant: "secondary", boundary: "subtle" }).split(" ")).toEqual(
			expect.arrayContaining(["border-line", "bg-surface", "text-ink"]),
		);
	});

	it("keeps the soft danger background before confirmation", () => {
		const classes = buttonVariants({ variant: "danger-soft" }).split(" ");
		expect(classes).toEqual(expect.arrayContaining(["bg-danger-soft", "text-danger-text"]));
		expect(classes).not.toContain("bg-danger");
	});

	it("uses the subtle border and selection tint for an emphasized secondary action", () => {
		expect(buttonVariants({ variant: "secondary-accent" }).split(" ")).toEqual(
			expect.arrayContaining(["border-line-1", "bg-accent-soft", "text-accent-text", "hover:bg-secondary-hover"]),
		);
	});

	it("shows a spinner, sets aria-busy and ignores clicks while loading", async () => {
		const onClick = vi.fn();
		render(
			<Button loading onClick={onClick}>
				Preparing…
			</Button>,
		);
		const button = screen.getByRole("button", { name: "Preparing…" });
		expect(button).toHaveAttribute("aria-busy", "true");
		expect(button.querySelector('[data-slot="spinner"]')).toHaveAttribute("aria-hidden", "true");
		await userEvent.click(button);
		expect(onClick).not.toHaveBeenCalled();
	});
});

it("keeps calendar chips keyboard operable and blocks busy activation", async () => {
	const user = userEvent.setup();
	const action = vi.fn();
	const { rerender } = render(
		<Button size="calendar-chip" onClick={action}>
			Interview
		</Button>,
	);
	await user.tab();
	expect(screen.getByRole("button")).toHaveFocus();
	await user.keyboard("{Enter}");
	expect(action).toHaveBeenCalledTimes(1);
	rerender(
		<Button size="calendar-chip" loading onClick={action}>
			Interview
		</Button>,
	);
	await user.click(screen.getByRole("button"));
	expect(action).toHaveBeenCalledTimes(1);
	expect(screen.getByRole("button")).toHaveAttribute("data-size", "calendar-chip");
});
