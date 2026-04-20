const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("MindVault contracts", function () {
  it("appends and reads encrypted messages", async function () {
    const VaultRegistry = await ethers.getContractFactory("VaultRegistry");
    const registry = await VaultRegistry.deploy();
    await registry.waitForDeployment();

    const CircleManager = await ethers.getContractFactory("CircleManager");
    const circles = await CircleManager.deploy(await registry.getAddress());
    await circles.waitForDeployment();

    const MessageStore = await ethers.getContractFactory("MessageStore");
    const store = await MessageStore.deploy(await circles.getAddress());
    await store.waitForDeployment();

    const ciphertext = ethers.getBytes("0x11223344");
    const tx = await store.appendMessage(0, ciphertext);
    const receipt = await tx.wait();
    expect(receipt?.status).to.equal(1);

    const count = await store.messageCount();
    expect(count).to.equal(1);
    const msg0 = await store.getMessage(0);
    expect(msg0.circleId).to.equal(0);
    expect(msg0.ciphertext).to.equal("0x11223344");

    const ids = await store.getVaultMessageIds(receipt.from, 0, 10);
    expect(ids.map((x) => x.toString())).to.deep.equal(["0"]);
  });

  it("blocks non-members from posting into circles", async function () {
    const [creator, outsider] = await ethers.getSigners();

    const VaultRegistry = await ethers.getContractFactory("VaultRegistry");
    const registry = await VaultRegistry.deploy();
    await registry.waitForDeployment();

    const CircleManager = await ethers.getContractFactory("CircleManager");
    const circles = await CircleManager.deploy(await registry.getAddress());
    await circles.waitForDeployment();

    await (await circles.connect(creator).createCircle("Protected Circle", "0xaa")).wait();

    const MessageStore = await ethers.getContractFactory("MessageStore");
    const store = await MessageStore.deploy(await circles.getAddress());
    await store.waitForDeployment();

    await expect(
      store.connect(outsider).appendMessage(1, ethers.getBytes("0x1234"))
    ).to.be.revertedWith("not circle member");
  });

  it("creates circles and stores key envelopes", async function () {
    const [creator, member] = await ethers.getSigners();

    const VaultRegistry = await ethers.getContractFactory("VaultRegistry");
    const registry = await VaultRegistry.deploy();
    await registry.waitForDeployment();

    await registry.connect(creator).registerPublicKey(ethers.zeroPadBytes("0x01", 32));
    await registry.connect(member).registerPublicKey(ethers.zeroPadBytes("0x02", 32));

    const CircleManager = await ethers.getContractFactory("CircleManager");
    const circles = await CircleManager.deploy(await registry.getAddress());
    await circles.waitForDeployment();

    const envCreator = ethers.getBytes("0xaa");
    await (await circles.connect(creator).createCircle("Student Stress Circle", envCreator)).wait();

    expect(await circles.isCircleMember(1, creator.address)).to.equal(true);
    expect(await circles.getKeyEnvelope(1, creator.address)).to.equal("0xaa");

    const envMember = ethers.getBytes("0xbbcc");
    await (await circles.connect(creator).registerInvite(1, member.address, ethers.keccak256(envMember))).wait();
    await (await circles.connect(member).joinCircle(1, envMember)).wait();
    expect(await circles.isCircleMember(1, member.address)).to.equal(true);
    expect(await circles.getKeyEnvelope(1, member.address)).to.equal("0xbbcc");
  });

  it("requires a creator-issued invite to join a circle", async function () {
    const [creator, member] = await ethers.getSigners();

    const VaultRegistry = await ethers.getContractFactory("VaultRegistry");
    const registry = await VaultRegistry.deploy();
    await registry.waitForDeployment();

    const CircleManager = await ethers.getContractFactory("CircleManager");
    const circles = await CircleManager.deploy(await registry.getAddress());
    await circles.waitForDeployment();

    await (await circles.connect(creator).createCircle("Private Circle", "0xaa")).wait();

    await expect(
      circles.connect(member).joinCircle(1, "0xbb")
    ).to.be.revertedWith("invite required");

    await (await circles.connect(creator).registerInvite(1, member.address, ethers.keccak256("0xbb"))).wait();

    await expect(
      circles.connect(member).joinCircle(1, "0xcc")
    ).to.be.revertedWith("invalid invite envelope");
  });

  it("stores verified therapist settings and encrypted disclosures", async function () {
    const [owner, user, therapist, backupTherapist] = await ethers.getSigners();

    const TherapistRegistry = await ethers.getContractFactory("TherapistRegistry");
    const therapistRegistry = await TherapistRegistry.deploy(owner.address);
    await therapistRegistry.waitForDeployment();
    await (await therapistRegistry.connect(owner).setTherapistVerification(therapist.address, true)).wait();
    await (await therapistRegistry.connect(owner).setTherapistVerification(backupTherapist.address, true)).wait();

    const SafetySettingsRegistry = await ethers.getContractFactory("SafetySettingsRegistry");
    const safetySettings = await SafetySettingsRegistry.deploy(await therapistRegistry.getAddress());
    await safetySettings.waitForDeployment();

    await (
      await safetySettings
        .connect(user)
        .setSettings(true, true, [therapist.address])
    ).wait();

    const saved = await safetySettings.getSettings(user.address);
    expect(saved.revealOnlyIfRiskCritical).to.equal(true);
    expect(saved.shareWithTherapistOnly).to.equal(true);
    expect(await safetySettings.isTherapistAllowed(user.address, therapist.address)).to.equal(true);

    const TherapistDisclosureBoard = await ethers.getContractFactory("TherapistDisclosureBoard");
    const board = await TherapistDisclosureBoard.deploy(
      await therapistRegistry.getAddress(),
      await safetySettings.getAddress()
    );
    await board.waitForDeployment();

    await (
      await board
        .connect(user)
        .shareDisclosure(therapist.address, 88, true, "0xdeadbeef")
    ).wait();

    const ids = await board.getUserDisclosureIds(user.address);
    expect(ids.map((x) => x.toString())).to.deep.equal(["0"]);

    const disclosure = await board.getDisclosure(0);
    expect(disclosure.therapist).to.equal(therapist.address);
    expect(disclosure.riskScore).to.equal(88);
    expect(disclosure.crisis).to.equal(true);
    expect(disclosure.encryptedPayload).to.equal("0xdeadbeef");

    await expect(
      board.connect(user).shareDisclosure(backupTherapist.address, 88, true, "0xbeef")
    ).to.be.revertedWith("therapist not allowed");

    await (
      await safetySettings
        .connect(user)
        .setSettings(true, false, [])
    ).wait();

    await expect(
      board.connect(user).shareDisclosure(backupTherapist.address, 55, false, "0xbeef")
    ).to.be.revertedWith("critical risk only");

    await (
      await board
        .connect(user)
        .shareDisclosure(backupTherapist.address, 80, false, "0xbeef")
    ).wait();
  });

  it("stores encrypted insight snapshots", async function () {
    const InsightStore = await ethers.getContractFactory("InsightStore");
    const store = await InsightStore.deploy();
    await store.waitForDeployment();

    const payload = ethers.getBytes("0x9999");
    await (await store.appendInsight(payload)).wait();
    expect(await store.insightCount()).to.equal(1);

    const ids = await store.getUserInsightIds((await ethers.getSigners())[0].address, 0, 10);
    expect(ids.map((x) => x.toString())).to.deep.equal(["0"]);
    const snap = await store.getInsight(0);
    expect(snap.ciphertext).to.equal("0x9999");
  });

  it("requests and fulfills funding via escrow", async function () {
    const [requester, therapist, sponsor] = await ethers.getSigners();

    const FundingEscrow = await ethers.getContractFactory("FundingEscrow");
    const escrow = await FundingEscrow.deploy();
    await escrow.waitForDeployment();

    const amountWei = ethers.parseEther("0.001");
    const payload = ethers.getBytes("0xdeadbeef");
    await (await escrow.connect(requester).requestFunding(therapist.address, amountWei, payload)).wait();
    expect(await escrow.requestCount()).to.equal(1);

    const before = await ethers.provider.getBalance(therapist.address);
    await (await escrow.connect(sponsor).fulfillFunding(0, { value: amountWei })).wait();
    const after = await ethers.provider.getBalance(therapist.address);
    expect(after - before).to.equal(amountWei);
  });

  it("mints soulbound recovery badge", async function () {
    const [user] = await ethers.getSigners();
    const RecoveryBadge = await ethers.getContractFactory("RecoveryBadge");
    const badge = await RecoveryBadge.deploy();
    await badge.waitForDeployment();

    await (await badge.connect(user).mint()).wait();
    expect(await badge.ownerOf(1)).to.equal(user.address);
    await expect(
      badge.connect(user).transferFrom(user.address, ethers.ZeroAddress, 1)
    ).to.be.reverted;
  });
});

