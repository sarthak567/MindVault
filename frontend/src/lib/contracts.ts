import contractsJson from "../generated/contracts.json";
import { parseAbi } from "viem";

export const contracts = contractsJson as {
  chainId: string;
  contracts: Record<string, { address: `0x${string}` }>;
};

export function isZeroAddress(addr: string) {
  return /^0x0{40}$/i.test(addr);
}

export const VaultRegistryAbi = parseAbi([
  "function getProfile(address user) view returns (bytes32 x25519PublicKey, string settingsCid, bool exists)",
  "function registerPublicKey(bytes32 x25519PublicKey)",
  "function setSettingsCid(string settingsCid)",
  "event PublicKeyRegistered(address indexed user, bytes32 publicKey)",
  "event SettingsCidUpdated(address indexed user, string cid)",
]);

export const TherapistRegistryAbi = parseAbi([
  "function owner() view returns (address)",
  "function setTherapistVerification(address therapist, bool verified)",
  "function isVerifiedTherapist(address therapist) view returns (bool)",
  "event TherapistVerificationUpdated(address indexed therapist, bool verified)",
]);

export const SafetySettingsRegistryAbi = parseAbi([
  "function setSettings(bool revealOnlyIfRiskCritical, bool shareWithTherapistOnly, address[] verifiedTherapists)",
  "function getSettings(address user) view returns (bool revealOnlyIfRiskCritical, bool shareWithTherapistOnly, bool exists)",
  "function getTherapistAllowlist(address user) view returns (address[])",
  "function isTherapistAllowed(address user, address therapist) view returns (bool)",
  "event SafetySettingsUpdated(address indexed user, bool revealOnlyIfRiskCritical, bool shareWithTherapistOnly, uint256 therapistCount)",
]);

export const TherapistDisclosureBoardAbi = parseAbi([
  "function shareDisclosure(address therapist, uint8 riskScore, bool crisis, bytes encryptedPayload) returns (uint256 disclosureId)",
  "function getDisclosure(uint256 disclosureId) view returns ((address user, address therapist, uint64 timestamp, uint8 riskScore, bool crisis, bytes encryptedPayload))",
  "function getUserDisclosureIds(address user) view returns (uint256[])",
  "function getTherapistDisclosureIds(address therapist) view returns (uint256[])",
  "event DisclosureShared(uint256 indexed disclosureId, address indexed user, address indexed therapist, uint8 riskScore, bool crisis)",
]);

export const MessageStoreAbi = parseAbi([
  "function appendMessage(uint64 circleId, bytes ciphertext) returns (uint256 messageId)",
  "function getMessage(uint256 messageId) view returns (address sender, uint64 timestamp, uint64 circleId, bytes ciphertext)",
  "function messageCount() view returns (uint256)",
  "function getVaultMessageIds(address user, uint256 start, uint256 count) view returns (uint256[])",
  "function getCircleMessageIds(uint64 circleId, uint256 start, uint256 count) view returns (uint256[])",
  "event MessageAppended(uint256 indexed messageId, address indexed sender, uint64 indexed circleId, uint64 timestamp)",
]);

export const InsightStoreAbi = parseAbi([
  "function appendInsight(bytes ciphertext) returns (uint256 insightId)",
  "function getInsight(uint256 insightId) view returns (address user, uint64 timestamp, bytes ciphertext)",
  "function getUserInsightIds(address user, uint256 start, uint256 count) view returns (uint256[])",
  "function insightCount() view returns (uint256)",
  "event InsightAppended(uint256 indexed insightId, address indexed user, uint64 timestamp)",
]);

const encryptedInputTuple = [
  { name: "ctHash", type: "uint256" },
  { name: "securityZone", type: "uint8" },
  { name: "utype", type: "uint8" },
  { name: "signature", type: "bytes" },
] as const;

export const ConfidentialInsightsAbi = [
  {
    type: "function",
    name: "saveSnapshot",
    stateMutability: "nonpayable",
    inputs: [
      { name: "moodScore", type: "tuple", components: encryptedInputTuple },
      { name: "riskScore", type: "tuple", components: encryptedInputTuple },
      { name: "triggerMask", type: "tuple", components: encryptedInputTuple },
      { name: "crisisFlag", type: "tuple", components: encryptedInputTuple },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "getSnapshotMeta",
    stateMutability: "view",
    inputs: [{ name: "user", type: "address" }],
    outputs: [
      { name: "createdAt", type: "uint64" },
      { name: "exists", type: "bool" },
    ],
  },
  {
    type: "function",
    name: "getMoodScore",
    stateMutability: "view",
    inputs: [{ name: "user", type: "address" }],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getRiskScore",
    stateMutability: "view",
    inputs: [{ name: "user", type: "address" }],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getTriggerMask",
    stateMutability: "view",
    inputs: [{ name: "user", type: "address" }],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getCrisisFlag",
    stateMutability: "view",
    inputs: [{ name: "user", type: "address" }],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "event",
    name: "SnapshotSaved",
    inputs: [
      { name: "user", type: "address", indexed: true },
      { name: "createdAt", type: "uint64", indexed: false },
    ],
    anonymous: false,
  },
] as const;

export const CircleManagerAbi = parseAbi([
  "function nextCircleId() view returns (uint64)",
  "function createCircle(string name, bytes creatorKeyEnvelope) returns (uint64 circleId)",
  "function registerInvite(uint64 circleId, address invitee, bytes32 memberKeyEnvelopeHash)",
  "function joinCircle(uint64 circleId, bytes memberKeyEnvelope)",
  "function getCircle(uint64 circleId) view returns (address creator, string name, bool exists)",
  "function isCircleMember(uint64 circleId, address member) view returns (bool)",
  "function getInviteHash(uint64 circleId, address invitee) view returns (bytes32)",
  "function getKeyEnvelope(uint64 circleId, address member) view returns (bytes)",
  "function getMemberPublicKey(address member) view returns (bytes32)",
  "event CircleCreated(uint64 indexed circleId, address indexed creator, string name)",
  "event CircleInviteRegistered(uint64 indexed circleId, address indexed invitee, bytes32 envelopeHash)",
  "event CircleJoined(uint64 indexed circleId, address indexed member)",
  "event CircleKeyEnvelopeSet(uint64 indexed circleId, address indexed member, bytes envelope)",
]);

export const FundingEscrowAbi = parseAbi([
  "function requestFunding(address therapist, uint256 amountWei, bytes encryptedPayload) returns (uint256 requestId)",
  "function fulfillFunding(uint256 requestId) payable",
  "function getRequest(uint256 requestId) view returns (address requester, address therapist, uint256 amountWei, bytes encryptedPayload, bool fulfilled)",
  "function requestCount() view returns (uint256)",
  "event FundingRequested(uint256 indexed requestId, address indexed requester, address indexed therapist, uint256 amountWei)",
  "event FundingFulfilled(uint256 indexed requestId, address indexed sponsor)",
]);

export const RecoveryBadgeAbi = parseAbi([
  "function mint() returns (uint256 tokenId)",
  "function ownerOf(uint256 tokenId) view returns (address)",
]);

