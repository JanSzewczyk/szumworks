import { FlowsView } from "../components/flows-view";
import { useFlows } from "../queries/use-flows";

export function FlowsPage() {
  return <FlowsView flows={useFlows()} />;
}
