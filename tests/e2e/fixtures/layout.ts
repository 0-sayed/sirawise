import type { Locator, Page } from "@playwright/test";
import { settleScreen } from "./screen";
import { expect } from "./test";

export async function expectNoLayoutShift(page: Page, action: () => Promise<void>) {
	await settleScreen(page);
	const observer = await page.evaluateHandle(() => {
		if (!PerformanceObserver.supportedEntryTypes.includes("layout-shift")) throw new Error("Layout Shift API missing");
		type Shift = PerformanceEntry & { value: number; hadRecentInput: boolean };
		const shifts: Array<{ value: number; hadRecentInput: boolean }> = [];
		const record = (entries: PerformanceEntry[]) => {
			for (const { value, hadRecentInput } of entries as Shift[]) shifts.push({ value, hadRecentInput });
		};
		const observer = new PerformanceObserver((list) => record(list.getEntries()));
		observer.observe({ type: "layout-shift" });
		return {
			finish: () => {
				record(observer.takeRecords());
				observer.disconnect();
				return shifts;
			},
		};
	});

	try {
		await action();
		await settleScreen(page);
		const shifts = await observer.evaluate((recording) => recording.finish());
		expect(
			shifts.reduce((sum, shift) => sum + shift.value, 0),
			JSON.stringify(shifts),
		).toBe(0);
	} finally {
		await observer.evaluate((recording) => recording.finish());
		await observer.dispose();
	}
}

export async function expectNoHorizontalOverflow(page: Page) {
	expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(
		0,
	);
}

export async function expectLabelsFit(controls: Locator) {
	await expect(controls.first()).toBeVisible();
	const clipped = await controls.evaluateAll((elements) =>
		elements
			.filter((element) => element.clientWidth > 0)
			.flatMap((element) => {
				const bounds = element.getBoundingClientRect();
				let verticalBounds = bounds;
				for (let container: Element | null = element; container; container = container.parentElement) {
					if (getComputedStyle(container).overflowY === "visible") continue;
					verticalBounds = container.getBoundingClientRect();
					break;
				}
				const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
				const rects: DOMRect[] = [];
				for (let node = walker.nextNode(); node; node = walker.nextNode()) {
					if (!node.textContent?.trim() || node.parentElement?.closest(".sr-only")) continue;
					const text = document.createRange();
					text.selectNodeContents(node);
					rects.push(...text.getClientRects());
				}
				return rects.some(
					(rect) =>
						rect.left < bounds.left - 1 ||
						rect.right > bounds.right + 1 ||
						rect.top < verticalBounds.top - 1 ||
						rect.bottom > verticalBounds.bottom + 1,
				)
					? [element.textContent?.trim()]
					: [];
			}),
	);
	expect(clipped).toEqual([]);
}
