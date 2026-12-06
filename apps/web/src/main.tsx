import { styleLab } from "./features/style-lab/load";
import { lookFragmentPrefix, readStoredStylePreferences } from "./features/style-lab/storage";
import { followReducedMotion } from "./libs/motion";
import { startApplication } from "./startup";
import "./index.css";

const rootElement = document.getElementById("app");
if (!rootElement) throw new Error("Root element not found");
followReducedMotion();
if (styleLab && (readStoredStylePreferences() || window.location.hash.startsWith(lookFragmentPrefix))) {
	try {
		await import("./features/style-lab/entry");
	} catch {
		// An unavailable preview must not prevent the app from starting.
	}
}
await startApplication(rootElement);
