import { expect, it } from "vite-plus/test";
import { extractGlyphClusters, glyphBaselineDirection } from "./glyph-clusters";
import { PDF_OPS } from "./pdf-ops";

function walk(ops: readonly (readonly [keyof typeof PDF_OPS, unknown[]])[], limits = {}) {
	return extractGlyphClusters(
		{ fnArray: ops.map(([op]) => PDF_OPS[op]), argsArray: ops.map(([, args]) => args) },
		new Map(),
		2,
		limits,
	);
}

const glyph = (unicode: string) => ({ unicode, width: 500 });

it("projects advance bounds through text, graphics, Form and group matrices", () => {
	const result = walk([
		["save", []],
		["transform", [2, 0, 0, 2, 20, 30]],
		["paintFormXObjectBegin", [[1, 0, 0, 1, 5, 6]]],
		["beginGroup", [{ matrix: [1, 0, 0, 1, 1, 2] }]],
		["beginText", []],
		["setFont", ["f", 10]],
		["setTextMatrix", [1, 0, 0, 1, 8, 9]],
		["setHScale", [50]],
		["setTextRise", [2]],
		["showText", [[glyph("لا"), -200, glyph("لم")]]],
		["endGroup", []],
		["paintFormXObjectEnd", []],
		["restore", []],
	]);
	expect(result.clusters.map(({ text, baseline, source }) => ({ text, baseline, page: source.page }))).toEqual([
		{
			text: "لا",
			baseline: [
				[48, 68],
				[53, 68],
			],
			page: 2,
		},
		{
			text: "لم",
			baseline: [
				[55, 68],
				[60, 68],
			],
			page: 2,
		},
	]);
});

it("uses the line matrix for lowered quote operators, with leading and character spacing", () => {
	const { clusters } = walk([
		["beginText", []],
		["setFont", ["f", 10]],
		["moveText", [8, 20]],
		["setLeading", [9]],
		["showText", [[glyph("A")]]],
		["nextLine", []],
		["setCharSpacing", [1]],
		["showText", [[glyph("B"), glyph("C")]]],
	]);
	expect(clusters.map((cluster) => cluster.baseline[0])).toEqual([
		[8, 20],
		[8, 11],
		[14, 11],
	]);
});

it("discards incomplete walks when an operation, cluster or nesting cap is exceeded", () => {
	expect(
		walk(
			[
				["save", []],
				["save", []],
			],
			{ maxNesting: 1 },
		),
	).toEqual({ clusters: [], incomplete: true });
	expect(walk([["save", []]], { maxOperations: 0 })).toEqual({ clusters: [], incomplete: true });
	expect(walk([["showText", [[glyph("A"), glyph("B")]]]], { maxClusters: 1 })).toEqual({
		clusters: [],
		incomplete: true,
	});
});

it("marks a bad Unicode mapping without treating an image operation as text", () => {
	const result = walk([
		["paintImageXObject", ["image", 100, 100]],
		["showText", [[glyph("\uFFFD")]]],
	]);
	expect(result.clusters).toHaveLength(1);
	expect(result.clusters[0]?.uncertain).toBe(true);
});

it("detects a visual replacement across a zero-width glyph with overlapping bounds", () => {
	const { clusters } = walk([
		["setFont", ["f", 10]],
		["beginMarkedContentProps", ["Span", null, "ميلعتلا"]],
		[
			"showText",
			[[glyph("م"), { unicode: "\u200B", width: 0 }, 20, glyph("ي"), glyph("ل"), glyph("ع"), glyph("ت"), glyph("لا")]],
		],
		["endMarkedContent", []],
	]);
	expect(clusters).toMatchObject([{ text: "ميلعتلا", visualReplacement: true }]);
});

it("uses the letter baseline for ActualText with positioned Arabic marks", () => {
	const { clusters } = walk([
		["setFont", ["f", 10]],
		["beginMarkedContentProps", ["Span", null, "لَأْ"]],
		["setTextMatrix", [1, 0, 0, 1, 12, 38]],
		["showText", [[{ unicode: "َ", width: 0 }]]],
		["setTextMatrix", [1, 0, 0, 1, 10, 30]],
		["showText", [[glyph("ل"), glyph("أ")]]],
		["setTextMatrix", [1, 0, 0, 1, 18, 37]],
		["showText", [[{ unicode: "ْ", width: 0 }]]],
		["endMarkedContent", []],
	]);

	expect(clusters).toMatchObject([
		{
			text: "لَأْ",
			baseline: [
				[10, 30],
				[20, 30],
			],
			uncertain: false,
		},
	]);
});

it("uses only the quarter-turn letter baseline when ActualText covers an advancing mark", () => {
	const { clusters } = walk([
		["setFont", ["f", 10]],
		["beginMarkedContentProps", ["Span", null, "بِأ"]],
		["setTextMatrix", [0, -1, 1, 0, 18, 29]],
		["showText", [[glyph("ِ")]]],
		["setTextMatrix", [0, -1, 1, 0, 10, 30]],
		["showText", [[glyph("ب"), glyph("أ")]]],
		["endMarkedContent", []],
	]);
	expect(clusters).toMatchObject([
		{
			text: "بِأ",
			baseline: [
				[10, 30],
				[10, 20],
			],
			uncertain: false,
		},
	]);
});

it("retains the text axis of a zero-advance rotated vowel", () => {
	const { clusters } = walk([
		["setFont", ["f", 10]],
		["setTextMatrix", [0, 1, -1, 0, 10, 30]],
		["showText", [[{ unicode: "ِ", width: 0 }]]],
	]);
	expect(clusters.map(glyphBaselineDirection)).toEqual(["up"]);
});

it("uses the base glyph position when all ActualText glyphs have zero advance", () => {
	const { clusters } = walk([
		["setFont", ["f", 10]],
		["beginMarkedContentProps", ["Span", null, "إِ"]],
		["setTextMatrix", [1, 0, 0, 1, 12, 26]],
		["showText", [[{ unicode: "ِ", width: 0 }]]],
		["setTextMatrix", [1, 0, 0, 1, 10, 30]],
		["showText", [[{ unicode: "إ", width: 0 }]]],
		["endMarkedContent", []],
	]);

	expect(clusters).toMatchObject([
		{
			text: "إِ",
			baseline: [
				[10, 30],
				[10, 30],
			],
			uncertain: false,
		},
	]);
});

it("records the painted bracket when ActualText contains the logical bracket", () => {
	const { clusters } = walk([
		["setFont", ["f", 10]],
		["beginMarkedContentProps", ["Span", null, ")"]],
		["showText", [[glyph("(")]]],
		["endMarkedContent", []],
	]);

	expect(clusters).toMatchObject([{ text: ")", mirroredText: "(" }]);
});
