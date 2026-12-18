import { glob, readFile } from "node:fs/promises";
import { expect, it } from "vite-plus/test";
import { formatter } from "@lingui/format-po";
import * as ts from "typescript/unstable/ast";
import { closeParser, parseSource } from "../design-tokens/scan.mjs";

async function catalog(locale: "ar-SA" | "en-US", app: "web" | "mobile" = "web") {
	return formatter().parse(await readFile(new URL(`../../apps/${app}/locales/${locale}.po`, import.meta.url), "utf8"), {
		locale,
		sourceLocale: "en-US",
		filename: `${locale}.po`,
	});
}

it("keeps the reviewed action labels free of trailing ellipses in the copy deck and both catalogs", async () => {
	const actions = new Set([
		"Ask for something else",
		"Change language to",
		"Change the follow-up",
		"Change theme to",
		"Close application",
		"Close",
		"Connect another",
		"Copy for a job",
		"Delete entry",
		"Delete forever",
		"Delete now",
		"Delete",
		"Edit details",
		"Edit interview",
		"Edit this interview",
		"Edit",
		"Export to CSV",
		"Go to",
		"Icon",
		"Import from CSV",
		"Link to application",
		"Move to",
		"Move {title} to",
		"Move {title}",
		"Rename",
		"Schedule an interview",
		"Search for",
		"Search or jump to",
		"Search or run",
		"Set a follow-up",
		"Share via",
		"Tags",
	]);
	const ellipsis = /(?:\.{3}|…)\s*$/u;
	const isAction = (message: string) => actions.has(message.replace(ellipsis, ""));
	const deck = JSON.parse(
		await readFile(new URL("../../Planning/context/design/copy-deck.json", import.meta.url), "utf8"),
	) as { entries: { key: string; messages: Record<string, string> }[] };
	const problems: string[] = [];
	for (const entry of deck.entries) {
		if (
			isAction(entry.messages["en-US"] ?? "") &&
			Object.values(entry.messages).some((label) => ellipsis.test(label))
		) {
			problems.push(entry.key);
		}
	}
	for (const app of ["web", "mobile"] as const) {
		for (const locale of ["ar-SA", "en-US"] as const) {
			for (const { message = "", translation = "" } of Object.values(await catalog(locale, app))) {
				if (isAction(message) && (ellipsis.test(message) || ellipsis.test(translation)))
					problems.push(`${app}/${locale}: ${message}`);
			}
		}
	}
	expect(problems).toEqual([]);
});

it("extracts and translates toast text and conditional action labels", async () => {
	const catalogs = await Promise.all([catalog("en-US"), catalog("ar-SA")]);
	const problems: string[] = [];
	const root = new URL("../../apps/web/src/", import.meta.url);
	for await (const path of glob("**/*.{ts,tsx}", { cwd: root })) {
		if (/\.(test|spec)\./u.test(path)) continue;
		const text = await readFile(new URL(path, root), "utf8");
		if (!text.includes("toast.add")) continue;
		const source = parseSource(path, text);
		const inspectValue = (value: ts.Node) => {
			if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value))
				problems.push(`${path}: unlocalized toast text ${value.text}`);
			else if (
				ts.isTaggedTemplateExpression(value) &&
				value.tag.getText(source) === "t" &&
				ts.isNoSubstitutionTemplateLiteral(value.template)
			) {
				const text = value.template.text;
				for (const [index, messages] of catalogs.entries()) {
					const message = Object.values(messages).find((entry) => !entry.obsolete && entry.message === text);
					if (!message?.translation?.trim() || (index === 1 && !/\p{Script=Arabic}/u.test(message.translation)))
						problems.push(`${path}: missing ${index === 1 ? "Arabic" : "English"} toast text ${text}`);
				}
			} else if (ts.isConditionalExpression(value)) {
				inspectValue(value.whenTrue);
				inspectValue(value.whenFalse);
			}
		};
		const inspectText = (node: ts.Node) => {
			if (
				ts.isPropertyAssignment(node) &&
				["title", "description", "children", "label"].includes(node.name.getText(source))
			)
				inspectValue(node.initializer);
			node.forEachChild(inspectText);
		};
		const visit = (node: ts.Node) => {
			if (ts.isCallExpression(node) && node.expression.getText(source) === "toast.add")
				for (const argument of node.arguments) inspectText(argument);
			node.forEachChild(visit);
		};
		visit(source);
	}
	closeParser();
	expect(problems).toEqual([]);
});

it("uses English source identities and complete English/Arabic interface catalogs", async () => {
	for (const locale of ["en-US", "ar-SA"] as const) {
		const active = Object.values(await catalog(locale)).filter((message) => !message.obsolete);
		expect(active.filter((message) => !message.translation?.trim()).map((message) => message.message)).toEqual([]);
		expect(active.filter((message) => /\p{Script=Arabic}/u.test(message.message ?? ""))).toEqual([]);
		if (locale === "en-US")
			expect(active.filter((message) => /\p{Script=Arabic}/u.test(message.translation ?? ""))).toEqual([]);
	}
});

it("localizes audited labels while preserving product names and CSV separators", async () => {
	const messages = Object.values(await catalog("ar-SA"));
	for (const source of ["Edited text", "Your answer", "Loading", "Template not found", "Markdown (.md)"])
		expect(messages.find((message) => message.message === source)?.translation, source).toMatch(/\p{Script=Arabic}/u);
	expect(messages.find((message) => message.context?.startsWith("US Letter paper size"))?.translation).toBe(
		"مقاس Letter الأمريكي",
	);
	expect(messages.find((message) => message.message === "Company,Role,Stage,…")?.translation).toBe(
		"الشركة,الوظيفة,المرحلة,…",
	);
	// The retired upstream landing's fixture names (Fieldnote, Figma, WCAG 2.1 AA) left the catalog with it.
	for (const name of ["Claude Desktop"])
		expect(messages.find((message) => message.message === name)?.translation, name).toBe(name);
});
