// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {BatcherConfidential} from "@openzeppelin/confidential-contracts/finance/BatcherConfidential.sol";
import {IERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/interfaces/IERC7984ERC20Wrapper.sol";
import {BourseAsset} from "../assets/BourseAsset.sol";
import {MockStock} from "../assets/MockStock.sol";
import {OracleVenue} from "../venue/OracleVenue.sol";
import {BourseBatcher} from "./BourseBatcher.sol";

/// @title Sell orders for one asset
/// @notice Takes encrypted shares and pays out encrypted cash.
contract SellBatcher is BourseBatcher {
    constructor(
        BourseAsset asset,
        IERC7984ERC20Wrapper cash,
        OracleVenue venue_,
        uint64 window_
    ) BatcherConfidential(asset, cash) BourseBatcher(venue_, asset.registry(), window_) {}

    function routeDescription() public pure override returns (string memory) {
        return "Sells the stock token for test dollars at the board price minus the spread.";
    }

    function _quote(uint256 amountIn) internal view override returns (uint256) {
        return venue.quoteSell(fromToken().underlying(), amountIn);
    }

    function _trade(uint256 amountIn) internal override returns (uint256) {
        return venue.sell(MockStock(fromToken().underlying()), amountIn, 0, address(this));
    }
}
