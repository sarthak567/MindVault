import { AppShell } from "../../src/ui/AppShell";
import { SettingsPanel } from "../../src/components/SettingsPanel";

export default function SettingsPage() {
  return (
    <AppShell>
      <div className="container">
        <SettingsPanel />
      </div>
    </AppShell>
  );
}

