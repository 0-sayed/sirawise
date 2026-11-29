import { openPdfReview } from "../fixtures/import-review";
import { expect, test } from "../fixtures/test";

test("Import Review removes tashkeel and keeps tatweel and whole words in the Arabic Summary", async ({
	authPage: page,
}) => {
	await openPdfReview(page, "en-US", "ar-SA", "tooling/document-qualification/native/arabic-summary-marks.pdf");
	await page
		.getByRole("navigation", { name: "Review sections" })
		.getByRole("button", { name: "Summary", exact: true })
		.click();

	const editor = page.getByRole("textbox", { name: "Summary", exact: true });
	await expect(editor).toHaveAttribute("contenteditable", "true");
	await expect(editor.locator("p").first()).toHaveText("أكتب أيضا قصصا قصيرة.", { useInnerText: true });
	await expect(editor.locator("li")).toHaveText(["أقول شكرا للفـريق.", "أحب القراءة جدا كل يوم."], {
		useInnerText: true,
	});
});
