import type { BrowserContext, Request, Response } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

// Each test browser starts with an empty HTTP cache, so remote CV fonts would download again in every test.
const directory = resolve(process.cwd(), ".cache/e2e-font-cache");
const remoteFonts = /^https:\/\/(?:fonts\.gstatic\.(?:com|cn)|cdn\.jsdelivr\.net\/gh\/bitmaks)\//u;
const routed = new WeakSet<BrowserContext>();

function fontFile(request: Request) {
	if (request.method() !== "GET" || request.headers().range || !remoteFonts.test(request.url())) return null;
	const cacheKey = createHash("sha256").update(request.url()).digest("hex");
	return resolve(directory, `${cacheKey}.font`);
}

async function cacheResponse(response: Response, file: string) {
	const temporary = `${file}.${randomUUID()}`;
	try {
		const contentType = response.headers()["content-type"] ?? "application/octet-stream";
		const body = await response.body();
		await mkdir(directory, { recursive: true });
		await writeFile(temporary, Buffer.concat([Buffer.from(`${contentType}\n`), body]));
		await rename(temporary, file);
	} catch {
		// The browser owns the download and can cancel it during navigation.
		await rm(temporary, { force: true }).catch(() => {});
	}
}

export async function cacheRemoteFonts(context: BrowserContext) {
	if (routed.has(context)) return;
	const misses = new WeakMap<Request, string>();
	context.on("response", (response) => {
		const file = misses.get(response.request());
		if (file && response.status() === 200) void cacheResponse(response, file);
	});
	await context.route(remoteFonts, async (route) => {
		const request = route.request();
		const file = fontFile(request);
		if (!file) return route.fallback();
		const cached = await readFile(file).catch(() => null);
		const headerEnd = cached?.indexOf(10) ?? -1;
		if (cached && headerEnd > 0)
			return route.fulfill({
				status: 200,
				body: cached.subarray(headerEnd + 1),
				contentType: cached.subarray(0, headerEnd).toString(),
				headers: { "access-control-allow-origin": "*" },
			});
		// Let the browser handle cold requests so cancellation cannot race a late fulfill.
		misses.set(request, file);
		return route.fallback();
	});
	routed.add(context);
}
