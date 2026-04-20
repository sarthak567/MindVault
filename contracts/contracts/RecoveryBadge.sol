// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { ERC721 } from "@openzeppelin/contracts/token/ERC721/ERC721.sol";

contract RecoveryBadge is ERC721 {
    uint256 public nextTokenId = 1;

    constructor() ERC721("MindVault Recovery Badge", "MVRB") {}

    function mint() external returns (uint256 tokenId) {
        tokenId = nextTokenId++;
        _safeMint(msg.sender, tokenId);
    }

    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0)) {
            revert("SOULBOUND");
        }
        return super._update(to, tokenId, auth);
    }
}

