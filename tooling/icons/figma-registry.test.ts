import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { expect, test } from "vite-plus/test";

const source = await readFile(new URL("../../packages/ui/src/components/icon.tsx", import.meta.url), "utf8");
const registrySource = source.match(/const icons = \{([\s\S]*?)\} satisfies/u)?.[1] ?? "";
const registry = new Map(
	Array.from(registrySource.matchAll(/^\s*(?:"([\w-]+)"|(\w+)): (\w+Icon),$/gmu), ([, quoted, plain, glyph]) => [
		quoted ?? plain,
		glyph,
	]),
);

test("the interface registry covers every key in the legacy Figma inventory", async () => {
	const manifest = JSON.parse(
		await readFile(new URL("../../Planning/context/design/icons.json", import.meta.url), "utf8"),
	) as {
		icons: Array<{ name: string; nodeId: string }>;
	};
	expect(manifest.icons).toHaveLength(80);
	expect(new Set(manifest.icons.map((icon) => icon.name)).size).toBe(80);
	expect(new Set(manifest.icons.map((icon) => icon.nodeId)).size).toBe(80);
	expect(manifest.icons.map(({ name }) => name).filter((name) => !registry.has(name))).toEqual([]);
});

test("all interface keys use named glyphs exported by the free Hugeicons set", () => {
	const requireFromUi = createRequire(new URL("../../packages/ui/package.json", import.meta.url));
	const exports = requireFromUi("@hugeicons/core-free-icons") as Record<string, unknown>;
	const namedImports = new Set(
		source
			.match(/import \{([\s\S]*?)\} from "@hugeicons\/core-free-icons";/u)?.[1]
			?.split(",")
			.map((name) => name.trim()),
	);
	expect(registry.size).toBe(202);
	expect(registry.get("folder-simple")).toBe("Folder01Icon");
	const invalid = Array.from(registry, ([name, glyph]) => ({ name, glyph })).filter(({ glyph }) => {
		if (!glyph) return true;
		const definition = exports[glyph];
		return !namedImports.has(glyph) || !Array.isArray(definition) || definition.length === 0;
	});
	expect(invalid).toEqual([]);
	expect(Object.fromEntries(registry)).toMatchObject({
		download: "ArrowDownToLineIcon",
		house: "Home01Icon",
		file: "File01Icon",
		"file-text": "FileTextIcon",
		"arrow-left": "ArrowLeft02Icon",
		"arrow-right": "ArrowRight02Icon",
	});
});
