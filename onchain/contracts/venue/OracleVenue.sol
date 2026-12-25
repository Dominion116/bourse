// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {MockStock} from "../assets/MockStock.sol";
import {PriceBoard} from "./PriceBoard.sol";

/// @title Where batches trade
/// @notice Trades test dollars for stock tokens at the board price plus a public spread. On mainnet this is replaced by
/// the issuer's mint and redeem, or by an exchange.
/// @dev It pays sellers from its own test dollars, so the owner funds a reserve when it is deployed.
contract OracleVenue is Ownable2Step {
    using SafeERC20 for IERC20;

    uint256 private constant BPS = 10_000;
    uint256 private constant SHARE = 1e18;
    uint16 public constant MAX_SPREAD_BPS = 100;

    IERC20 public immutable usd;
    PriceBoard public immutable board;
    uint16 public spreadBps;

    event Bought(address indexed stock, address indexed to, uint256 usdIn, uint256 stockOut);
    event Sold(address indexed stock, address indexed to, uint256 stockIn, uint256 usdOut);
    event SpreadChanged(uint16 spreadBps);

    error SpreadTooLarge(uint16 spreadBps);
    error OutputTooSmall(uint256 output, uint256 minimum);

    constructor(address owner_, IERC20 usd_, PriceBoard board_, uint16 spreadBps_) Ownable(owner_) {
        usd = usd_;
        board = board_;
        _setSpread(spreadBps_);
    }

    /// @notice How many stock tokens `usdIn` buys. Rounds down.
    function quoteBuy(address stock, uint256 usdIn) public view returns (uint256) {
        return Math.mulDiv(usdIn, SHARE * BPS, board.priceOf(stock) * (BPS + spreadBps));
    }

    /// @notice How many test dollars `stockIn` sells for. Rounds down.
    function quoteSell(address stock, uint256 stockIn) public view returns (uint256) {
        return Math.mulDiv(stockIn, board.priceOf(stock) * (BPS - spreadBps), SHARE * BPS);
    }

    function buy(MockStock stock, uint256 usdIn, uint256 minStockOut, address to) external returns (uint256 stockOut) {
        stockOut = quoteBuy(address(stock), usdIn);
        _checkOutput(stockOut, minStockOut);
        usd.safeTransferFrom(msg.sender, address(this), usdIn);
        stock.mint(to, stockOut);
        emit Bought(address(stock), to, usdIn, stockOut);
    }

    function sell(MockStock stock, uint256 stockIn, uint256 minUsdOut, address to) external returns (uint256 usdOut) {
        usdOut = quoteSell(address(stock), stockIn);
        _checkOutput(usdOut, minUsdOut);
        IERC20(address(stock)).safeTransferFrom(msg.sender, address(this), stockIn);
        stock.burn(stockIn);
        usd.safeTransfer(to, usdOut);
        emit Sold(address(stock), to, stockIn, usdOut);
    }

    function setSpread(uint16 spreadBps_) external onlyOwner {
        _setSpread(spreadBps_);
    }

    function _setSpread(uint16 spreadBps_) private {
        require(spreadBps_ <= MAX_SPREAD_BPS, SpreadTooLarge(spreadBps_));
        spreadBps = spreadBps_;
        emit SpreadChanged(spreadBps_);
    }

    function _checkOutput(uint256 output, uint256 minimum) private pure {
        require(output != 0 && output >= minimum, OutputTooSmall(output, minimum));
    }
}
