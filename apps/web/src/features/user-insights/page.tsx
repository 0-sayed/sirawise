import type { ReactNode } from "react";
import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import { useId, useMemo, useState } from "react";
import { Badge } from "@reactive-resume/ui/components/badge";
import { Button } from "@reactive-resume/ui/components/button";
import { EmptyState } from "@reactive-resume/ui/components/empty-state";
import { Progress } from "@reactive-resume/ui/components/progress";
import { SectionCard, SectionCardTitle } from "@reactive-resume/ui/components/section-card";
import { useUserInsightsCopy } from "./copy.generated";
import { buildMap } from "./map";
import { PageFailureCard } from "@/components/layout/error-screen";
import { PageHeader } from "@/components/layout/page-header";
import { QuerySkeleton } from "@/components/query-skeleton";
import { useUiLocale } from "@/features/locale/provider";
import { orpc } from "@/libs/orpc/client";

const insightsOptions = () => ({ ...orpc.userInsights.read.queryOptions(), retry: false as const });
type Insights = NonNullable<ReturnType<typeof useInsights>["data"]>;
type Copy = ReturnType<typeof useUserInsightsCopy>;
type Format = (value: number) => string;

function useInsights() {
	return useQuery(insightsOptions());
}

export function UsersPage() {
	const copy = useUserInsightsCopy();
	const { data, error, isError, isFetching, refetch } = useInsights();
	if (error && "code" in error && (error.code === "FORBIDDEN" || error.code === "UNAUTHORIZED")) {
		throw notFound({ routeId: "/dashboard" });
	}
	return (
		<>
			<PageHeader title={copy("admin.users.title")} />
			{isError ? (
				<PageFailureCard title={copy("admin.users.error")} description={<Trans>Please try again.</Trans>}>
					<Button loading={isFetching} onClick={() => void refetch()}>
						<Trans>Try again</Trans>
					</Button>
				</PageFailureCard>
			) : (
				<QuerySkeleton
					loading={!data}
					fallback={
						<div className="grid gap-4">
							<div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
								{Array.from({ length: 5 }, (_, index) => (
									<SectionCard
										key={index}
										variant="compact"
										className={index === 0 ? "col-span-2 lg:col-span-1" : undefined}
									>
										<div className="grid gap-2" aria-hidden="true">
											<span className="bg-sunken type-label">&nbsp;</span>
											<span className="bg-sunken type-display-s">&nbsp;</span>
											<span className="type-metadata">&nbsp;</span>
										</div>
									</SectionCard>
								))}
							</div>
							<SectionCard>
								<div className="aspect-video bg-sunken" />
							</SectionCard>
						</div>
					}
				>
					{!data ? null : data.tiles.total === 0 ? (
						<EmptyState icon="user-circle" title={copy("admin.users.empty")} />
					) : (
						<UsersOverview data={data} />
					)}
				</QuerySkeleton>
			)}
		</>
	);
}

