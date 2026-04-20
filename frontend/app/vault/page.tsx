import { AppShell } from "../../src/ui/AppShell";
import { VaultChat } from "../../src/components/VaultChat";

export default function VaultPage() {
  return (
    <AppShell>
      <div className="container">
        <VaultChat />
      </div>
    </AppShell>
  );
}

