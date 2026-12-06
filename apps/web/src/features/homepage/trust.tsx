import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { SectionCard } from "@reactive-resume/ui/components/section-card";
import { reveal } from "./reveal";
import { useUiLocale } from "@/features/locale/provider";
import { usePublicCopy } from "@/features/public-copy";

const points = ["review", "private", "export", "delete"] as const;

/** The privacy band keeps data rights and their supporting details together. */
export function TrustBand() {
	const copy = usePublicCopy();
	const { locale } = useUiLocale();
	return (
		<section
			id="privacy"
			tabIndex={-1}
			aria-labelledby="trust-title"
			className="sadu-surface bg-accent-soft landing-section text-ink outline-none"
		>
			<div className="landing-container grid items-start gap-12 lg:grid-cols-2 lg:gap-20">
				<div className="grid max-w-xl content-start justify-items-start gap-4">
					<span className="grid size-12 place-items-center rounded-2xl bg-surface text-accent-text">
						<Icon name="shield" />
					</span>
					<h2 id="trust-title" className="type-title text-balance lg:type-display">
						{copy("landing.trust.title")}
					</h2>
					<p className="type-section font-normal text-ink-2">{copy("landing.trust.body")}</p>
					<Link
						to="/privacy-and-terms"
						search={{ locale, tab: "privacy" }}
						className={buttonVariants({ variant: "link", size: "link-touch" })}
					>
						{copy("legal.page.title")}
						<Icon name="arrow-right" />
					</Link>
				</div>
				<ul className="grid gap-3">
					{points.map((point, index) => (
						<li key={point} {...reveal(index)}>
							<SectionCard className="flex items-center type-section">
								<Icon name="check-circle" className="shrink-0 text-accent-text" />
								{copy(`landing.trust.${point}`)}
							</SectionCard>
						</li>
					))}
				</ul>
			</div>
		</section>
	);
}
