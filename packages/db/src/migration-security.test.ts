import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vite-plus/test";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import * as schema from "./schema";

it("forces row security for every private table before runtime startup", () => {
	const directory = fileURLToPath(new URL("../../../migrations/", import.meta.url));
	const sql = readdirSync(directory)
		.sort()
		.map((name) => readFileSync(`${directory}/${name}/migration.sql`, "utf8"))
		.join("\n");
	const tables = Object.values(schema)
		.filter((value) => is(value, PgTable))
		.map((table) => getTableConfig(table))
		.filter((table) => table.enableRLS);
	for (const table of tables) {
		expect(sql, `${table.name} must force RLS`).toMatch(
			new RegExp(`ALTER TABLE ["']?${table.name}["']? FORCE ROW LEVEL SECURITY`, "iu"),
		);
	}
});

it("adds only a fixed-path, aggregate admin function and revokes public execute", () => {
	const sql = readFileSync(
		new URL("../../../migrations/20261220120000_admin_user_insights/migration.sql", import.meta.url),
		"utf8",
	);
	const [definition] = sql.split("REVOKE ALL");
	expect(definition).toMatch(/FUNCTION public.master_cv_admin_user_insights\(\)/u);
	expect(definition).toMatch(/\bSTABLE SECURITY DEFINER SET search_path = pg_catalog/u);
	expect(definition).not.toMatch(/\b(EXECUTE|INSERT|UPDATE|DELETE|MERGE|TRUNCATE|CREATE\s+POLICY)\b/iu);
	expect(sql).toContain("REVOKE ALL ON FUNCTION public.master_cv_admin_user_insights() FROM PUBLIC");
});
