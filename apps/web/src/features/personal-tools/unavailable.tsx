import { Trans } from "@lingui/react/macro";
import { useLocation } from "@tanstack/react-router";
import { deferredRoute, isFeatureAvailable } from "@reactive-resume/schema/personal-tools";
import { NotFoundScreen, RouteRecovery } from "@/components/layout/not-found-screen";

export function FeatureUnavailable() {
	return (
		<RouteRecovery title={<Trans>Not available</Trans>} description={<Trans>This feature is not available.</Trans>} />
	);
}

/** Unknown URLs retain their missing-page recovery; only withheld routes use the feature notice. */
export function DeferredRouteNotFound() {
	const { pathname } = useLocation();
	const feature = deferredRoute(pathname);
	return feature && !isFeatureAvailable(feature) ? <FeatureUnavailable /> : <NotFoundScreen />;
}
