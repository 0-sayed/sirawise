import { Inflate } from "fflate";

export type DocxImportCode = "invalid" | "limits" | "protected" | "active-content" | "unreadable" | "image-only";

export class DocxImportError extends Error {
	constructor(readonly code: DocxImportCode) {
		super(code);
		this.name = "DocxImportError";
	}
}

const mib = 1024 * 1024;
const endSignature = 0x06054b50;
const centralSignature = 0x02014b50;
const localSignature = 0x04034b50;
const descriptorSignature = 0x08074b50;
const descriptorFlag = 8;
const compoundFile = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
	let value = index;
	for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
	return value;
});

type Member = {
	name: string;
	flags: number;
	method: number;
	crc: number;
	compressed: number;
	size: number;
	offset: number;
	selected: boolean;
};

function requireZip(condition: unknown): asserts condition {
	if (!condition) throw new DocxImportError("invalid");
}

function unpack(bytes: Uint8Array, member: Member): Uint8Array<ArrayBuffer> {
	const result = new Uint8Array(member.size);
	let length = 0;
	let crc = 0xffffffff;
	const append = (chunk: Uint8Array) => {
		if (chunk.length > result.length - length) throw new DocxImportError("limits");
		for (const byte of chunk) crc = (crc >>> 8) ^ (crcTable[(crc ^ byte) & 0xff] ?? 0);
		result.set(chunk, length);
		length += chunk.length;
	};
	if (member.method === 0) {
		for (let index = 0; index < bytes.length; index += 4096) append(bytes.subarray(index, index + 4096));
	} else {
		requireZip(bytes.length > 0);
		const inflater = new Inflate(append);
		for (let index = 0; index < bytes.length; index += 4096) {
			const end = index + 4096;
			inflater.push(bytes.subarray(index, end), end >= bytes.length);
		}
	}
	requireZip(length === result.length && (crc ^ 0xffffffff) >>> 0 === member.crc);
	return result;
}

export function readDocxZip(bytes: Uint8Array): Map<string, Uint8Array<ArrayBuffer>> {
	try {
		return readArchive(bytes);
	} catch (error) {
		if (error instanceof DocxImportError) throw error;
		throw new DocxImportError("invalid");
	}
}

function readArchive(bytes: Uint8Array): Map<string, Uint8Array<ArrayBuffer>> {
	if (compoundFile.every((byte, index) => bytes[index] === byte)) throw new DocxImportError("protected");
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const u16 = (at: number) => view.getUint16(at, true);
	const u32 = (at: number) => view.getUint32(at, true);
	const validateExtra = (start: number, end: number) => {
		for (let at = start; at < end;) {
			requireZip(at + 4 <= end && u16(at) !== 1);
			at += 4 + u16(at + 2);
			requireZip(at <= end);
		}
	};

	let end = bytes.length - 22;
	const minimumEnd = Math.max(0, end - 0xffff);
	while (end >= minimumEnd && (u32(end) !== endSignature || end + 22 + u16(end + 20) !== bytes.length)) end--;
	requireZip(end >= minimumEnd && u16(end + 4) === 0 && u16(end + 6) === 0);
	const count = u16(end + 10);
	const directory = u32(end + 16);
	requireZip(count === u16(end + 8) && count !== 0xffff && directory + u32(end + 12) === end);
	if (count > 512) throw new DocxImportError("limits");

	const members: Member[] = [];
	const names = new Set<string>();
	let total = 0;
	let selectedTotal = 0;
	let at = directory;
	for (let index = 0; index < count; index++) {
		requireZip(at + 46 <= end && u32(at) === centralSignature && u16(at + 34) === 0);
		const flags = u16(at + 8);
		const method = u16(at + 10);
		if (flags & 0x2041) throw new DocxImportError("protected");
		requireZip((method === 0 || method === 8) && !(flags & ~(method === 8 ? 0x080e : 0x0808)));
		const nameEnd = at + 46 + u16(at + 28);
		const extraEnd = nameEnd + u16(at + 30);
		const recordEnd = extraEnd + u16(at + 32);
		requireZip(recordEnd <= end);
		validateExtra(nameEnd, extraEnd);
		const name = decoder.decode(bytes.subarray(at + 46, nameEnd));
		const path = name.endsWith("/") ? name.slice(0, -1) : name;
		const key = path.toLowerCase();
		requireZip(
			!/[\\:%\p{Cc}]/u.test(path) && path.split("/").every((piece) => piece && piece !== "." && piece !== ".."),
		);
		requireZip(!names.has(key));
		names.add(key);
		if (/\bvba(?:project|data|projectsignature)\./iu.test(path)) throw new DocxImportError("active-content");
		if (/^(?:encryptioninfo|encryptedpackage)$/iu.test(path)) throw new DocxImportError("protected");
		const selected = name === "[Content_Types].xml" || name === "_rels/.rels" || /^word\/.+\.(?:xml|rels)$/u.test(name);
		const size = u32(at + 24);
		const compressed = u32(at + 20);
		const offset = u32(at + 42);
		requireZip(size !== 0xffffffff && compressed !== 0xffffffff && offset !== 0xffffffff);
		total += size;
		if (selected) selectedTotal += size;
		if (size > 32 * mib || total > 64 * mib || (selected && size > 4 * mib) || selectedTotal > 8 * mib) {
			throw new DocxImportError("limits");
		}
		requireZip((method !== 0 || size === compressed) && (!name.endsWith("/") || size === 0));
		members.push({ name, flags, method, crc: u32(at + 16), compressed, size, offset, selected });
		at = recordEnd;
	}
	requireZip(at === end);

	// Each local record must occupy its own complete range before the central directory.
	const ordered = [...members].sort((left, right) => left.offset - right.offset);
	requireZip((ordered[0]?.offset ?? directory) === 0);
	const compressedParts = new Map<string, Uint8Array>();
	for (const [index, member] of ordered.entries()) {
		const { offset, name, flags, method, size, compressed, crc, selected } = member;
		const next = ordered[index + 1]?.offset ?? directory;
		requireZip(offset + 30 <= next && next <= directory && u32(offset) === localSignature);
		requireZip(u16(offset + 6) === flags && u16(offset + 8) === method);
		const nameEnd = offset + 30 + u16(offset + 26);
		const start = nameEnd + u16(offset + 28);
		const finish = start + compressed;
		requireZip(finish <= next && decoder.decode(bytes.subarray(offset + 30, nameEnd)) === name);
		validateExtra(nameEnd, start);
		const descriptor = Boolean(flags & descriptorFlag);
		for (const [field, expected] of [
			[14, crc],
			[18, compressed],
			[22, size],
		] as const) {
			const actual = u32(offset + field);
			requireZip(actual === expected || (descriptor && actual === 0));
		}
		if (descriptor) {
			const signed = next - finish === 16;
			const fields = finish + (signed ? 4 : 0);
			requireZip(fields + 12 === next && (!signed || u32(finish) === descriptorSignature));
			requireZip(u32(fields) === crc && u32(fields + 4) === compressed && u32(fields + 8) === size);
		} else {
			requireZip(finish === next);
		}
		if (selected) compressedParts.set(name, bytes.subarray(start, finish));
	}

	const parts = new Map<string, Uint8Array<ArrayBuffer>>();
	for (const member of members) {
		const compressed = compressedParts.get(member.name);
		if (compressed) parts.set(member.name, unpack(compressed, member));
	}
	return parts;
}
