// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { CircleManager } from "./CircleManager.sol";

contract MessageStore {
    struct Message {
        address sender;
        uint64 timestamp;
        uint64 circleId; // 0 => personal vault
        bytes ciphertext; // encrypted payload
    }

    Message[] private messages;
    mapping(address => uint256[]) private vaultMessageIds;
    mapping(uint64 => uint256[]) private circleMessageIds;
    CircleManager public immutable circleManager;

    event MessageAppended(
        uint256 indexed messageId,
        address indexed sender,
        uint64 indexed circleId,
        uint64 timestamp
    );

    constructor(address circleManagerAddress) {
        circleManager = CircleManager(circleManagerAddress);
    }

    function appendMessage(uint64 circleId, bytes calldata ciphertext) external returns (uint256 messageId) {
        if (circleId != 0) {
            require(circleManager.isCircleMember(circleId, msg.sender), "not circle member");
        }
        messageId = messages.length;
        messages.push(
            Message({
                sender: msg.sender,
                timestamp: uint64(block.timestamp),
                circleId: circleId,
                ciphertext: ciphertext
            })
        );
        if (circleId == 0) {
            vaultMessageIds[msg.sender].push(messageId);
        } else {
            circleMessageIds[circleId].push(messageId);
        }
        emit MessageAppended(messageId, msg.sender, circleId, uint64(block.timestamp));
    }

    function getMessage(uint256 messageId) external view returns (Message memory) {
        return messages[messageId];
    }

    function messageCount() external view returns (uint256) {
        return messages.length;
    }

    function getVaultMessageIds(address user, uint256 start, uint256 count) external view returns (uint256[] memory) {
        uint256[] storage ids = vaultMessageIds[user];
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

    function getCircleMessageIds(uint64 circleId, uint256 start, uint256 count) external view returns (uint256[] memory) {
        uint256[] storage ids = circleMessageIds[circleId];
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

