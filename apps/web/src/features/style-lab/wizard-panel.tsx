import type { StylePreferences } from "./choices";
import type { WizardPick } from "./wizard";
import { useLingui } from "@lingui/react";
import { useEffect, useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { SegmentedControl, SegmentedControlItem } from "@reactive-resume/ui/components/segmented-control";
import { choices, settingLabels } from "./choices";
import { panelCopy } from "./panel-copy";
import { applyStylePreferences } from "./preferences";
import { wizardResult, wizardRounds } from "./wizard";

export function StyleWizard({
	initial,
	onPreview,
	onApply,
	onClose,
}: {
	initial: StylePreferences;
	onPreview: (look: StylePreferences | null) => void;
	onApply: (look: StylePreferences) => void;
	onClose: () => void;
}) {
	const { i18n } = useLingui();
	const text = (key: keyof typeof panelCopy) => i18n._(panelCopy[key]);
	const [start] = useState(initial);
	const [picks, setPicks] = useState<WizardPick[]>([]);
	const [show, setShow] = useState<0 | 1>(0);
	const round = wizardRounds[picks.length];
	const current = wizardResult(start, picks);

	useEffect(() => {
		if (!round) return;
		const candidate = wizardResult(start, [...picks, show]);
		onPreview(candidate);
		applyStylePreferences(candidate);
		return () => onPreview(null);
	}, [onPreview, picks, round, show, start]);

	function next(pick: WizardPick) {
		const updated = [...picks, pick];
		setPicks(updated);
		setShow(0);
		if (updated.length === wizardRounds.length) onApply(wizardResult(start, updated));
	}

	const labelOf = (question: (typeof wizardRounds)[number], pick: 0 | 1) => {
		const options = choices[question.setting] as Record<string, (typeof panelCopy)["help"]>;
		return i18n._(options[question.values[pick]] ?? panelCopy.help);
	};
	return (
		<section data-style-lab-wizard aria-label={text("help")}>
			{round ? (
				<>
					<p className="flex items-center gap-2 type-label text-accent-text" role="status">
						<Icon name="arrows-left-right" />
						{text("round")} {picks.length + 1} {text("of")} {wizardRounds.length}
					</p>
					<h3 className="type-section">{i18n._(settingLabels[round.setting])}</h3>
					<p className="type-label text-ink-2">{text("compareHint")}</p>
					<SegmentedControl
						aria-label={i18n._(settingLabels[round.setting])}
						value={String(show)}
						onValueChange={(value) => setShow(value === "1" ? 1 : 0)}
					>
						<SegmentedControlItem value="0">
							<span>
								{text("optionA")} · {labelOf(round, 0)}
							</span>
						</SegmentedControlItem>
						<SegmentedControlItem value="1">
							<span>
								{text("optionB")} · {labelOf(round, 1)}
							</span>
						</SegmentedControlItem>
					</SegmentedControl>
					<Button size="sm" variant="secondary" onClick={() => next(show)}>
						{text("keep")}
					</Button>
					<Button size="sm" variant="quiet" onClick={() => next(null)}>
						{text("skip")}
					</Button>
				</>
			) : (
				<>
					<h3 className="type-section" role="status">
						{text("result")}
					</h3>
					{current === start ? (
						<p className="type-label text-ink-2">{text("noPicks")}</p>
					) : (
						<dl className="grid gap-2">
							{wizardRounds.map((question, index) => {
								const pick = picks[index];
								return pick === 0 || pick === 1 ? (
									<div key={question.setting} className="grid gap-0.5">
										<dt className="type-label">{i18n._(settingLabels[question.setting])}</dt>
										<dd className="type-metadata text-ink-2">{labelOf(question, pick)}</dd>
									</div>
								) : null;
							})}
						</dl>
					)}
					<Button size="sm" variant="secondary" onClick={onClose}>
						{text("done")}
					</Button>
				</>
			)}
		</section>
	);
}
