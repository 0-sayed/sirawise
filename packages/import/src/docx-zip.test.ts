import { describe, expect, it } from "vite-plus/test";
import { strToU8, Zip, ZipDeflate, zipSync, ZipPassThrough } from "fflate";
import { readDocxZip } from "./docx-zip";

const content = strToU8("fictional text");
const part = "word/document.xml";
const archive = (level: 0 | 6 = 0) => zipSync({ [part]: content }, { level });
const mib = 1024 * 1024;

function changed(bytes: Uint8Array, mutate: (data: DataView, central: number) => void) {
	const copy = bytes.slice();
	const data = new DataView(copy.buffer);
	mutate(data, data.getUint32(bytes.length - 6, true));
	return copy;
}

function withDescriptor(compressed: boolean) {
	const chunks: Uint8Array[] = [];
	const zip = new Zip((error, bytes) => {
		if (error) throw error;
		chunks.push(bytes);
	});
	for (const name of [part, "word/styles.xml"]) {
		const member = compressed ? new ZipDeflate(name) : new ZipPassThrough(name);
		zip.add(member);
		member.push(content.subarray(0, 3));
		member.push(content.subarray(3), true);
	}
	zip.end();
	const bytes = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0));
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.length;
	}
	return bytes;
}

describe("Word archive", () => {
	it("accepts bounded Word parts", () => {
		for (const bytes of [archive(), archive(6), withDescriptor(false), withDescriptor(true)]) {
			expect(readDocxZip(bytes).get(part)).toEqual(content);
		}
		const bytes = zipSync({
			"[Content_Types].xml": content,
			"_rels/.rels": content,
			word: { "document.xml": content, "media/image.png": content, "_rels/document.xml.rels": content },
			"docProps/core.xml": content,
		});
		expect([...readDocxZip(bytes).keys()]).toEqual([
			"[Content_Types].xml",
			"_rels/.rels",
			part,
			"word/_rels/document.xml.rels",
		]);
	});

	it("rejects inconsistent ZIP metadata", () => {
		const bytes = archive();
		const localData = 30 + part.length;
		const cases = [
			bytes.subarray(0, -1),
			changed(bytes, (data) => data.setUint8(localData, 0)),
			changed(bytes, (data) => data.setUint32(22, 5, true)),
			changed(bytes, (data, central) => data.setUint32(central + 42, 1, true)),
			changed(bytes, (data, central) => {
				data.setUint16(8, 99, true);
				data.setUint16(central + 10, 99, true);
			}),
			changed(withDescriptor(false), (data) => data.setUint32(localData + content.length + 4, 0, true)),
			zipSync({ "word/../document.xml": content }),
			zipSync({ "word\\document.xml": content }),
			zipSync({ "/word/document.xml": content }),
			zipSync({ [part]: content, "word/DOCUMENT.xml": content }),
		];
		for (const invalid of cases)
			expect(() => readDocxZip(invalid)).toThrow(expect.objectContaining({ code: "invalid" }));
		expect(() => readDocxZip(changed(bytes, (data, central) => data.setUint16(central + 8, 1, true)))).toThrow(
			expect.objectContaining({ code: "protected" }),
		);
		expect(() => readDocxZip(zipSync({ "word/vbaProject.bin": content }))).toThrow(
			expect.objectContaining({ code: "active-content" }),
		);
	});

	it("enforces exact entry and selected XML limits", () => {
		const members = Object.fromEntries(Array.from({ length: 512 }, (_, i) => [`ignored/${i}`, new Uint8Array()]));
		expect(readDocxZip(zipSync(members)).size).toBe(0);
		expect(() => readDocxZip(zipSync({ ...members, extra: content }))).toThrow(
			expect.objectContaining({ code: "limits" }),
		);
		const max = new Uint8Array(4 * mib);
		const full = { [part]: max, "word/styles.xml": max };
		expect(readDocxZip(zipSync(full)).get(part)).toHaveLength(4 * mib);
		for (const files of [{ ...full, "word/numbering.xml": content }, { [part]: new Uint8Array(4 * mib + 1) }]) {
			expect(() => readDocxZip(zipSync(files))).toThrow(expect.objectContaining({ code: "limits" }));
		}
		expect(() =>
			readDocxZip(changed(archive(6), (data, central) => data.setUint32(central + 24, 32 * mib + 1, true))),
		).toThrow(expect.objectContaining({ code: "limits" }));
	});

	it("stops when the actual output exceeds the budget", () => {
		const bytes = zipSync({ [part]: new Uint8Array(100_000) });
		const underreported = changed(bytes, (data, central) => {
			data.setUint32(22, 8, true);
			data.setUint32(central + 24, 8, true);
		});
		expect(() => readDocxZip(underreported)).toThrow(expect.objectContaining({ code: "limits" }));
	});
});
