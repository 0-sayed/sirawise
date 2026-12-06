import { isFeatureAvailable } from "@reactive-resume/schema/personal-tools";
import { ApiKeysSection } from "./api-keys";
import { ConnectedAppsSection } from "./connected-apps";
import { McpSection } from "./mcp";
import { ProvidersSection } from "./providers";
import { WebAccessSection } from "./web-access";

/** Providers and API keys together: both connect outside tools. */
export function AiDeveloperSettings() {
	if (!isFeatureAvailable("byok")) return null;
	return (
		<>
			<ProvidersSection />
			{isFeatureAvailable("integrations") && <WebAccessSection />}
			{isFeatureAvailable("userApi") && (
				<>
					<ApiKeysSection />
					<ConnectedAppsSection />
					<McpSection />
				</>
			)}
		</>
	);
}
