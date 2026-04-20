import { ethers } from "hardhat";
import fs from "node:fs";
import path from "node:path";

async function main() {
  const [deployer] = await ethers.getSigners();

  const VaultRegistry = await ethers.getContractFactory("VaultRegistry");
  const vaultRegistry = await VaultRegistry.deploy();
  await vaultRegistry.waitForDeployment();

  const TherapistRegistry = await ethers.getContractFactory("TherapistRegistry");
  const therapistRegistry = await TherapistRegistry.deploy(deployer.address);
  await therapistRegistry.waitForDeployment();

  const SafetySettingsRegistry = await ethers.getContractFactory("SafetySettingsRegistry");
  const safetySettingsRegistry = await SafetySettingsRegistry.deploy(await therapistRegistry.getAddress());
  await safetySettingsRegistry.waitForDeployment();

  const TherapistDisclosureBoard = await ethers.getContractFactory("TherapistDisclosureBoard");
  const therapistDisclosureBoard = await TherapistDisclosureBoard.deploy(
    await therapistRegistry.getAddress(),
    await safetySettingsRegistry.getAddress()
  );
  await therapistDisclosureBoard.waitForDeployment();

  const CircleManager = await ethers.getContractFactory("CircleManager");
  const circleManager = await CircleManager.deploy(await vaultRegistry.getAddress());
  await circleManager.waitForDeployment();

  const ConfidentialInsights = await ethers.getContractFactory("ConfidentialInsights");
  const confidentialInsights = await ConfidentialInsights.deploy();
  await confidentialInsights.waitForDeployment();

  const MessageStore = await ethers.getContractFactory("MessageStore");
  const messageStore = await MessageStore.deploy(await circleManager.getAddress());
  await messageStore.waitForDeployment();

  const InsightStore = await ethers.getContractFactory("InsightStore");
  const insightStore = await InsightStore.deploy();
  await insightStore.waitForDeployment();

  const FundingEscrow = await ethers.getContractFactory("FundingEscrow");
  const fundingEscrow = await FundingEscrow.deploy();
  await fundingEscrow.waitForDeployment();

  const RecoveryBadge = await ethers.getContractFactory("RecoveryBadge");
  const recoveryBadge = await RecoveryBadge.deploy();
  await recoveryBadge.waitForDeployment();

  const out = {
    chainId: (await deployer.provider!.getNetwork()).chainId.toString(),
    contracts: {
      VaultRegistry: { address: await vaultRegistry.getAddress() },
      TherapistRegistry: { address: await therapistRegistry.getAddress() },
      SafetySettingsRegistry: { address: await safetySettingsRegistry.getAddress() },
      TherapistDisclosureBoard: { address: await therapistDisclosureBoard.getAddress() },
      MessageStore: { address: await messageStore.getAddress() },
      InsightStore: { address: await insightStore.getAddress() },
      ConfidentialInsights: { address: await confidentialInsights.getAddress() },
      CircleManager: { address: await circleManager.getAddress() },
      FundingEscrow: { address: await fundingEscrow.getAddress() },
      RecoveryBadge: { address: await recoveryBadge.getAddress() },
    },
  };

  const frontendOutPath = path.join(
    process.cwd(),
    "..",
    "frontend",
    "src",
    "generated"
  );
  fs.mkdirSync(frontendOutPath, { recursive: true });
  fs.writeFileSync(
    path.join(frontendOutPath, "contracts.json"),
    JSON.stringify(out, null, 2),
    "utf-8"
  );

  console.log("Deployer:", deployer.address);
  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

