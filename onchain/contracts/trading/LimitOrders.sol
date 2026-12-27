// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {ConfidentialUSD} from "../assets/ConfidentialUSD.sol";
import {PriceBoard} from "../venue/PriceBoard.sol";
import {BourseBatcher} from "./BourseBatcher.sol";

/// @title Orders that wait for a price nobody else can see
/// @notice The asset, the side and the last day of an order are public. Its price and its size are encrypted. The money
/// or the shares stay with the investor, who makes this contract an operator so that it can place the order later.
/// @dev Every check joins a batch, with the whole order if the price is right and with an encrypted zero if it is not.
/// Both look the same, so a check does not show whether the order traded. Two things can still give it away: a batch
/// with nobody else in it, because its total becomes public, and the investor ending the order.
contract LimitOrders is ZamaMultiChainConfig, Ownable2Step {
    struct Market {
        /// What an order spends: the cash for a buy, and the encrypted shares for a sale.
        address token;
        address stock;
        bool buys;
    }

    struct Order {
        address investor;
        uint48 createdAt;
        uint48 expiry;
        address batcher;
        uint48 checkedAt;
        bool ended;
        /// The board price at the last check. It is zero until then.
        uint64 checkedPrice;
        euint64 limit;
        euint64 amount;
        /// The amount until the order has been placed, and zero after that.
        euint64 remaining;
    }

    uint48 public constant MAX_LIFE = 30 days;

    ConfidentialUSD public immutable cash;
    PriceBoard public immutable board;

    mapping(address batcher => Market) private _markets;
    Order[] private _orders;
    mapping(address investor => uint256[]) private _ordersOf;

    event BatcherAdded(address indexed batcher);
    event LimitCreated(uint256 indexed orderId, address indexed investor, address indexed batcher, uint48 expiry);
    event LimitChecked(uint256 indexed orderId, uint64 price, euint64 sent);
    event LimitEnded(uint256 indexed orderId);

    error UnknownBatcher(address batcher);
    error UnknownOrder(uint256 orderId);
    error InvalidExpiry(uint48 expiry);
    error NotYourOrder(uint256 orderId, address caller);
    error OrderIsOver(uint256 orderId);

    constructor(address owner_, ConfidentialUSD cash_, PriceBoard board_) Ownable(owner_) {
        cash = cash_;
        board = board_;
    }

    /// @notice Lets orders use a batcher. One can be added but never removed or replaced.
    function addBatcher(BourseBatcher batcher) external onlyOwner {
        address from = address(batcher.fromToken());
        bool buys = from == address(cash);
        address stock = buys ? batcher.toToken().underlying() : batcher.fromToken().underlying();
        _markets[address(batcher)] = Market(from, stock, buys);
        emit BatcherAdded(address(batcher));
    }

    /* ---------- For the investor ---------- */

    /// @notice Creates an order. A buy waits for the board price to be at its limit or lower, and a sale for the limit or
    /// higher. Nothing moves until then.
    /// @param limit Dollars for one share, with 6 decimals.
    /// @param amount Dollars for a buy, and shares for a sale.
    /// @param proof One proof for both encrypted inputs.
    function createOrder(
        address batcher,
        uint48 expiry,
        externalEuint64 limit,
        externalEuint64 amount,
        bytes calldata proof
    ) external returns (uint256 orderId) {
        require(isBatcher(batcher), UnknownBatcher(batcher));
        require(expiry > block.timestamp && expiry <= block.timestamp + MAX_LIFE, InvalidExpiry(expiry));
        euint64 at = FHE.fromExternal(limit, proof);
        euint64 size = FHE.fromExternal(amount, proof);
        FHE.allowThis(at);
        FHE.allow(at, msg.sender);
        FHE.allowThis(size);
        FHE.allow(size, msg.sender);

        orderId = _orders.length;
        _orders.push(Order(msg.sender, uint48(block.timestamp), expiry, batcher, 0, false, 0, at, size, size));
        _ordersOf[msg.sender].push(orderId);
        emit LimitCreated(orderId, msg.sender, batcher, expiry);
    }

    /// @notice Ends an order. This looks the same whether or not it has traded.
    function endOrder(uint256 orderId) external {
        Order storage order = _order(orderId);
        require(order.investor == msg.sender, NotYourOrder(orderId, msg.sender));
        require(!order.ended, OrderIsOver(orderId));
        order.ended = true;
        emit LimitEnded(orderId);
    }

    /* ---------- For the keeper and the investor ---------- */

    /// @notice Compares an order with the price now, and joins the current batch with the order or with nothing.
    /// @dev Only the keeper and the investor can do this. Anyone else could check one order alone in a batch, again and
    /// again as the price moves, and learn its limit from the totals. If the investor no longer has enough, the token
    /// sends nothing and the order goes on waiting.
    function check(uint256 orderId) external returns (euint64 sent) {
        Order storage order = _order(orderId);
        require(msg.sender == order.investor || msg.sender == board.keeper(), NotYourOrder(orderId, msg.sender));
        require(!order.ended && block.timestamp < order.expiry, OrderIsOver(orderId));

        Market storage market = _markets[order.batcher];
        uint64 price = SafeCast.toUint64(board.priceOf(market.stock));
        order.checkedAt = uint48(block.timestamp);
        order.checkedPrice = price;

        ebool reached = market.buys ? FHE.ge(order.limit, price) : FHE.le(order.limit, price);
        euint64 spend = FHE.select(reached, order.remaining, FHE.asEuint64(0));
        FHE.allowTransient(spend, market.token);
        // Without any data, the batcher takes the owner of the tokens as the investor and accepts whichever batch is open.
        sent = ConfidentialUSD(market.token).confidentialTransferFromAndCall(order.investor, order.batcher, spend, "");

        euint64 remaining = FHE.sub(order.remaining, sent);
        order.remaining = remaining;
        FHE.allowThis(remaining);
        FHE.allow(remaining, order.investor);
        emit LimitChecked(orderId, price, sent);
    }

    /* ---------- Views ---------- */

    function isBatcher(address batcher) public view returns (bool) {
        return _markets[batcher].token != address(0);
    }

    function orderCount() external view returns (uint256) {
        return _orders.length;
    }

    function getOrder(uint256 orderId) external view returns (Order memory) {
        return _order(orderId);
    }

    /// @notice Every limit order an investor has made, including the ones that are over.
    function ordersOf(address investor) external view returns (uint256[] memory) {
        return _ordersOf[investor];
    }

    function _order(uint256 orderId) private view returns (Order storage) {
        require(orderId < _orders.length, UnknownOrder(orderId));
        return _orders[orderId];
    }
}
