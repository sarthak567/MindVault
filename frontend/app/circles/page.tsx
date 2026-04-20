import { AppShell } from "../../src/ui/AppShell";
import { CirclesPanel } from "../../src/components/CirclesPanel";

export default function CirclesPage() {
  return (
    <AppShell>
      <div className="container">
        <CirclesPanel />
      </div>
    </AppShell>
  );
}

