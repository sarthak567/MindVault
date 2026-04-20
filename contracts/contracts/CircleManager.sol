// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { VaultRegistry } from "./VaultRegistry.sol";

contract CircleManager {
    struct Circle {
        address creator;
        string name;
        bool exists;
    }

    VaultRegistry public immutable registry;
    uint64 public nextCircleId = 1;

    mapping(uint64 => Circle) private circles;
    mapping(uint64 => mapping(address => bool)) private isMember;
    mapping(uint64 => mapping(address => bytes)) private keyEnvelope; // sealed box of circle key for user
    mapping(uint64 => mapping(address => bytes32)) private inviteHash;

    event CircleCreated(uint64 indexed circleId, address indexed creator, string name);
    event CircleJoined(uint64 indexed circleId, address indexed member);
    event CircleKeyEnvelopeSet(uint64 indexed circleId, address indexed member, bytes envelope);
    event CircleInviteRegistered(uint64 indexed circleId, address indexed invitee, bytes32 envelopeHash);

    constructor(address vaultRegistry) {
        registry = VaultRegistry(vaultRegistry);
    }

    function getCircle(uint64 circleId) external view returns (Circle memory) {
        return circles[circleId];
    }

    function getKeyEnvelope(uint64 circleId, address member) external view returns (bytes memory) {
        return keyEnvelope[circleId][member];
    }

    function getInviteHash(uint64 circleId, address invitee) external view returns (bytes32) {
        return inviteHash[circleId][invitee];
    }

    function createCircle(string calldata name, bytes calldata creatorKeyEnvelope) external returns (uint64 circleId) {
        circleId = nextCircleId++;
        circles[circleId] = Circle({ creator: msg.sender, name: name, exists: true });
        isMember[circleId][msg.sender] = true;
        keyEnvelope[circleId][msg.sender] = creatorKeyEnvelope;
        emit CircleCreated(circleId, msg.sender, name);
        emit CircleJoined(circleId, msg.sender);
        emit CircleKeyEnvelopeSet(circleId, msg.sender, creatorKeyEnvelope);
    }

    function registerInvite(uint64 circleId, address invitee, bytes32 memberKeyEnvelopeHash) external {
        Circle memory c = circles[circleId];
        require(c.exists, "circle not found");
        require(msg.sender == c.creator, "only creator");
        require(invitee != address(0), "invitee required");
        require(memberKeyEnvelopeHash != bytes32(0), "invite hash required");

        inviteHash[circleId][invitee] = memberKeyEnvelopeHash;
        emit CircleInviteRegistered(circleId, invitee, memberKeyEnvelopeHash);
    }

    function joinCircle(uint64 circleId, bytes calldata memberKeyEnvelope) external {
        Circle memory c = circles[circleId];
        require(c.exists, "circle not found");
        bytes32 expectedInviteHash = inviteHash[circleId][msg.sender];
        require(expectedInviteHash != bytes32(0), "invite required");
        require(keccak256(memberKeyEnvelope) == expectedInviteHash, "invalid invite envelope");

        delete inviteHash[circleId][msg.sender];
        isMember[circleId][msg.sender] = true;
        keyEnvelope[circleId][msg.sender] = memberKeyEnvelope;
        emit CircleJoined(circleId, msg.sender);
        emit CircleKeyEnvelopeSet(circleId, msg.sender, memberKeyEnvelope);
    }

    function isCircleMember(uint64 circleId, address member) external view returns (bool) {
        return isMember[circleId][member];
    }

    function getMemberPublicKey(address member) external view returns (bytes32) {
        VaultRegistry.UserProfile memory p = registry.getProfile(member);
        return p.x25519PublicKey;
    }
}

