import type { StylePreferences } from "./choices";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { IconButton } from "@reactive-resume/ui/components/icon-button";
import { Input } from "@reactive-resume/ui/components/input";
import { SectionCard } from "@reactive-resume/ui/components/section-card";
import { accentPalette } from "./accent";
import { rangeKeys, settingKeys } from "./choices";
import { Swatch } from "./color-controls";
import { accentSwatches, neutralColors, palettes, secondaryColors } from "./palettes";
import { lookLimit, lookNameLimit, readSavedLooks, storeSavedLooks } from "./saved-looks";
import { StyleSpecimen } from "./specimen";
import { useConfirm } from "@/hooks/use-confirm";

type LooksPanelProps = {
	preferences: StylePreferences;
	dark: boolean;
	apply: (preferences: StylePreferences) => void;
	copyLook: (preferences: StylePreferences) => void;
};

const lookKeys = [...settingKeys, ...rangeKeys, "customAccent", "customSecondary"] as const;
const sameLook = (current: StylePreferences, saved: StylePreferences) =>
	lookKeys.every((key) => current[key] === saved[key]);

function LookColors({ look, dark }: { look: StylePreferences; dark: boolean }) {
	const mode = dark ? 1 : 0;
	const palette = look.palette === "preset" ? undefined : palettes[look.palette];
	const neutral = look.neutralTone === "preset" ? palette?.neutral : look.neutralTone;
	const accent =
		look.customAccent ?? (look.accent === "preset" ? palette?.accent[mode] : accentSwatches[look.accent][mode]);
	const secondary =
		look.customSecondary ??
		(look.secondaryAccent === "preset"
			? palette?.secondary[mode]
			: look.secondaryAccent === "none"
				? undefined
				: secondaryColors[look.secondaryAccent][mode]);
	return (
		<span className="flex items-center gap-1" aria-hidden="true">
			<Swatch color={accent ? accentPalette(accent, dark).accent : "var(--accent)"} />
			<Swatch color={secondary ? accentPalette(secondary, dark).accent : "var(--accent-soft)"} />
			<Swatch color={neutral ? neutralColors(neutral, dark)[0] : "var(--bg)"} />
		</span>
	);
}

export function LooksPanel({ preferences, dark, apply, copyLook }: LooksPanelProps) {
	const { t } = useLingui();
	const confirm = useConfirm();
	const [looks, setLooks] = useState(readSavedLooks);
	const [name, setName] = useState("");
	const [selected, setSelected] = useState("");
	const [status, setStatus] = useState("");
	const failure = t({ message: "This browser could not store your looks.", context: "styleLab" });
	const matching = looks.filter((look) => sameLook(preferences, look.preferences));
	const current = matching.find((look) => look.name === selected) ?? matching[0];

	function save() {
		const trimmed = name.trim();
		if (!trimmed || looks.length >= lookLimit) return;
		if (looks.some((look) => look.name === trimmed))
			return setStatus(t({ message: "Choose a different name for this look.", context: "styleLab" }));
		const next = [...looks, { name: trimmed, preferences }];
		if (!storeSavedLooks(next)) return setStatus(failure);
		setLooks(next);
		setSelected(trimmed);
		setName("");
		setStatus(t({ message: "Look saved.", context: "styleLab" }));
	}

	async function remove(lookName: string) {
		const approved = await confirm(t({ message: `Delete “${lookName}”?`, context: "styleLab.gallery" }), {
			confirmText: t({ message: "Delete", context: "styleLab.gallery" }),
			variant: "danger",
		});
		if (!approved) return;
		const next = looks.filter((look) => look.name !== lookName);
		if (!storeSavedLooks(next)) return setStatus(failure);
		setLooks(next);
		setStatus(t({ message: "Look removed.", context: "styleLab" }));
	}

	return (
		<div className="grid gap-4">
			<form
				className="flex flex-wrap items-end gap-2"
				onSubmit={(event) => {
					event.preventDefault();
					save();
				}}
			>
				<label className="grid min-w-0 flex-1 gap-1 type-label">
					{t({ message: "Look name", context: "styleLab" })}
					<Input
						autoComplete="off"
						dir="auto"
						maxLength={lookNameLimit}
						value={name}
						onChange={(event) => setName(event.currentTarget.value)}
					/>
				</label>
				<Button type="submit" disabled={!name.trim() || looks.length >= lookLimit}>
					{t({ message: "Save current look", context: "styleLab.gallery" })}
				</Button>
			</form>
			{looks.length >= lookLimit && (
				<p className="type-metadata">
					{t({ message: "Five looks saved. Remove one to save another.", context: "styleLab" })}
				</p>
			)}
			{looks.length > 0 && (
				<ul data-style-lab-saved-grid>
					{looks.map((look) => {
						const night = look.preferences.appearance === "preset" ? dark : look.preferences.appearance === "dark";
						return (
							<li key={look.name} className="grid">
								<SectionCard
									as="article"
									variant="compact"
									data-style-lab-saved-current={current === look || undefined}
								>
									<button
										type="button"
										className="grid min-w-0 gap-2 rounded-md text-start"
										aria-pressed={current === look}
										onClick={() => {
											setSelected(look.name);
											apply(look.preferences);
										}}
									>
										<span data-lab-saved-thumbnail>
											<StyleSpecimen
												name="preset"
												value={look.preferences.preset}
												look={look.preferences}
												dark={night}
											/>
										</span>
										<span className="type-label font-semibold wrap-anywhere" dir="auto">
											{look.name}
										</span>
									</button>
									<div className="flex flex-wrap items-center justify-between gap-1">
										<LookColors look={look.preferences} dark={night} />
										<div className="flex items-center gap-1">
											<IconButton
												icon="copy"
												size="icon-sm"
												variant="quiet"
												label={t({ message: "Copy", context: "styleLab" })}
												onClick={() => copyLook(look.preferences)}
											/>
											<IconButton
												icon="trash"
												size="icon-sm"
												variant="quiet"
												label={t({ message: "Delete", context: "styleLab.gallery" })}
												onClick={() => void remove(look.name)}
											/>
										</div>
									</div>
								</SectionCard>
							</li>
						);
					})}
				</ul>
			)}
			{status && (
				<p role="status" className="type-metadata">
					{status}
				</p>
			)}
		</div>
	);
}
