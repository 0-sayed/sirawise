import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { buildDocx } from "@reactive-resume/docx";
import { getResumeSectionTitle } from "@reactive-resume/pdf/section-title";
import { compareWordParagraphs, compareWordPdfText } from "./docx-compare";
import { wordFixtures } from "./fixtures/docx";
import { verifiedPoppler } from "./toolchain";

const execute = promisify(execFile);
const limits = { timeout: 30_000, maxBuffer: 8 * 1024 * 1024 };
const office = process.env.DOCX_OFFICE_QUALIFICATION === "1";

type PandocNode = { t: string; c?: unknown };

function isPandocNode(value: unknown): value is PandocNode {
	return typeof value === "object" && value !== null && "t" in value && typeof value.t === "string";
}

function pandocText(value: unknown): string {
	if (Array.isArray(value)) return value.map(pandocText).join("");
	if (!isPandocNode(value)) return "";
	if (value.t === "Str") return typeof value.c === "string" ? value.c : "";
	if (["Space", "SoftBreak", "LineBreak"].includes(value.t)) return " ";
	if ((value.t === "Link" || value.t === "Span") && Array.isArray(value.c)) return pandocText(value.c[1]);
	if (value.t === "Code" && Array.isArray(value.c) && typeof value.c[1] === "string") return value.c[1];
	return pandocText(value.c);
}

function pandocContent(blocks: PandocNode[]) {
	const paragraphs: string[] = [];
	const headings: string[] = [];
	const lists: (string | number | null)[][] = [];
	const links: string[] = [];
	const visit = (value: unknown): void => {
		if (Array.isArray(value)) {
			for (const item of value) visit(item);
		} else if (isPandocNode(value)) {
			if (["Para", "Plain", "Header"].includes(value.t)) paragraphs.push(pandocText(value.c));
			if (value.t === "Header" && Array.isArray(value.c) && value.c[0] === 2) headings.push(pandocText(value.c));
			if (value.t === "BulletList" && Array.isArray(value.c)) lists.push([value.t, null, value.c.length]);
			if (value.t === "OrderedList" && Array.isArray(value.c)) {
				const [attributes, items] = value.c;
				assert(Array.isArray(attributes) && Array.isArray(items));
				lists.push([value.t, attributes[0], items.length]);
			}
			if (value.t === "Link" && Array.isArray(value.c)) {
				const target = value.c[2]?.[0];
				assert(typeof target === "string");
				links.push(target);
			}
			visit(value.c);
		}
	};
	visit(blocks);
	return { paragraphs, headings, lists, links };
}

describe("DOCX A05 local qualification", () => {
	let evidence: string;
	const pathFor = (id: string) => join(evidence, id + ".docx");
	beforeAll(async () => {
		const output = process.env.DOCX_SAMPLE_DIRECTORY;
		evidence = output ? resolve(output) : await mkdtemp(join(tmpdir(), "sirawise-docx-"));
		await mkdir(evidence, { recursive: true });
		for (const { data, id } of wordFixtures) {
			const blob = await buildDocx(data, (key) => getResumeSectionTitle(data, key), { profile: "a05" });
			await writeFile(pathFor(id), new Uint8Array(await blob.arrayBuffer()));
		}
	});

	it.each(wordFixtures)("preserves ZIP facts, headings and links for $id", async (fixture) => {
		const xml = async (part: string) => {
			const { stdout } = await execute("unzip", ["-p", pathFor(fixture.id), part], limits);
			return new DOMParser().parseFromString(stdout, "application/xml");
		};
		const [doc, relations] = await Promise.all([xml("word/document.xml"), xml("word/_rels/document.xml.rels")]);
		const text = (node: Element) => [...node.getElementsByTagName("w:t")].map((run) => run.textContent).join("");
		const paragraphs = [...doc.getElementsByTagName("w:p")].filter((node) => text(node).trim());
		expect(compareWordParagraphs(paragraphs.map(text), fixture.paragraphs)).toBe(true);
		expect(
			paragraphs.filter((p) => p.getElementsByTagName("w:pStyle")[0]?.getAttribute("w:val") === "Heading2").map(text),
		).toEqual(fixture.headings);
		expect(paragraphs.filter((p) => p.getElementsByTagName("w:numPr").length).map(text)).toEqual(
			fixture.listParagraphs,
		);
		expect(
			[...relations.getElementsByTagName("Relationship")]
				.filter((link) => link.getAttribute("TargetMode") === "External")
				.map((link) => link.getAttribute("Target")),
		).toEqual(fixture.links);
	});

	it.runIf(office).each(wordFixtures)(
		"reads $id with Pandoc",
		async (fixture) => {
			const [read, version] = await Promise.all([
				execute("pandoc", ["--from=docx", "--to=json", pathFor(fixture.id)], limits),
				execute("pandoc", ["--version"], limits),
			]);
			await writeFile(join(evidence, fixture.id + ".pandoc.json"), read.stdout);
			await writeFile(join(evidence, "pandoc-version.txt"), version.stdout);
			const json = JSON.parse(read.stdout) as { blocks: PandocNode[]; meta: { title?: PandocNode } };
			const actual = pandocContent(json.blocks);
			expect(
				compareWordParagraphs([pandocText(json.meta.title), ...actual.paragraphs], fixture.paragraphs),
				fixture.id + " paragraph order",
			).toBe(true);
			expect(actual.headings).toEqual(fixture.headings);
			expect(actual.lists).toEqual(fixture.lists);
			expect(actual.links).toEqual(fixture.links);
		},
		45_000,
	);

	it.runIf(office).each(wordFixtures)(
		"reads the LibreOffice PDF for $id with pinned Poppler",
		async (fixture) => {
			const pdf = join(evidence, fixture.id + ".pdf");
			const poppler = await verifiedPoppler();
			const toolCache = resolve(dirname(poppler.binaryPath), "../..");
			const soffice =
				["usr/bin/soffice", "bin/soffice", "soffice"]
					.map((file) => join(toolCache, file))
					.find((file) => existsSync(file)) ?? "soffice";
			const version = await execute(soffice, ["--version"], limits);
			const profile = await mkdtemp(join(tmpdir(), "sirawise-office-"));
			try {
				await execute(
					soffice,
					[
						"-env:UserInstallation=" + pathToFileURL(profile).href,
						"--headless",
						"--convert-to",
						"pdf",
						"--outdir",
						evidence,
						pathFor(fixture.id),
					],
					limits,
				);
			} finally {
				await rm(profile, { recursive: true, force: true });
			}
			const options = { ...limits, env: poppler.env };
			const [read, fonts, info, popplerVersion] = await Promise.all([
				execute(poppler.binaryPath, ["-enc", "UTF-8", pdf, "-"], options),
				execute(join(dirname(poppler.binaryPath), "pdffonts"), [pdf], options),
				execute(join(dirname(poppler.binaryPath), "pdfinfo"), [pdf], options),
				execute(poppler.binaryPath, ["-v"], options),
			]);
			await writeFile(join(evidence, fixture.id + ".poppler.txt"), read.stdout);
			await writeFile(join(evidence, fixture.id + ".fonts.txt"), fonts.stdout);
			await writeFile(join(evidence, "libreoffice-poppler-versions.txt"), version.stdout + popplerVersion.stderr);
			expect(Number(info.stdout.match(/^Pages:\s+(\d+)/m)?.[1])).toBeGreaterThanOrEqual(fixture.minimumPages);
			expect(compareWordPdfText(read.stdout, fixture.pdfText), fixture.id + " PDF text, facts and reading order").toBe(
				true,
			);
		},
		45_000,
	);
});
