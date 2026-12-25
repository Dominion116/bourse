// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {BatcherConfidential} from "@openzeppelin/confidential-contracts/finance/BatcherConfidential.sol";
import {IERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/interfaces/IERC7984ERC20Wrapper.sol";
import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";
import {MockStock} from "../assets/MockStock.sol";
import {OracleVenue} from "../venue/OracleVenue.sol";

/// @dev Test only. The smallest buy batcher, used to measure what each step costs. Phase 4 replaces it.
contract BatcherCheck is ZamaMultiChainConfig, BatcherConfidential {
    OracleVenue private immutable _venue;

    constructor(
        IERC7984ERC20Wrapper cash,
        IERC7984ERC20Wrapper asset,
        OracleVenue venue
    ) BatcherConfidential(cash, asset) {
        _venue = venue;
        IERC20(cash.underlying()).approve(address(venue), type(uint256).max);
    }

    /// @dev With the default of 6, one dollar of a $341 share is 0.002930, which rounds away up to 0.03% of an order.
    function exchangeRateDecimals() public pure override returns (uint8) {
        return 12;
    }

    function routeDescription() public pure override returns (string memory) {
        return "Test only";
    }

    function _executeRoute(uint256, uint256 amount) internal override returns (ExecuteOutcome) {
        _venue.buy(MockStock(toToken().underlying()), amount, 0, address(this));
        return ExecuteOutcome.Complete;
    }
}
