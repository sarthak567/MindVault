// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract InsightStore {
    struct InsightSnapshot {
        address user;
        uint64 timestamp;
        bytes ciphertext; // encrypted insight snapshot (mood, trend, triggers, etc.)
    }

    InsightSnapshot[] private insights;
    mapping(address => uint256[]) private userInsightIds;

    event InsightAppended(uint256 indexed insightId, address indexed user, uint64 timestamp);

    function appendInsight(bytes calldata ciphertext) external returns (uint256 insightId) {
        insightId = insights.length;
        insights.push(
            InsightSnapshot({
                user: msg.sender,
                timestamp: uint64(block.timestamp),
                ciphertext: ciphertext
            })
        );
        userInsightIds[msg.sender].push(insightId);
        emit InsightAppended(insightId, msg.sender, uint64(block.timestamp));
    }

    function getInsight(uint256 insightId) external view returns (InsightSnapshot memory) {
        return insights[insightId];
    }

    function insightCount() external view returns (uint256) {
        return insights.length;
    }

    function getUserInsightIds(address user, uint256 start, uint256 count) external view returns (uint256[] memory) {
        uint256[] storage ids = userInsightIds[user];
        if (start >= ids.length) {
            return new uint256[](0);
        }
        uint256 end = start + count;
        if (end > ids.length) {
            end = ids.length;
        }
        uint256[] memory out = new uint256[](end - start);
        for (uint256 i = start; i < end; i++) {
            out[i - start] = ids[i];
        }
        return out;
    }
}

