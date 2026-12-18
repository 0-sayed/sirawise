import { seedPrivacyAccount, privacyDatabase } from "../fixtures/privacy";
import { expect, test } from "../fixtures/test";
import { captureUiEvidence } from "../fixtures/ui-evidence";
import { variantClient } from "../fixtures/variants";
test("restoring a formerly shared language copy keeps sharing off and history", async ({ authPage: page, account }) => {
	const fixture = await seedPrivacyAccount(
		{ locale: "en-US", state: "active", includeQueuedWork: false },
		{ page, password: account.password },
	);
	await privacyDatabase(async (pool) => {
		await pool.query(
			"INSERT INTO resume(id,user_id,name,slug,data) SELECT $2,user_id,'Synthetic base',$2,data FROM resume WHERE id=$1",
			[fixture.documentId, `${fixture.documentId}-base`],
		);
		await pool.query("UPDATE resume SET variant_kind='language',base_resume_id=$2 WHERE id=$1", [
			fixture.documentId,
			`${fixture.documentId}-base`,
		]);
		await pool.query("UPDATE resume SET trashed_at=now(),is_public=true,show_download_buttons=true WHERE id=$1", [
			fixture.documentId,
		]);
	});
	await page.goto("/dashboard/trash");
	const row = page.getByRole("listitem", { name: "Synthetic lifecycle CV", exact: true });
	await expect(row).toBeVisible();
	await row.getByRole("button", { name: "Restore", exact: true }).click();
	await expect(row).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Open", exact: true })).toBeVisible();

	const state = await privacyDatabase(
		async (pool) =>
			(
				await pool.query(
					"SELECT is_public,trashed_at,(SELECT count(*)::int FROM resume_version v WHERE v.resume_id=r.id) AS versions FROM resume r WHERE id=$1",
					[fixture.documentId],
				)
			).rows[0],
	);
	expect(state.is_public).toBe(false);
	expect(state.trashed_at).toBeNull();
	expect(state.versions).toBeGreaterThan(0);
	await page.reload();
	await expect(page.getByRole("listitem", { name: "Synthetic lifecycle CV", exact: true })).toHaveCount(0);
	expect(
		await privacyDatabase(
			async (pool) =>
				(await pool.query("SELECT is_public,show_download_buttons FROM resume WHERE id=$1", [fixture.documentId]))
					.rows[0],
		),
	).toEqual({ is_public: false, show_download_buttons: false });
});

for (const locale of ["ar-SA", "en-US"] as const) {
	for (const width of [1440, 1366, 390]) {
		test(`${locale} ${width} trash exposes restore and confirmed permanent deletion`, async ({
			authPage: page,
			account,
		}, info) => {
			const fixture = await seedPrivacyAccount(
				{ locale, state: "active", includeQueuedWork: false },
				{ page, password: account.password },
			);
			await privacyDatabase(async (pool) => {
				await pool.query("UPDATE resume SET trashed_at=now()-interval '28 days' WHERE id=$1", [fixture.documentId]);
			});
			await page.setViewportSize({ width, height: width === 1366 ? 768 : width === 390 ? 844 : 900 });
			await page.goto(`/dashboard/trash?locale=${locale}`);
			const en = locale === "en-US";
			const row = page.getByRole("listitem", { name: "Synthetic lifecycle CV", exact: true });
			await expect(row.getByRole("button", { name: en ? "Restore" : "استعادة", exact: true })).toBeVisible();
			await expect(row.getByRole("button", { name: en ? "Restore" : "استعادة", exact: true })).toHaveAttribute(
				"data-variant",
				"secondary-accent",
			);
			await expect(row.getByText(en ? "Deletes in 2 days" : "يومان حتى الحذف", { exact: true })).toBeVisible();
			await expect(page.getByRole("table")).toHaveCount(0);
			await captureUiEvidence(page, info, `trash-${locale}-${width}`, locale);
			await expect(
				page.getByRole("button", { name: en ? "Restore selected" : "استعادة المحدد", exact: true }),
			).toHaveCount(0);
			await expect(
				page.getByRole("button", { name: en ? "Empty trash" : "إفراغ سلة المهملات", exact: true }),
			).toBeVisible();
			await expect(row.getByRole("button", { name: en ? "Delete forever" : "حذف نهائي", exact: true })).toHaveAttribute(
				"data-variant",
				"danger-soft",
			);
			await row.getByRole("button", { name: en ? "Delete forever" : "حذف نهائي", exact: true }).click();
			const dialog = page.getByRole("alertdialog");
			await expect(dialog).toContainText("Synthetic lifecycle CV");
			await captureUiEvidence(page, info, `trash-${locale}-${width}-confirm`, locale);
			await dialog
				.getByRole("button", { name: en ? "Keep in Trash" : "احتفظ بها في سلة المهملات", exact: true })
				.click();
			await expect(row).toBeVisible();
			const originalTop = await row.evaluate((element) => element.getBoundingClientRect().top);
			await row.getByRole("checkbox").check();
			const selectionBar = page.getByRole("toolbar").filter({
				has: page.getByRole("button", { name: en ? "Restore selected" : "استعادة المحدد", exact: true }),
			});
			await expect(selectionBar).toBeVisible();
			await expect(selectionBar).toContainText(en ? "1 selected" : "تم تحديد عنصر واحد");
			expect(await row.evaluate((element) => element.getBoundingClientRect().top)).toBe(originalTop);
			await row.getByRole("checkbox").uncheck();
			await expect(selectionBar).toHaveCount(0);
			expect(await row.evaluate((element) => element.getBoundingClientRect().top)).toBe(originalTop);
			await row.getByRole("checkbox").check();
			await expect(
				page.getByRole("button", { name: en ? "Empty trash" : "إفراغ سلة المهملات", exact: true }),
			).toHaveCount(0);
			await page
				.getByRole("button", { name: en ? "Delete selected forever" : "حذف المحدد نهائيًا", exact: true })
				.click();
			await expect(dialog).toContainText("Synthetic lifecycle CV");
			await dialog.getByRole("button", { name: en ? "Delete forever" : "حذف نهائي", exact: true }).click();
			await expect(row).toHaveCount(0);
			await expect
				.poll(() =>
					privacyDatabase(
						async (pool) =>
							(await pool.query("SELECT count(*)::int AS n FROM resume WHERE id=$1", [fixture.documentId])).rows[0].n,
					),
				)
				.toBe(0);
		});
	}
}

