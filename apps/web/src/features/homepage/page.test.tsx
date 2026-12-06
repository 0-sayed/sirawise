import { readFile } from "node:fs/promises";
import { expect, it } from "vite-plus/test";
import { landingExample } from "./example";
import { renderPage } from "./prerender";

it.each(["ar-SA", "en-US"] as const)("prerenders the complete landing and both entry paths in %s", async (locale) => {
	const { html, dir, title } = await renderPage("home", locale);
	expect(dir).toBe(locale === "ar-SA" ? "rtl" : "ltr");
	expect(title).toBeTruthy();
	expect(html.match(/<main/g)).toHaveLength(1);
	expect(html.match(/<footer/g)).toHaveLength(1);
	for (const intent of ["create", "improve"])
		expect(html).toMatch(new RegExp(`href="/cv/start\\?[^"]*cvIntent=${intent}`));
	const headings = [
		"landing-title",
		"steps-title",
		"ats-title",
		"review-title",
		"tailor-title",
		"languages-title",
		"pricing-title",
		"trust-title",
		"faq-title",
		"cta-title",
	];
	let previous = html.indexOf("<main");
	for (const heading of headings) {
		const index = html.indexOf(`id="${heading}"`);
		expect(index, heading).toBeGreaterThan(previous);
		previous = index;
	}
	expect(html.indexOf('data-slot="cv-entry-actions"')).toBeLessThan(html.indexOf('id="pricing"'));

	const sample = landingExample[locale === "ar-SA" ? "ar" : "en"];
	expect(html).toContain(sample.name);
	expect(html).toContain(`lang="${sample.lang}" dir="${sample.dir}"`);
	expect(html).toContain('data-example-language="ar"');
	expect(html).toContain('data-live-cv="true" data-step="5"');
	expect(html).not.toMatch(/landing-reveal-armed|data-revealed/);
	expect(html).not.toMatch(/\bSAR\b|Moyasar|ميسر|ATS score|pass rate|href="[^"]*(?:checkout|subscribe)/i);
	const footer = html.slice(html.indexOf("<footer"));
	for (const href of [
		`/?locale=${locale}#how-it-works`,
		`/?locale=${locale}#pricing`,
		`/?locale=${locale}#faq`,
		`/help?locale=${locale}`,
		`/privacy-and-terms?locale=${locale}&amp;tab=privacy`,
		`/privacy-and-terms?locale=${locale}&amp;tab=terms`,
	])
		expect(footer).toContain(`href="${href}"`);
	expect(footer.match(/aria-pressed="true"/g)).toHaveLength(1);
});

it("includes the original English copy, the FAQ and the unavailable paid plan in the HTML response", async () => {
	const { html } = await renderPage("home", "en-US");
	for (const copy of [
		"Import your PDF, approve every suggestion",
		"Import your PDF or write it yourself.",
		"A CV screening systems can read",
		"Evidence found",
		"Senior Accountant",
		"HR Specialist",
		"Sales Supervisor",
		"Yes, from a readable PDF or Word (.docx) file. You review the imported facts before you save them.",
		"Word downloads are not available.",
		"Coming soon",
		"Price and details will be announced.",
	])
		expect(html).toContain(copy);
	expect(html.match(/data-slot="accordion-item"/g)).toHaveLength(8);
	const closing = html.slice(html.indexOf('aria-labelledby="cta-title"'), html.indexOf("</main>"));
	expect(closing.match(/<a /g)).toHaveLength(1);
	expect(closing).toContain('href="/cv/start?locale=en-US"');
});

it.each(["legal-privacy", "legal-terms", "help"] as const)("prerenders the content panel for %s", async (page) => {
	for (const locale of ["ar-SA", "en-US"] as const) {
		const { html } = await renderPage(page, locale);
		expect(html).toContain('aria-labelledby="public-page-title"');
		expect(html).toContain('id="main-content"');
		expect(html).toContain('href="/auth/login');
		expect(html).toContain('href="/cv/start');
		expect(html).toContain(page === "help" ? 'id="help-faq"' : 'id="legal-approval"');
	}
});

it.each(["home", "legal-privacy", "legal-terms"] as const)(
	"shows no visible upstream credit on %s, while the repository keeps the MIT license",
	async (page) => {
		for (const locale of ["ar-SA", "en-US"] as const) {
			const { html } = await renderPage(page, locale);
			expect(html).not.toContain("data-upstream-credit");
			expect(html).not.toContain("Amruth Pillai");
			expect(html).toContain("© ");
		}
		// Owner decision 2026-11-15: the footer credit is gone; the MIT notice stays with the source.
		const license = await readFile(new URL("../../../../../LICENSE", import.meta.url), "utf8");
		expect(license).toMatch(/^MIT License/);
	},
);
