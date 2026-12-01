import { DocxImportError } from "./docx-zip";
import { normalizeImportedText } from "./normalize";
import { knownHeading } from "./plain-text";

const contentNamespace = "http://schemas.openxmlformats.org/package/2006/content-types";
const packageRelationships = "http://schemas.openxmlformats.org/package/2006/relationships";
const officeRelationships = [
	"http://schemas.openxmlformats.org/officeDocument/2006/relationships",
	"http://purl.oclc.org/ooxml/officeDocument/relationships",
];
const wordNamespaces = [
	"http://schemas.openxmlformats.org/wordprocessingml/2006/main",
	"http://purl.oclc.org/ooxml/wordprocessingml/main",
];
const mainContentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml";
const active = /(?:macroenabled|vbaproject|vbadata|oleobject|activex|\/package$|\/control$)/iu;
const incomplete = new Set([
	"altChunk",
	"subDoc",
	"drawing",
	"pict",
	"txbxContent",
	"footnoteReference",
	"endnoteReference",
	"sym",
	"ruby",
]);
const suppressed = new Set(["del", "moveFrom", "instrText", "delText"]);
const relationshipKinds = new Set(["officeDocument", "header", "footer", "styles", "numbering"]);
const maxText = 128_000;

export type DocxLine = {
	text: string;
	headingLevel?: number;
	headerField?: "name" | "headline";
	entryStart?: "standard" | "custom";
	listLevel?: number;
	cells?: string[];
	tableHeader?: boolean;
	tableStart?: boolean;
};
type Line = DocxLine;
type Relationship = { type: string; path: string };

function requireDocument(condition: unknown): asserts condition {
	if (!condition) throw new DocxImportError("invalid");
}

