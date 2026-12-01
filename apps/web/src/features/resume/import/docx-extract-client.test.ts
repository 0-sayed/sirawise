import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { extractDocxParts } from "./docx-extract-client";

const worker = {
	onmessage: undefined as ((event: { data: { parts: Map<string, Uint8Array> } }) => void) | undefined,
	postMessage: vi.fn(),
	terminate: vi.fn(),
};

function wordFile(size: number) {
	const file = new File([], "fictional.docx");
	Object.defineProperty(file, "size", { value: size });
	const bytes = new ArrayBuffer(4);
	const read = vi.spyOn(file, "arrayBuffer").mockResolvedValue(bytes);
	return { file, read, bytes };
}

beforeEach(() => {
	vi.clearAllMocks();
	worker.onmessage = undefined;
	vi.stubGlobal(
		"Worker",
		vi.fn(function () {
			return worker;
		}),
	);
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe("Word worker", () => {
	it("reads a file at the 25 MB boundary and closes its worker", async () => {
		const { file, read, bytes } = wordFile(25_000_000);
		const result = extractDocxParts(file);
		await Promise.resolve();
		expect(worker.postMessage).toHaveBeenCalledOnce();
		const [message, transfer] = worker.postMessage.mock.calls[0] ?? [];
		expect(message).toBe(bytes);
		expect(transfer).toEqual([bytes]);
		expect(transfer?.[0]).toBe(message);
		const parts = new Map([["word/document.xml", new Uint8Array([1])]]);
		worker.onmessage?.({ data: { parts } });
		await expect(result).resolves.toBe(parts);
		expect(read).toHaveBeenCalledOnce();
		expect(worker.terminate).toHaveBeenCalledOnce();
	});

	it("rejects oversized files before reading their contents", async () => {
		const { file, read } = wordFile(25_000_001);
		await expect(extractDocxParts(file)).rejects.toMatchObject({ code: "limits" });
		expect(read).not.toHaveBeenCalled();
		expect(Worker).not.toHaveBeenCalled();
	});

	it("closes the active worker after cancellation", async () => {
		const { file } = wordFile(4);
		const controller = new AbortController();
		const result = expect(extractDocxParts(file, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
		await Promise.resolve();
		controller.abort();
		await result;
		expect(worker.terminate).toHaveBeenCalledOnce();
	});

	it("closes an unresponsive worker after ten seconds", async () => {
		vi.useFakeTimers();
		const { file } = wordFile(4);
		const result = expect(extractDocxParts(file)).rejects.toMatchObject({ code: "unreadable" });
		await vi.advanceTimersByTimeAsync(10_000);
		await result;
		expect(worker.terminate).toHaveBeenCalledOnce();
	});
});
