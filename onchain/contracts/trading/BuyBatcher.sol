// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {BatcherConfidential} from "@openzeppelin/confidential-contracts/finance/BatcherConfidential.sol";
import {IERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/interfaces/IERC7984ERC20Wrapper.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {BourseAsset} from "../assets/BourseAsset.sol";
import {MockStock} from "../assets/MockStock.sol";
import {OracleVenue} from "../venue/OracleVenue.sol";
import {BourseBatcher} from "./BourseBatcher.sol";

/// @title Buy orders for one asset
/// @notice Takes encrypted cash and pays out encrypted shares.
contract BuyBatcher is BourseBatcher {
    /// @notice Joins on behalf of investors who set up a plan.
    address public immutable planVault;

    /// @dev The asset's running dividend total when each batch settled.
    mapping(uint256 batchId => uint64) private _accumulatedAt;
    mapping(uint256 batchId => mapping(address account => bool)) private _credited;

    constructor(
        IERC7984ERC20Wrapper cash,
        BourseAsset asset,
        OracleVenue venue_,
        address planVault_,
        uint64 window_
    ) BatcherConfidential(cash, asset) BourseBatcher(venue_, asset.registry(), window_) {
        planVault = planVault_;
    }

    function routeDescription() public pure override returns (string memory) {
        return "Buys the stock token with test dollars at the board price plus the spread.";
    }

    /// @dev The vault names the investor in `data`. It is the only contract trusted to do that.
    function _investorFor(address from, bytes memory data) internal view override returns (address) {
        return from == planVault ? abi.decode(data, (address)) : from;
    }

    function _quote(uint256 amountIn) internal view override returns (uint256) {
        return venue.quoteBuy(toToken().underlying(), amountIn);
    }

    function _trade(uint256 amountIn) internal override returns (uint256) {
        return venue.buy(MockStock(toToken().underlying()), amountIn, 0, address(this));
    }

    function _onTraded(uint256 batchId) internal override {
        _accumulatedAt[batchId] = _asset().accumulated();
    }

    /// @dev Also passes on dividends declared since the batch settled, because the shares were the investor's by then.
    /// The two public factors are multiplied first, so this costs one encrypted operation.
    function _claim(uint256 batchId, address account) internal override returns (euint64 sent) {
        euint64 deposit = deposits(batchId, account);
        sent = super._claim(batchId, account);

        if (_credited[batchId][account]) return sent;
        _credited[batchId][account] = true;
        uint64 since = _asset().accumulated() - _accumulatedAt[batchId];
        if (since == 0) return sent;
        uint256 perDollar = Math.mulDiv(exchangeRate(batchId), since, uint256(10) ** exchangeRateDecimals());
        euint64 missed = FHE.mulDiv(deposit, SafeCast.toUint64(perDollar), _asset().DIVIDEND_SCALE());
        FHE.allowTransient(missed, address(_asset()));
        _asset().creditDividend(account, missed);
    }

    function _asset() private view returns (BourseAsset) {
        return BourseAsset(address(toToken()));
    }
}
