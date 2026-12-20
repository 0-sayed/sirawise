import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { BlockList, isIP } from "node:net";
import { Reader, type Response } from "maxmind";
import { env } from "@reactive-resume/env/server";

const blocked = new BlockList();
for (const [address, prefix] of [
	["0.0.0.0", 8],
	["10.0.0.0", 8],
	["100.64.0.0", 10],
	["127.0.0.0", 8],
	["169.254.0.0", 16],
	["172.16.0.0", 12],
	["192.0.0.0", 24],
	["192.0.2.0", 24],
	["192.168.0.0", 16],
	["198.18.0.0", 15],
	["198.51.100.0", 24],
	["203.0.113.0", 24],
	["224.0.0.0", 3],
] as const)
	blocked.addSubnet(address, prefix);
for (const [address, prefix] of [
	["::", 128],
	["::1", 128],
	["fc00::", 7],
	["fe80::", 10],
	["ff00::", 8],
	["2001:db8::", 32],
] as const) {
	blocked.addSubnet(address, prefix, "ipv6");
}

function countryDatabasePath() {
	return createRequire(import.meta.url).resolve("@ip-location-db/dbip-country-mmdb/dbip-country.mmdb");
}

let database: Reader<Response> | null | undefined;

function openCountryDatabase() {
	if (database === undefined) {
		try {
			database = new Reader(readFileSync(countryDatabasePath()));
		} catch {
			database = null;
		}
	}
	return database;
}

export function countryLookup(open = openCountryDatabase, worker = env.CLOUDFLARE) {
	// Workers have no local MMDB. Keep the unknown bucket without opening the filesystem.
	if (worker) return (_ip: string | null) => null;
	let reader: ReturnType<typeof open> | null | undefined;
	const cache = new Map<string, string | null>();
	return (ip: string | null) => {
		const version = ip ? isIP(ip) : 0;
		if (!ip || !version || ip.includes("%") || blocked.check(ip, version === 6 ? "ipv6" : "ipv4")) return null;
		const cached = cache.get(ip);
		if (cached !== undefined) return cached;
		try {
			if (reader === undefined) reader = open();
			const entry = reader?.get(ip);
			const value = entry && "country_code" in entry ? entry.country_code : null;
			const code = typeof value === "string" && /^[A-Z]{2}$/.test(value) ? value : null;
			cache.set(ip, code);
			return code;
		} catch {
			reader = null;
			return null;
		}
	};
}
