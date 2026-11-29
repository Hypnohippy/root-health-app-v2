import { notFound } from "next/navigation";
import { isIntroducerDeployment } from "../../../lib/introducerRestrictedActions.server.js";
import IntroducerInterventionShowcase from "../../../components/IntroducerInterventionShowcase.js";

// No employee records, membership data, private grants or service credentials
// are used here. On the customer project this route is intentionally absent.
export default function PublicInterventionDemo() {
  if (!isIntroducerDeployment(process.env)) notFound();
  return <IntroducerInterventionShowcase />;
}
