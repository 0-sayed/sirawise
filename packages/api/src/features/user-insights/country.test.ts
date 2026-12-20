import { expect, it, vi } from "vite-plus/test";
import { countryLookup } from "./country";

it("resolves a public address locally and treats absent, invalid and private addresses as unknown", () => {
	const lookup = countryLookup();
	for (const ip of [null, "invalid", "192.168.1.1", "::ffff:10.1.2.3", "fd00::1"]) {
		expect(lookup(ip)).toBeNull();
	}
	expect(lookup("2.88.1.10")).toBe("SA");
});

it("treats an unreadable file as unknown", () => {
	const open = vi.fn(() => {
		throw new Error("file unavailable");
	});
	const lookup = countryLookup(open);
	expect(lookup("2.88.1.10")).toBeNull();
	expect(lookup("41.33.1.10")).toBeNull();
	expect(open).toHaveBeenCalledOnce();
});

it("uses the unknown country on Workers without reading a local file", () => {
	const open = vi.fn();
	const lookup = countryLookup(open, true);
	expect(lookup("2.88.1.10")).toBeNull();
	expect(open).not.toHaveBeenCalled();
});
