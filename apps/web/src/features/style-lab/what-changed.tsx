import type { LabSetting, StylePreferences } from "./choices";
import { useLingui } from "@lingui/react/macro";
import { useRef } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { currentDifferences } from "./style-differences";
import { StyleValueSummary } from "./style-summary";

export function WhatChanged({
	preferences,
	onReset,
}: {
	preferences: StylePreferences;
	onReset: (name: LabSetting) => void;
}) {
	const { t, i18n } = useLingui();
	const changes = currentDifferences(preferences);
	const summary = useRef<HTMLDivElement>(null);
	return (
		<div ref={summary} tabIndex={-1}>
			{changes.length ? (
				<ul className="divide-y divide-line">
					{changes.map(({ name, label, value }) => {
						const title = i18n._(label);
						return (
							<li key={name} className="flex items-center justify-between gap-2 py-1">
								<div className="min-w-0">
									<p className="type-label">{title}</p>
									<p className="type-metadata text-ink-2">
										<StyleValueSummary name={name} value={value} look={preferences} />
									</p>
								</div>
								<Button
									size="sm"
									variant="quiet"
									aria-label={t({ message: `Reset ${title}`, context: "styleLab" })}
									onClick={() => {
										summary.current?.focus();
										onReset(name);
									}}
								>
									{t({ message: "Reset", context: "styleLab" })}
								</Button>
							</li>
						);
					})}
				</ul>
			) : (
				<p className="type-metadata text-ink-2">{t({ message: "Your look matches Current.", context: "styleLab" })}</p>
			)}
		</div>
	);
}
