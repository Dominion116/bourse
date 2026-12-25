// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title Public prices
/// @notice Prices are US dollars for one whole share, with 6 decimals. The keeper updates stocks. A fund has a yearly
/// rate instead, and its price rises by itself each day.
contract PriceBoard is Ownable2Step {
    struct Listing {
        uint64 price;
        uint64 updatedAt;
        uint32 yieldBps;
    }

    uint256 private constant BPS = 10_000;
    /// @notice The most one keeper update can move a price, in basis points. Larger moves need the owner.
    uint256 public constant MAX_MOVE_BPS = 2_000;

    address public keeper;
    /// @notice Trading stops when a stock's price is older than this.
    uint64 public maxAge = 1 days;
    mapping(address asset => Listing) private _listings;

    event KeeperChanged(address indexed keeper);
    event MaxAgeChanged(uint64 maxAge);
    event Listed(address indexed asset, uint32 yieldBps);
    event PriceUpdated(address indexed asset, uint64 price);

    error OnlyKeeper(address caller);
    error InvalidPrice();
    error InvalidMaxAge();
    error LengthMismatch();
    error NotListed(address asset);
    error PricedByYield(address asset);
    error MoveTooLarge(address asset, uint64 from, uint64 to);
    error StalePrice(address asset, uint64 updatedAt);

    constructor(address owner_, address keeper_) Ownable(owner_) {
        keeper = keeper_;
        emit KeeperChanged(keeper_);
    }

    /// @notice Lists an asset, or resets its price and yearly rate. Use a rate of zero for a stock.
    function list(address asset, uint64 price, uint32 yieldBps) external onlyOwner {
        require(price != 0, InvalidPrice());
        _listings[asset] = Listing(price, uint64(block.timestamp), yieldBps);
        emit Listed(asset, yieldBps);
        emit PriceUpdated(asset, price);
    }

    function setPrices(address[] calldata assets, uint64[] calldata prices) external {
        require(msg.sender == keeper, OnlyKeeper(msg.sender));
        require(assets.length == prices.length, LengthMismatch());
        for (uint256 i = 0; i < assets.length; ++i) {
            (address asset, uint64 price) = (assets[i], prices[i]);
            Listing storage listing = _listings[asset];
            uint64 old = listing.price;
            require(old != 0, NotListed(asset));
            require(listing.yieldBps == 0, PricedByYield(asset));
            require(price != 0, InvalidPrice());
            uint256 move = price > old ? price - old : old - price;
            require(move * BPS <= uint256(old) * MAX_MOVE_BPS, MoveTooLarge(asset, old, price));
            listing.price = price;
            listing.updatedAt = uint64(block.timestamp);
            emit PriceUpdated(asset, price);
        }
    }

    function setKeeper(address keeper_) external onlyOwner {
        keeper = keeper_;
        emit KeeperChanged(keeper_);
    }

    function setMaxAge(uint64 maxAge_) external onlyOwner {
        require(maxAge_ != 0, InvalidMaxAge());
        maxAge = maxAge_;
        emit MaxAgeChanged(maxAge_);
    }

    /// @notice The price to trade at. Reverts when a stock's price is too old.
    function priceOf(address asset) external view returns (uint256) {
        (uint256 price, uint64 updatedAt, uint32 yieldBps) = latest(asset);
        require(yieldBps != 0 || block.timestamp - updatedAt <= maxAge, StalePrice(asset, updatedAt));
        return price;
    }

    /// @notice The price to show, however old it is, with the time it was last set.
    function latest(address asset) public view returns (uint256 price, uint64 updatedAt, uint32 yieldBps) {
        Listing storage listing = _listings[asset];
        (price, updatedAt, yieldBps) = (listing.price, listing.updatedAt, listing.yieldBps);
        require(price != 0, NotListed(asset));
        if (yieldBps != 0) {
            uint256 daysPassed = (block.timestamp - updatedAt) / 1 days;
            price += (price * yieldBps * daysPassed) / (365 * BPS);
        }
    }
}
