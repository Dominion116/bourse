// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title A stand-in for a tokenized stock or fund
/// @notice Only the venue can create or destroy it, the way an issuer mints and redeems at the market price.
contract MockStock is ERC20 {
    address public immutable venue;

    error OnlyVenue(address caller);

    modifier onlyVenue() {
        require(msg.sender == venue, OnlyVenue(msg.sender));
        _;
    }

    constructor(string memory name_, string memory symbol_, address venue_) ERC20(name_, symbol_) {
        venue = venue_;
    }

    function mint(address to, uint256 amount) external onlyVenue {
        _mint(to, amount);
    }

    /// @notice Destroys tokens the venue has already received.
    function burn(uint256 amount) external onlyVenue {
        _burn(msg.sender, amount);
    }
}
