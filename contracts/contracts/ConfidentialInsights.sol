// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import { FHE, ebool, euint8, InEbool, InEuint8 } from "@fhenixprotocol/cofhe-contracts/FHE.sol";

contract ConfidentialInsights {
    struct SnapshotMeta {
        uint64 createdAt;
        bool exists;
    }

    mapping(address => euint8) private moodScores;
    mapping(address => euint8) private riskScores;
    mapping(address => euint8) private triggerMasks;
    mapping(address => ebool) private crisisFlags;
    mapping(address => SnapshotMeta) private snapshotMeta;

    event SnapshotSaved(address indexed user, uint64 createdAt);

    function saveSnapshot(
        InEuint8 calldata moodScore,
        InEuint8 calldata riskScore,
        InEuint8 calldata triggerMask,
        InEbool calldata crisisFlag
    ) external {
        moodScores[msg.sender] = FHE.asEuint8(moodScore);
        riskScores[msg.sender] = FHE.asEuint8(riskScore);
        triggerMasks[msg.sender] = FHE.asEuint8(triggerMask);
        crisisFlags[msg.sender] = FHE.asEbool(crisisFlag);

        FHE.allowThis(moodScores[msg.sender]);
        FHE.allowThis(riskScores[msg.sender]);
        FHE.allowThis(triggerMasks[msg.sender]);
        FHE.allowThis(crisisFlags[msg.sender]);

        FHE.allowSender(moodScores[msg.sender]);
        FHE.allowSender(riskScores[msg.sender]);
        FHE.allowSender(triggerMasks[msg.sender]);
        FHE.allowSender(crisisFlags[msg.sender]);

        snapshotMeta[msg.sender] = SnapshotMeta({
            createdAt: uint64(block.timestamp),
            exists: true
        });

        emit SnapshotSaved(msg.sender, uint64(block.timestamp));
    }

    function getSnapshotMeta(address user) external view returns (uint64 createdAt, bool exists) {
        SnapshotMeta memory meta = snapshotMeta[user];
        return (meta.createdAt, meta.exists);
    }

    function getMoodScore(address user) external view returns (euint8) {
        return moodScores[user];
    }

    function getRiskScore(address user) external view returns (euint8) {
        return riskScores[user];
    }

    function getTriggerMask(address user) external view returns (euint8) {
        return triggerMasks[user];
    }

    function getCrisisFlag(address user) external view returns (ebool) {
        return crisisFlags[user];
    }
}