function resolvePart(target: string, source = ""): string {
	const path = target.startsWith("/") ? target.slice(1) : source.slice(0, source.lastIndexOf("/") + 1) + target;
	requireDocument(
		!/[\\:%?#\p{Cc}]/u.test(path) && path.split("/").every((name) => name && name !== "." && name !== ".."),
	);
	return path;
}

function isWord(element: Element, name: string): boolean {
	return wordNamespaces.includes(element.namespaceURI ?? "") && element.localName === name;
}

function wordChildren(element: Element | undefined, name: string): Element[] {
	return element ? Array.from(element.children).filter((child) => isWord(child, name)) : [];
}

function wordChild(element: Element | undefined, name: string): Element | undefined {
	return wordChildren(element, name)[0];
}

function wordAttribute(element: Element | undefined, name = "val"): string | undefined {
	return element?.getAttributeNS(element.namespaceURI, name) ?? undefined;
}

function decodeXml(bytes: Uint8Array): string {
	try {
		const utf16le = bytes[0] === 0xff && bytes[1] === 0xfe;
		const utf16be = bytes[0] === 0xfe && bytes[1] === 0xff;
		return new TextDecoder(utf16le ? "utf-16le" : utf16be ? "utf-16be" : "utf-8", { fatal: true }).decode(bytes);
	} catch {
		throw new DocxImportError("invalid");
	}
}

class WordPackage {
	private elements = 0;
	private readonly parsed = new Map<string, Element>();

	constructor(private readonly parts: ReadonlyMap<string, Uint8Array>) {}

	xml(path: string): Element {
		const cached = this.parsed.get(path);
		if (cached) return cached;
		const bytes = this.parts.get(path);
		requireDocument(bytes);
		const xml = decodeXml(bytes);
		requireDocument(!/<!\s*(?:DOCTYPE|ENTITY)\b/iu.test(xml));
		const document = new DOMParser().parseFromString(xml, "application/xml");
		const root = document.documentElement;
		requireDocument(root && !document.getElementsByTagNameNS("*", "parsererror").length);
		this.validateElements(root, 1);
		this.parsed.set(path, root);
		return root;
	}

	private validateElements(node: Element, depth: number) {
		if (++this.elements > 50_000 || depth > 64) throw new DocxImportError("limits");
		if (isWord(node, "object") || isWord(node, "control")) throw new DocxImportError("active-content");
		for (const child of node.children) this.validateElements(child, depth + 1);
	}

	contentTypes(): Map<string, string> {
		const root = this.xml("[Content_Types].xml");
		requireDocument(root.namespaceURI === contentNamespace && root.localName === "Types");
		const types = new Map<string, string>();
		for (const node of root.children) {
			if (node.namespaceURI !== contentNamespace) continue;
			const type = node.getAttribute("ContentType");
			requireDocument(type);
			if (active.test(type)) throw new DocxImportError("active-content");
			if (node.localName !== "Override") continue;
			const target = node.getAttribute("PartName");
			requireDocument(target && target.startsWith("/"));
			const path = resolvePart(target);
			requireDocument(!types.has(path));
			types.set(path, type);
		}
		return types;
	}

	relationships(source = ""): Map<string, Relationship> {
		const slash = source.lastIndexOf("/") + 1;
		const path = source ? source.slice(0, slash) + "_rels/" + source.slice(slash) + ".rels" : "_rels/.rels";
		const result = new Map<string, Relationship>();
		if (source && !this.parts.has(path)) return result;
		const root = this.xml(path);
		requireDocument(root.localName === "Relationships" && root.namespaceURI === packageRelationships);
		const ids = new Set<string>();
		for (const node of root.children) {
			if (node.namespaceURI !== packageRelationships || node.localName !== "Relationship") continue;
			const id = node.getAttribute("Id");
			const target = node.getAttribute("Target");
			const uri = node.getAttribute("Type");
			const mode = node.getAttribute("TargetMode");
			requireDocument(id && !ids.has(id) && target && uri && (!mode || mode === "External" || mode === "Internal"));
			ids.add(id);
			if (active.test(uri)) throw new DocxImportError("active-content");
			if (mode === "External") continue;
			const prefix = officeRelationships.find((namespace) => uri.startsWith(namespace + "/"));
			const type = prefix && uri.slice(prefix.length + 1);
			if (!type || !relationshipKinds.has(type)) continue;
			const part = resolvePart(target, source);
			requireDocument(/^word\/.+\.xml$/u.test(part));
			result.set(id, { type, path: part });
		}
		return result;
	}
}

class WordText {
	partial = false;
	images = false;
	private length = 0;
	// One entry per complex field. True means its stored result is visible.
	private readonly fields: boolean[] = [];
	private readonly styles = new Map<string, Element>();
	private readonly numbering = new Set<string>();

	constructor(styles: Element | undefined, numbering: Element | undefined) {
		for (const style of wordChildren(styles, "style")) {
			const id = wordAttribute(style, "styleId");
			if (id) this.styles.set(id, style);
		}
		for (const num of wordChildren(numbering, "num")) {
			const id = wordAttribute(num, "numId");
			if (id) this.numbering.add(id);
		}
	}

	part(root: Element): Line[] {
		this.fields.length = 0;
		const lines = this.blocks(root);
		if (this.fields.length) this.partial = true;
		return lines;
	}

	private unsupported(node: Element): boolean {
		if (
			!(wordNamespaces.includes(node.namespaceURI ?? "") && incomplete.has(node.localName)) &&
			!(
				node.namespaceURI === "http://schemas.openxmlformats.org/markup-compatibility/2006" &&
				node.localName === "AlternateContent"
			)
		)
			return false;
		this.partial = true;
		if (["drawing", "pict", "txbxContent"].includes(node.localName)) this.images = true;
		return true;
	}

	private inline(node: Element): string {
		const word = wordNamespaces.includes(node.namespaceURI ?? "");
		if (this.unsupported(node) || (word && suppressed.has(node.localName))) return "";
		if (isWord(node, "fldChar")) {
			const type = wordAttribute(node, "fldCharType");
			if (type === "begin") this.fields.push(false);
			if (type === "separate" && this.fields.length) {
				this.fields[this.fields.length - 1] = this.fields.at(-2) ?? true;
			}
			if (type === "end") this.fields.pop();
			return "";
		}
		const visible = this.fields.at(-1) ?? true;
		if (visible && isWord(node, "t") && node.parentElement && isWord(node.parentElement, "r")) {
			return (node.textContent ?? "").replace(/[\u2066-\u2069]/gu, "");
		}
		if (visible && word) {
			if (node.localName === "tab" || node.localName === "ptab") return "\t";
			if (node.localName === "br" || node.localName === "cr") return "\n";
			if (node.localName === "noBreakHyphen") return "\u2011";
		}
		if (!word || ["pPr", "rPr", "t"].includes(node.localName)) return "";
		return Array.from(node.children, (child) => this.inline(child)).join("");
	}

	private paragraphStructure(properties: Element | undefined): Omit<Line, "text"> {
		const styles = [properties];
		let style = wordAttribute(wordChild(properties, "pStyle"));
		const styleId = style;
		const checked = new Set<string>();
		while (style) {
			if (checked.size >= 64 || checked.has(style)) {
				this.partial = true;
				break;
			}
			checked.add(style);
			const entry = this.styles.get(style);
			styles.push(wordChild(entry, "pPr"));
			style = wordAttribute(wordChild(entry, "basedOn"));
		}
		const property = (name: string) =>
			styles.map((entry) => wordAttribute(wordChild(entry, name))).find((value) => value !== undefined);
		const outline = property("outlineLvl");
		const heading = [...checked].map((id) => /^heading\s*([1-9])$/iu.exec(id)?.[1]).find(Boolean);
		const level = outline === undefined ? Number(heading) : Number(outline) + 1;
		const result: Omit<Line, "text"> = {};
		if (level >= 1 && level <= 9) result.headingLevel = level;
		if (styleId === "Title") result.headerField = "name";
		if (styleId === "Subtitle") result.headerField = "headline";
		// The CV's Word export uses these styles to mark boundaries without changing body formatting.
		if (styleId === "ResumeEntry") result.entryStart = "standard";
		if (styleId === "ResumeCustomEntry") result.entryStart = "custom";
		const numbering = (name: string) =>
			styles
				.map((entry) => wordAttribute(wordChild(wordChild(entry, "numPr"), name)))
				.find((value) => value !== undefined);
		const id = numbering("numId");
		if (id && id !== "0") {
			if (!this.numbering.has(id)) this.partial = true;
			const depth = Number(numbering("ilvl"));
			result.listLevel = Number.isInteger(depth) && depth >= 0 && depth <= 8 ? depth : 0;
		}
		return result;
	}

	private blocks(node: Element): Line[] {
		const lines: Line[] = [];
		for (const child of node.children) {
			if (this.unsupported(child)) continue;
			if (isWord(child, "p")) {
				const text = this.inline(child);
				const structure = this.paragraphStructure(wordChild(child, "pPr"));
				this.length += text.length + 1 + (structure.listLevel === undefined ? 0 : 2);
				if (this.length > maxText) throw new DocxImportError("limits");
				const [first = "", ...rest] = text.split("\n");
				lines.push({ text: first, ...structure }, ...rest.map((value) => ({ text: value })));
			} else if (isWord(child, "tbl")) {
				lines.push(...this.table(child));
			} else if (["sdt", "sdtContent", "ins", "moveTo", "customXml"].some((tag) => isWord(child, tag))) {
				lines.push(...this.blocks(child));
			}
		}
		return lines;
	}

	private table(node: Element): Line[] {
		if (wordChild(wordChild(node, "tblPr"), "tblpPr")) this.partial = true;
		return wordChildren(node, "tr").flatMap((row, index) => {
			const columns = wordChildren(row, "tc").map((cell) => {
				const properties = wordChild(cell, "tcPr");
				if (
					wordChild(properties, "vMerge") ||
					wordChild(properties, "hMerge") ||
					Number(wordAttribute(wordChild(properties, "gridSpan"))) > 1
				)
					this.partial = true;
				return this.blocks(cell).filter((line) => line.text.trim());
			});
			if (columns.length < 2) return columns.flat();
			if (columns.every((column) => column[0] && knownHeading(column[0].text))) return columns.flat();
			if (columns.some((column) => column.length > 1 || column[0]?.listLevel !== undefined)) {
				this.partial = true;
				return columns.flat();
			}
			const values = columns.map(([line]) => line?.text.trim() ?? "");
			const header = wordChild(wordChild(row, "trPr"), "tblHeader");
			return [
				{
					text: values.filter(Boolean).join(/[:：]$/u.test(values[0] ?? "") ? " " : "\t\t"),
					cells: values,
					...(header && !["false", "0", "off"].includes(wordAttribute(header) ?? "") ? { tableHeader: true } : {}),
					...(index === 0 ? { tableStart: true } : {}),
				},
			];
		});
	}
}

export function extractDocxText(parts: ReadonlyMap<string, Uint8Array>): {
	sourceText: string;
	parseText: string;
	partial: boolean;
	lines: DocxLine[];
} {
	const archive = new WordPackage(parts);
	const types = archive.contentTypes();
	const main = [...archive.relationships().values()].filter(({ type }) => type === "officeDocument");
	const documentPath = main[0]?.path;
	requireDocument(main.length === 1 && documentPath && types.get(documentPath) === mainContentType);
	const root = archive.xml(documentPath);
	const body = wordChild(root, "body");
	requireDocument(isWord(root, "document") && body);
	const relationships = archive.relationships(documentPath);
	const resource = (name: string) => {
		const matches = [...relationships.values()].filter(({ type }) => type === name);
		requireDocument(matches.length <= 1);
		if (!matches[0]) return undefined;
		const part = archive.xml(matches[0].path);
		requireDocument(isWord(part, name));
		return part;
	};
	const reader = new WordText(resource("styles"), resource("numbering"));
	const seen = new Set<string>();
	const headers: Line[] = [];
	const footers: Line[] = [];
	const section = (node: Element) => {
		if (isWord(node, "sectPr")) {
			for (const ref of node.children) {
				const kind = isWord(ref, "headerReference") ? "header" : isWord(ref, "footerReference") ? "footer" : null;
				if (!kind) continue;
				const id = officeRelationships.map((ns) => ref.getAttributeNS(ns, "id")).find(Boolean);
				const rel = id ? relationships.get(id) : undefined;
				if (!rel || rel.type !== kind) {
					reader.partial = true;
					continue;
				}
				if (seen.has(rel.path)) continue;
				seen.add(rel.path);
				archive.relationships(rel.path);
				const part = archive.xml(rel.path);
				requireDocument(isWord(part, kind === "header" ? "hdr" : "ftr"));
				(kind === "header" ? headers : footers).push(...reader.part(part));
			}
			return;
		}
		for (const child of node.children) section(child);
	};
	section(body);
	const lines = [...headers, ...reader.part(body), ...footers];
	const sourceText = lines.map(({ text }) => text).join("\n");
	const parseText = normalizeImportedText(
		lines.map(({ text, listLevel }) => (listLevel !== undefined && text.trim() ? "• " + text : text)).join("\n"),
	);
	if (parseText.length > maxText || sourceText.length > maxText) throw new DocxImportError("limits");
	if (!parseText.trim()) throw new DocxImportError(reader.images ? "image-only" : "unreadable");
	return { sourceText, parseText, partial: reader.partial, lines };
}
