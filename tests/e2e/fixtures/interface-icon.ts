import { expect, type Locator } from "@playwright/test";

export async function expectInterfaceIcon(container: Locator, name: string) {
	const icon = container.locator(`[data-slot="icon"][data-icon="${name}"]`);
	await expect(icon).toHaveAttribute("aria-hidden", "true");
	const glyph = icon.locator("svg");
	await expect(glyph).toBeVisible();
	await expect(glyph).toHaveAttribute("viewBox", "0 0 24 24");
	expect(await glyph.locator(":scope > *").count()).toBeGreaterThan(0);
	return icon;
}
