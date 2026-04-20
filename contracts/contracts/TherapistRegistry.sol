// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";

contract TherapistRegistry is Ownable {
    mapping(address => bool) private verifiedTherapists;

    event TherapistVerificationUpdated(address indexed therapist, bool verified);

    constructor(address initialOwner) Ownable(initialOwner) {}

    function setTherapistVerification(address therapist, bool verified) external onlyOwner {
        require(therapist != address(0), "therapist required");
        verifiedTherapists[therapist] = verified;
        emit TherapistVerificationUpdated(therapist, verified);
    }

    function isVerifiedTherapist(address therapist) external view returns (bool) {
        return verifiedTherapists[therapist];
    }
}
