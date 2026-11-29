import { redirect } from "next/navigation";
import { isIntroducerDeployment } from "../../lib/introducerRestrictedActions.server.js";
import LegacyPresentationSupport from "../../components/LegacyPresentationSupport.js";

// The isolated introducer deployment always uses the interactive fictional
// recommendation showcase. Server redirect also repairs existing bookmarks
// and dashboard links to the old /presentation-support URL.
export default function PresentationSupportPage() {
  if (isIntroducerDeployment(process.env)) {
    redirect("/demo/interventions");
  }

  return <LegacyPresentationSupport />;
}