function UsersOverview({ data }: { data: Insights }) {
	const copy = useUserInsightsCopy();
	const { locale } = useUiLocale();
	const language = locale === "ar-SA" ? "ar-SA-u-nu-latn" : "en-US";
	const number = new Intl.NumberFormat(language).format;
	const signed = new Intl.NumberFormat(language, { signDisplay: "exceptZero" }).format;
	const share = new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 1 }).format;
	const percent = (value: number, total: number) => (total ? share(value / total) : "—");
	const { tiles, product } = data;
	const activityHint = useId();
	const stats = [
		{ key: "total", value: tiles.total },
		{
			key: "new7",
			value: tiles.new7,
			difference: copy("admin.users.delta7", { difference: signed(tiles.new7 - tiles.previous7) }),
		},
		{
			key: "new30",
			value: tiles.new30,
			difference: copy("admin.users.delta30", { difference: signed(tiles.new30 - tiles.previous30) }),
		},
		{ key: "active7", value: tiles.active7 },
		{ key: "active30", value: tiles.active30 },
	] as const;

	return (
		<div className="grid min-w-0 gap-4">
			<div className="grid gap-2">
				<div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
					{stats.map(({ key, value, ...rest }) => (
						<SectionCard
							key={key}
							variant="compact"
							className={key === "total" ? "col-span-2 lg:col-span-1" : undefined}
						>
							<dl
								className="grid content-start gap-2"
								aria-describedby={key === "active7" || key === "active30" ? activityHint : undefined}
							>
								<dt className="type-label text-ink-2">{copy(`admin.users.${key}`)}</dt>
								<dd className="type-display-s wrap-anywhere tabular-nums">
									<bdi>{number(value)}</bdi>
								</dd>
								{"difference" in rest && <dd className="type-metadata text-ink-2">{rest.difference}</dd>}
							</dl>
						</SectionCard>
					))}
				</div>
				<p id={activityHint} className="type-metadata text-ink-2">
					{copy("admin.users.activityHint")}
				</p>
			</div>
			{(data.attention.unconfirmed > 0 || data.attention.inactive > 0) && (
				<SectionCard variant="compact" className="w-fit max-w-full">
					<div className="flex flex-wrap items-center gap-x-6 gap-y-2">
						<SectionCardTitle as="h2">{copy("admin.users.attention")}</SectionCardTitle>
						<dl className="flex flex-wrap items-center gap-x-6 gap-y-2">
							{data.attention.unconfirmed > 0 && (
								<CountRow warn label={copy("admin.users.unconfirmed24")} value={number(data.attention.unconfirmed)} />
							)}
							{data.attention.inactive > 0 && (
								<CountRow warn label={copy("admin.users.inactive30")} value={number(data.attention.inactive)} />
							)}
						</dl>
					</div>
				</SectionCard>
			)}
			<CountrySection
				countries={data.countries}
				total={tiles.total}
				locale={language}
				number={number}
				percent={percent}
				copy={copy}
			/>
			<div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				<WeeklySection weeks={data.weeks} locale={locale} number={number} copy={copy} />
				<Panel title={copy("admin.users.signup")} hint={copy("admin.users.signupHint")}>
					<ol className="grid gap-3">
						{(
							[
								["signedUp", tiles.total, tiles.total],
								["confirmed", data.confirmed, tiles.total],
								["madeCv", product.madeCv, data.confirmed],
							] as const
						).map(([key, value, previous]) => (
							<li key={key} className="grid gap-1">
								<div className="flex items-baseline gap-2 type-label">
									<span>{copy(`admin.users.${key}`)}</span>
									<bdi className="shrink-0 tabular-nums">
										{number(value)} · {percent(value, previous)}
									</bdi>
								</div>
								<Progress aria-hidden="true" max={previous || 1} value={value} />
							</li>
						))}
					</ol>
					<div className="grid gap-2 border-t border-line pt-3">
						{tiles.total - data.confirmed > data.attention.unconfirmed && (
							<dl>
								<CountRow label={copy("admin.users.unconfirmed")} value={number(tiles.total - data.confirmed)} />
							</dl>
						)}
						<p className="flex flex-wrap items-baseline gap-2 type-label" aria-describedby={activityHint}>
							{copy("admin.users.returned")} <bdi className="tabular-nums">{number(data.returned)}</bdi>
						</p>
					</div>
				</Panel>
			</div>
			<div className="grid min-w-0 gap-4 md:grid-cols-3">
				<Breakdown
					title={copy("admin.users.methods")}
					hint={copy("admin.users.methodsHint")}
					number={number}
					rows={[
						[copy("admin.users.google"), data.methods.google],
						[copy("admin.users.credential"), data.methods.credential],
					]}
				/>
				<Breakdown
					title={copy("admin.users.language")}
					number={number}
					rows={[
						[copy("admin.users.arabic"), data.languages.arabic],
						[copy("admin.users.english"), data.languages.english],
						[copy("admin.users.notChosen"), data.languages.unknown],
					]}
				/>
				<Breakdown
					title={copy("admin.users.device")}
					number={number}
					rows={[
						[copy("admin.users.computer"), data.devices.computer],
						[copy("admin.users.phone"), data.devices.phone],
						[copy("admin.users.tablet"), data.devices.tablet],
						[copy("admin.users.unknown"), data.devices.unknown],
					]}
				/>
			</div>
			<div className="grid min-w-0 gap-4 lg:grid-cols-2">
				<SectionCard className="min-w-0 lg:grid-rows-[auto_1fr]">
					<SectionCardTitle as="h2">{copy("admin.users.documents")}</SectionCardTitle>
					<table aria-label={copy("admin.users.documents")} className="w-fit max-w-full text-start type-body">
						<thead>
							<tr className="border-b border-line type-label text-ink-2">
								<th scope="col" className="pe-3 pb-2 text-start">
									{copy("admin.users.item")}
								</th>
								<th scope="col" className="pe-3 pb-2 text-end">
									{copy("admin.users.allTime")}
								</th>
								<th scope="col" className="pb-2 text-end">
									{copy("admin.users.newColumn")}
								</th>
							</tr>
						</thead>
						<tbody>
							{(
								[
									["main", product.main, product.main30],
									["copies", product.copies, product.copies30],
									["letters", product.letters, product.letters30],
									["applications", product.applications, product.applications30],
								] as const
							).map(([key, total, recent]) => (
								<tr key={key} className="border-b border-line last:border-0">
									<th scope="row" className="py-2 pe-3 text-start font-normal">
										{copy(`admin.users.${key}`)}
									</th>
									<td className="pe-3 text-end tabular-nums">
										<bdi>{number(total)}</bdi>
									</td>
									<td className="text-end tabular-nums">
										<bdi>{number(recent)}</bdi>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</SectionCard>
				<div className="grid min-w-0 gap-4">
					<Panel title={copy("admin.users.cvLanguage")}>
						<dl className="flex flex-wrap gap-x-6 gap-y-2">
							<CountRow label={copy("admin.users.arabic")} value={number(product.arabicCv)} />
							<CountRow label={copy("admin.users.english")} value={number(product.englishCv)} />
						</dl>
					</Panel>
					<Breakdown
						title={copy("admin.users.ai")}
						hint={copy("admin.users.last30")}
						number={number}
						rows={(["aiCompleted", "aiFailed", "aiRejected", "aiUsers"] as const).map((key) => [
							copy(`admin.users.${key}`),
							product[key],
						])}
					/>
				</div>
			</div>
		</div>
	);
}

function Panel({ title, hint, children }: { title: string; hint?: string | undefined; children: ReactNode }) {
	return (
		<SectionCard className="min-w-0">
			<header className="grid gap-1">
				<SectionCardTitle as="h2">{title}</SectionCardTitle>
				{hint && <p className="type-metadata text-ink-2">{hint}</p>}
			</header>
			{children}
		</SectionCard>
	);
}

function CountRow({ label, value, warn = false }: { label: string; value: string; warn?: boolean }) {
	return (
		<div className="flex min-w-0 items-baseline gap-2 type-body">
			<dt className="text-ink-2">{label}</dt>
			<dd className="type-label tabular-nums">
				{warn ? (
					<Badge variant="warn">
						<bdi>{value}</bdi>
					</Badge>
				) : (
					<bdi>{value}</bdi>
				)}
			</dd>
		</div>
	);
}

function Breakdown({
	title,
	hint,
	number,
	rows,
}: {
	title: string;
	hint?: string | undefined;
	number: Format;
	rows: ReadonlyArray<readonly [string, number]>;
}) {
	return (
		<Panel title={title} hint={hint}>
			<dl className="grid gap-2">
				{rows.map(([label, count]) => (
					<CountRow key={label} label={label} value={number(count)} />
				))}
			</dl>
		</Panel>
	);
}

function CountrySection({
	countries,
	total,
	locale,
	number,
	percent,
	copy,
}: {
	countries: Insights["countries"];
	total: number;
	locale: string;
	number: Format;
	percent: (value: number, total: number) => string;
	copy: Copy;
}) {
	const map = useMemo(() => buildMap(countries), [countries]);
	const names = new Intl.DisplayNames(locale, { type: "region" });
	const title = copy("admin.users.geography");
	const [selected, setSelected] = useState<string>();
	const active = map.markers.find(({ code }) => code === selected);
	const describe = (code: string, count: number) => `${names.of(code)} · ${number(count)} · ${percent(count, total)}`;
	const unknown = countries.find(({ code }) => !code);
	const known = countries.filter(({ code }) => code);
	const row = ({ code, count }: Insights["countries"][number]) => (
		<tr
			key={code ?? "unknown"}
			className={
				!code
					? "sticky bottom-0 border-t border-line bg-surface"
					: code === selected
						? "bg-accent-soft"
						: "border-b border-line last:border-0"
			}
			onPointerDown={() => setSelected(code ?? undefined)}
			onMouseEnter={() => setSelected(code ?? undefined)}
			onMouseLeave={() => setSelected(undefined)}
		>
			<th scope="row" className="py-1.5 pe-3 text-start font-normal wrap-anywhere">
				{code ? names.of(code) : copy("admin.users.unknown")}
			</th>
			<td className="pe-3 text-end tabular-nums">
				<bdi>{number(count)}</bdi>
			</td>
			<td className="text-end tabular-nums">
				<bdi>{percent(count, total)}</bdi>
			</td>
		</tr>
	);
	return (
		<Panel title={title}>
			<div
				className={
					known.length
						? "grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
						: "flex flex-wrap-reverse items-center gap-4"
				}
			>
				<figure className="grid min-w-0 gap-2">
					{map.markers.length > 0 && (
						<>
							<svg
								direction="ltr"
								role="group"
								aria-label={title}
								viewBox={map.viewBox}
								className="w-full rounded-lg bg-raised"
							>
								<path d={map.land} className="fill-press stroke-line-2" />
								{map.markers.map(({ code, x, y, radius, count }) => (
									<circle
										key={code}
										role="img"
										tabIndex={0}
										aria-label={describe(code, count)}
										onPointerDown={() => setSelected(code)}
										onFocus={() => setSelected(code)}
										onBlur={() => setSelected(undefined)}
										onMouseEnter={() => setSelected(code)}
										onMouseLeave={() => setSelected(undefined)}
										cx={x}
										cy={y}
										r={radius}
										className="fill-accent stroke-surface"
									>
										<title>{describe(code, count)}</title>
									</circle>
								))}
								{active && (
									<circle
										aria-hidden="true"
										pointerEvents="none"
										cx={active.x}
										cy={active.y}
										r={active.radius}
										className="fill-accent stroke-ink stroke-2"
									/>
								)}
							</svg>
							<div role="status" className="type-label">
								{active?.code ? describe(active.code, active.count) : " "}
							</div>
						</>
					)}
					<figcaption className="type-metadata text-ink-2">
						<a href="https://db-ip.com" className="underline">
							{copy("admin.users.mapCredit")}
						</a>
						{" · "}
						<a href="https://creativecommons.org/licenses/by/4.0/" className="underline">
							CC BY 4.0
						</a>
					</figcaption>
				</figure>
				<div className={known.length > 9 ? "max-h-96 min-w-0 overflow-auto" : "min-w-0"}>
					<table aria-label={title} className="mx-auto w-fit max-w-full text-start type-body">
						<thead className="sticky top-0 bg-surface">
							<tr className="border-b border-line type-label text-ink-2">
								<th scope="col" className="pe-3 pb-2 text-start">
									{copy("admin.users.country")}
								</th>
								<th scope="col" className="pe-3 pb-2 text-end">
									{copy("admin.users.title")}
								</th>
								<th scope="col" className="pb-2 text-end">
									{copy("admin.users.share")}
								</th>
							</tr>
						</thead>
						<tbody>
							{known.map(row)}
							{unknown && row(unknown)}
						</tbody>
					</table>
				</div>
			</div>
		</Panel>
	);
}

function WeeklySection({
	weeks,
	locale,
	number,
	copy,
}: {
	weeks: Insights["weeks"];
	locale: string;
	number: Format;
	copy: Copy;
}) {
	const calendar = new Intl.DateTimeFormat(locale, {
		timeZone: "Asia/Riyadh",
		calendar: "gregory",
		numberingSystem: "latn",
		day: "numeric",
		month: "short",
	});
	const weekName = (date: string) => calendar.format(new Date(date));
	const max = Math.max(1, ...weeks.map(({ count }) => count));
	const title = copy("admin.users.weekly");
	return (
		<Panel title={title} hint={copy("admin.users.weeklyHint")}>
			<div aria-hidden="true" className="grid min-w-0 grid-cols-8 gap-1 sm:gap-2">
				{weeks.map(({ date, count }) => (
					<div key={date} className="grid min-w-0 gap-2 text-center" title={weekName(date) + " · " + number(count)}>
						<div className="flex h-48 min-w-0 flex-col justify-end gap-1 border-b border-line">
							<span className="type-metadata text-ink-2 tabular-nums">
								<bdi>{number(count)}</bdi>
							</span>
							<div className="rounded-t-sm bg-accent" style={{ blockSize: `${(count / max) * 75}%` }} />
						</div>
						<time dateTime={date} className="type-metadata text-ink-2 max-sm:whitespace-pre-line">
							{weekName(date).replace(" ", "\n")}
						</time>
					</div>
				))}
			</div>
			<table className="sr-only" aria-label={title}>
				<thead>
					<tr>
						<th scope="col">{copy("admin.users.week")}</th>
						<th scope="col">{copy("admin.users.title")}</th>
					</tr>
				</thead>
				<tbody>
					{weeks.map(({ date, count }) => (
						<tr key={date}>
							<th scope="row">{weekName(date)}</th>
							<td>{number(count)}</td>
						</tr>
					))}
				</tbody>
			</table>
		</Panel>
	);
}
