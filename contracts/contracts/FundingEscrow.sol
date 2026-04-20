// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract FundingEscrow {
    struct Request {
        address requester;
        address therapist; // payout address
        uint256 amountWei;
        bytes encryptedPayload; // encrypted request details (why, proof, etc.)
        bool fulfilled;
    }

    Request[] private requests;

    event FundingRequested(uint256 indexed requestId, address indexed requester, address indexed therapist, uint256 amountWei);
    event FundingFulfilled(uint256 indexed requestId, address indexed sponsor);

    function requestFunding(address therapist, uint256 amountWei, bytes calldata encryptedPayload) external returns (uint256 requestId) {
        require(therapist != address(0), "therapist required");
        require(amountWei > 0, "amount required");
        requestId = requests.length;
        requests.push(
            Request({
                requester: msg.sender,
                therapist: therapist,
                amountWei: amountWei,
                encryptedPayload: encryptedPayload,
                fulfilled: false
            })
        );
        emit FundingRequested(requestId, msg.sender, therapist, amountWei);
    }

    function fulfillFunding(uint256 requestId) external payable {
        Request storage r = requests[requestId];
        require(!r.fulfilled, "already fulfilled");
        require(msg.value == r.amountWei, "wrong amount");
        r.fulfilled = true;
        (bool ok,) = r.therapist.call{ value: msg.value }("");
        require(ok, "payout failed");
        emit FundingFulfilled(requestId, msg.sender);
    }

    function getRequest(uint256 requestId) external view returns (Request memory) {
        return requests[requestId];
    }

    function requestCount() external view returns (uint256) {
        return requests.length;
    }
}

