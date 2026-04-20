// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract VaultRegistry {
    struct UserProfile {
        bytes32 x25519PublicKey; // libsodium crypto_box public key
        string settingsCid; // encrypted settings blob on IPFS
        bool exists;
    }

    mapping(address => UserProfile) private profiles;

    event PublicKeyRegistered(address indexed user, bytes32 publicKey);
    event SettingsCidUpdated(address indexed user, string cid);

    function getProfile(address user) external view returns (UserProfile memory) {
        return profiles[user];
    }

    function registerPublicKey(bytes32 x25519PublicKey) external {
        UserProfile storage p = profiles[msg.sender];
        p.x25519PublicKey = x25519PublicKey;
        p.exists = true;
        emit PublicKeyRegistered(msg.sender, x25519PublicKey);
    }

    function setSettingsCid(string calldata settingsCid) external {
        UserProfile storage p = profiles[msg.sender];
        if (!p.exists) {
            p.exists = true;
        }
        p.settingsCid = settingsCid;
        emit SettingsCidUpdated(msg.sender, settingsCid);
    }
}

