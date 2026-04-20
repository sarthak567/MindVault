// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { TherapistRegistry } from "./TherapistRegistry.sol";
import { SafetySettingsRegistry } from "./SafetySettingsRegistry.sol";

contract TherapistDisclosureBoard {
    struct Disclosure {
        address user;
        address therapist;
        uint64 timestamp;
        uint8 riskScore;
        bool crisis;
        bytes encryptedPayload;
    }

    TherapistRegistry public immutable therapistRegistry;
    SafetySettingsRegistry public immutable safetySettingsRegistry;

    Disclosure[] private disclosures;
    mapping(address => uint256[]) private userDisclosureIds;
    mapping(address => uint256[]) private therapistDisclosureIds;

    event DisclosureShared(
        uint256 indexed disclosureId,
        address indexed user,
        address indexed therapist,
        uint8 riskScore,
        bool crisis
    );

    constructor(address therapistRegistryAddress, address safetySettingsRegistryAddress) {
        therapistRegistry = TherapistRegistry(therapistRegistryAddress);
        safetySettingsRegistry = SafetySettingsRegistry(safetySettingsRegistryAddress);
    }

    function shareDisclosure(
        address therapist,
        uint8 riskScore,
        bool crisis,
        bytes calldata encryptedPayload
    ) external returns (uint256 disclosureId) {
        SafetySettingsRegistry.Settings memory settings = safetySettingsRegistry.getSettings(msg.sender);
        require(settings.exists, "settings required");
        require(therapistRegistry.isVerifiedTherapist(therapist), "therapist not verified");
        if (settings.shareWithTherapistOnly) {
            require(safetySettingsRegistry.isTherapistAllowed(msg.sender, therapist), "therapist not allowed");
        }
        if (settings.revealOnlyIfRiskCritical) {
            require(crisis || riskScore >= 75, "critical risk only");
        }
        require(encryptedPayload.length > 0, "payload required");

        disclosureId = disclosures.length;
        disclosures.push(
            Disclosure({
                user: msg.sender,
                therapist: therapist,
                timestamp: uint64(block.timestamp),
                riskScore: riskScore,
                crisis: crisis,
                encryptedPayload: encryptedPayload
            })
        );

        userDisclosureIds[msg.sender].push(disclosureId);
        therapistDisclosureIds[therapist].push(disclosureId);

        emit DisclosureShared(disclosureId, msg.sender, therapist, riskScore, crisis);
    }

    function getDisclosure(uint256 disclosureId) external view returns (Disclosure memory) {
        return disclosures[disclosureId];
    }

    function getUserDisclosureIds(address user) external view returns (uint256[] memory) {
        return userDisclosureIds[user];
    }

    function getTherapistDisclosureIds(address therapist) external view returns (uint256[] memory) {
        return therapistDisclosureIds[therapist];
    }
}
