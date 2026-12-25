// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title A little gas for new investors
/// @notice Sends a small amount of tBNB to an address, once a day at most. The limits live here and not on the server,
/// so a leaked server key can't empty it.
contract GasDrip is Ownable2Step {
    address public operator;
    uint96 public amount = 0.002 ether;
    /// @notice The most it gives out in one day (UTC), to everyone together.
    uint96 public dailyLimit = 0.05 ether;

    mapping(address account => uint256) public lastDripAt;
    mapping(uint256 day => uint256) public givenOn;

    event Dripped(address indexed to, uint256 amount);
    event OperatorChanged(address indexed operator);
    event LimitsChanged(uint96 amount, uint96 dailyLimit);

    error OnlyOperator(address caller);
    error HasEnough(address to);
    error TooSoon(address to, uint256 availableAt);
    error DailyLimitReached();
    error TransferFailed(address to);

    constructor(address owner_, address operator_) payable Ownable(owner_) {
        operator = operator_;
        emit OperatorChanged(operator_);
    }

    receive() external payable {}

    function drip(address payable to) external {
        require(msg.sender == operator, OnlyOperator(msg.sender));
        require(to.balance < amount, HasEnough(to));
        uint256 last = lastDripAt[to];
        require(last == 0 || block.timestamp >= last + 1 days, TooSoon(to, last + 1 days));
        uint256 today = block.timestamp / 1 days;
        require(givenOn[today] + amount <= dailyLimit, DailyLimitReached());

        lastDripAt[to] = block.timestamp;
        givenOn[today] += amount;
        _send(to, amount);
        emit Dripped(to, amount);
    }

    function setOperator(address operator_) external onlyOwner {
        operator = operator_;
        emit OperatorChanged(operator_);
    }

    function setLimits(uint96 amount_, uint96 dailyLimit_) external onlyOwner {
        (amount, dailyLimit) = (amount_, dailyLimit_);
        emit LimitsChanged(amount_, dailyLimit_);
    }

    function withdraw(address payable to, uint256 value) external onlyOwner {
        _send(to, value);
    }

    function _send(address payable to, uint256 value) private {
        (bool sent, ) = to.call{value: value}("");
        require(sent, TransferFailed(to));
    }
}
