const { expect } = require("chai");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");
const hre = require("hardhat");
const { Encryptable, FheTypes } = require("@cofhe/sdk");

const TASK_COFHE_MOCKS_DEPLOY = "task:cofhe-mocks:deploy";

describe("ConfidentialInsights", function () {
  async function deployFixture() {
    await hre.run(TASK_COFHE_MOCKS_DEPLOY);

    const [owner] = await hre.ethers.getSigners();
    const ConfidentialInsights = await hre.ethers.getContractFactory("ConfidentialInsights");
    const store = await ConfidentialInsights.connect(owner).deploy();
    await store.waitForDeployment();

    const client = await hre.cofhe.createClientWithBatteries(owner);
    await client.permits.createSelf({
      issuer: owner.address,
      name: "MindVault Insights Permit",
    });

    return { owner, store, client };
  }

  it("stores and decrypts an encrypted insight snapshot", async function () {
    const { owner, store, client } = await loadFixture(deployFixture);

    const encrypted = await client
      .encryptInputs([
        Encryptable.uint8(72n),
        Encryptable.uint8(28n),
        Encryptable.uint8(0b10101n),
        Encryptable.bool(true),
      ])
      .execute();

    await store.connect(owner).saveSnapshot(...encrypted);

    const meta = await store.getSnapshotMeta(owner.address);
    expect(meta[1]).to.equal(true);

    const moodHash = await store.getMoodScore(owner.address);
    const riskHash = await store.getRiskScore(owner.address);
    const triggerMaskHash = await store.getTriggerMask(owner.address);
    const crisisHash = await store.getCrisisFlag(owner.address);

    const mood = await client.decryptForView(moodHash, FheTypes.Uint8).withPermit().execute();
    const risk = await client.decryptForView(riskHash, FheTypes.Uint8).withPermit().execute();
    const triggerMask = await client.decryptForView(triggerMaskHash, FheTypes.Uint8).withPermit().execute();
    const crisis = await client.decryptForView(crisisHash, FheTypes.Bool).withPermit().execute();

    expect(mood).to.equal(72n);
    expect(risk).to.equal(28n);
    expect(triggerMask).to.equal(21n);
    expect(crisis).to.equal(true);
  });
});
