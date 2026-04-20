// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { TherapistRegistry } from "./TherapistRegistry.sol";

contract SafetySettingsRegistry {
    struct Settings {
        bool revealOnlyIfRiskCritical;
        bool shareWithTherapistOnly;
        bool exists;
    }

    TherapistRegistry public immutable therapistRegistry;

    mapping(address => Settings) private settingsByUser;
    mapping(address => mapping(address => bool)) private therapistAllowed;
    mapping(address => address[]) private therapistAllowlist;

    event SafetySettingsUpdated(
        address indexed user,
        bool revealOnlyIfRiskCritical,
        bool shareWithTherapistOnly,
        uint256 therapistCount
    );

    constructor(address therapistRegistryAddress) {
        therapistRegistry = TherapistRegistry(therapistRegistryAddress);
    }

    function setSettings(
        bool revealOnlyIfRiskCritical,
        bool shareWithTherapistOnly,
        address[] calldata verifiedTherapists
    ) external {
        address[] storage previous = therapistAllowlist[msg.sender];
        for (uint256 i = 0; i < previous.length; i++) {
            therapistAllowed[msg.sender][previous[i]] = false;
        }
        delete therapistAllowlist[msg.sender];

        for (uint256 i = 0; i < verifiedTherapists.length; i++) {
            address therapist = verifiedTherapists[i];
            require(therapistRegistry.isVerifiedTherapist(therapist), "therapist not verified");
            if (!therapistAllowed[msg.sender][therapist]) {
                therapistAllowed[msg.sender][therapist] = true;
                therapistAllowlist[msg.sender].push(therapist);
            }
        }

        settingsByUser[msg.sender] = Settings({
            revealOnlyIfRiskCritical: revealOnlyIfRiskCritical,
            shareWithTherapistOnly: shareWithTherapistOnly,
            exists: true
        });

        emit SafetySettingsUpdated(
            msg.sender,
            revealOnlyIfRiskCritical,
            shareWithTherapistOnly,
            therapistAllowlist[msg.sender].length
        );
    }

    function getSettings(address user) external view returns (Settings memory) {
        return settingsByUser[user];
    }

    function getTherapistAllowlist(address user) external view returns (address[] memory) {
        return therapistAllowlist[user];
    }

    function isTherapistAllowed(address user, address therapist) external view returns (bool) {
        return therapistAllowed[user][therapist];
    }
}
