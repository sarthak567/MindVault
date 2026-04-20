import { AppShell } from "../../src/ui/AppShell";
import { VaultInsights } from "../../src/components/VaultInsights";

export default function InsightsPage() {
  return (
    <AppShell>
      <div className="container">
        <VaultInsights />
      </div>
    </AppShell>
  );
}

