import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, it } from "vite-plus/test";
import { interfaceIconNames } from "./icon";
import { phosphorGlyphs, phosphorStyles } from "./phosphor-map";

it("maps every shared icon to a glyph that exists in each installed Phosphor style", () => {
	expect(Object.keys(phosphorGlyphs).sort()).toEqual([...interfaceIconNames].sort());
	const require = createRequire(import.meta.url);
	for (const style of phosphorStyles) {
		const css = readFileSync(require.resolve(`@phosphor-icons/web/${style}`), "utf8");
		for (const glyph of Object.values(phosphorGlyphs)) expect(css).toContain(`.ph-${glyph}:before`);
	}
});