test("timer records and purges expired trash without visiting trash", async ({ authPage: page, account }) => {
	const fixture = await seedPrivacyAccount(
		{ locale: "en-US", state: "active", includeQueuedWork: false },
		{ page, password: account.password },
	);
	await privacyDatabase(async (pool) => {
		await pool.query("UPDATE resume SET trashed_at=now()-interval '31 days' WHERE id=$1", [fixture.documentId]);
	});
	await page.goto("/help");
	await expect
		.poll(
			() =>
				privacyDatabase(
					async (pool) =>
						(
							await pool.query(
								"SELECT count(*)::int AS n FROM privacy_work WHERE user_id=$1 AND kind='purge_document' AND request_id=$2 AND status='complete' AND key LIKE 'trash:%'",
								[fixture.userId, fixture.documentId],
							)
						).rows[0].n,
				),
			{ timeout: 30000 },
		)
		.toBe(1);
	expect(
		await privacyDatabase(
			async (pool) =>
				(await pool.query("SELECT count(*)::int AS n FROM resume WHERE id=$1", [fixture.documentId])).rows[0].n,
		),
	).toBe(0);
});

for (const width of [1440, 800]) {
	test(`empty Trash remains a current navigation destination at ${width}`, async ({ authPage: page }) => {
		await page.setViewportSize({ width, height: 900 });
		await page.goto("/dashboard/trash");
		const link = page.locator('aside a[href="/dashboard/trash"]');
		await expect(link).toBeVisible();
		await expect(link).toHaveAttribute("aria-current", "page");
		await expect(link.locator('[data-slot="count-badge"]')).toHaveCount(0);
	});
}

test("Trash selection count and painted ticks agree on the first frame", async ({ authPage: page }) => {
	const api = variantClient(page);
	const baseId = await api.resume.create({ name: "Synthetic main CV", tags: [], withSampleData: false });
	const base = await api.resume.getById({ id: baseId });
	const copy = await api.resume.variants.create({
		sourceResumeId: baseId,
		expectedUpdatedAt: base.updatedAt.toISOString(),
		variantKind: "language",
		targetLocale: "ar-SA",
		requestKey: crypto.randomUUID(),
	});
	for (const id of [copy.resumeId, baseId]) {
		await api.documents.trash({ id, type: "resume" });
	}
	await page.goto("/dashboard/trash?locale=en-US");
	const rows = page.getByRole("list", { name: "Trash", exact: true }).getByRole("checkbox");
	await expect(rows).toHaveCount(2);
	const selectAll = page.getByRole("checkbox", { name: "Select all trash" });
	for (const [control, count] of [
		[rows.first(), 1],
		[rows.last(), 2],
		[selectAll, 0],
		[selectAll, 2],
	] as const) {
		const selected = await control.evaluate((element) => {
			(element as HTMLElement).click();
			return new Promise<{ count: number; painted: number; label: string }>((resolve) =>
				requestAnimationFrame(() => {
					const boxes = [...document.querySelectorAll('li [role="checkbox"][aria-checked="true"]')];
					const painted = boxes.filter((box) => {
						const tick = box.querySelector('[data-slot="checkbox-indicator"]');
						return tick && getComputedStyle(tick).opacity === "1";
					}).length;
					const bar = document.querySelector('[aria-label="Selected documents"]:not([aria-hidden="true"])');
					resolve({ count: boxes.length, painted, label: bar?.textContent ?? "" });
				}),
			);
		});
		expect(selected.count).toBe(count);
		expect(selected.painted).toBe(count);
		if (count > 0) expect(selected.label).toContain(`${count} selected`);
	}
});
