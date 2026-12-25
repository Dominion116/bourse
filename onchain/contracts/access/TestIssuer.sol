// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {BourseAsset} from "../assets/BourseAsset.sol";

/// @title The issuer on testnet
/// @notice Anyone can ask it to announce a test dividend, so that people can see how one is paid without waiting for a
/// real company. It owns the assets and pays from the test dollars it holds.
contract TestIssuer is Ownable2Step {
    using SafeERC20 for IERC20;

    /// @notice The shortest time between two dividends of one asset.
    uint64 public constant EVERY = 5 minutes;

    IERC20 public immutable usd;
    /// @notice Dollars for one share, with 6 decimals. Zero means that the asset pays no dividend.
    mapping(BourseAsset asset => uint64) public rateOf;
    mapping(BourseAsset asset => uint64) public lastAt;

    event RateSet(BourseAsset indexed asset, uint64 dollarsPerShare);

    error NoDividend(BourseAsset asset);
    error TooEarly(uint64 next);

    constructor(address owner_, IERC20 usd_) Ownable(owner_) {
        usd = usd_;
    }

    function setRate(BourseAsset asset, uint64 dollarsPerShare) external onlyOwner {
        rateOf[asset] = dollarsPerShare;
        emit RateSet(asset, dollarsPerShare);
    }

    /// @notice Offers an asset to another issuer, who then has to accept it.
    function handOver(BourseAsset asset, address newIssuer) external onlyOwner {
        asset.transferOwnership(newIssuer);
    }

    /// @notice Announces the asset's test dividend, and pays for every share that exists.
    function announce(BourseAsset asset) external {
        uint64 rate = rateOf[asset];
        require(rate != 0, NoDividend(asset));
        uint64 next = lastAt[asset] + EVERY;
        require(block.timestamp >= next, TooEarly(next));
        lastAt[asset] = uint64(block.timestamp);

        usd.forceApprove(address(asset), Math.mulDiv(asset.inferredTotalSupply(), rate, 1e6, Math.Rounding.Ceil));
        asset.declareDividend(rate);
    }
}
