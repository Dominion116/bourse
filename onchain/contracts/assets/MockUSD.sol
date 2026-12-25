// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC1363} from "@openzeppelin/contracts/token/ERC20/extensions/ERC1363.sol";
import {ERC1363Utils} from "@openzeppelin/contracts/token/ERC20/utils/ERC1363Utils.sol";

/// @title The test dollar
/// @notice Anyone can request it from the faucet, within a limit per request and per day. It has no value.
contract MockUSD is ERC1363, Ownable2Step {
    uint256 public constant REQUEST_LIMIT = 1_000e6;
    uint256 public constant DAILY_LIMIT = 10_000e6;

    mapping(address account => mapping(uint256 day => uint256)) private _requested;

    event FaucetUsed(address indexed account, address indexed to, uint256 amount);

    error InvalidAmount(uint256 amount);
    error DailyLimitReached(address account, uint256 remaining);

    constructor(address owner_) ERC20("Bourse USD (testnet mock)", "mockUSD") Ownable(owner_) {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice How much `account` can still request today (UTC).
    function faucetRemaining(address account) public view returns (uint256) {
        return DAILY_LIMIT - _requested[account][block.timestamp / 1 days];
    }

    /// @notice Sends test dollars to the caller.
    function faucet(uint256 amount) external {
        _useFaucet(msg.sender, amount);
    }

    /// @notice Sends test dollars straight into a contract such as cUSD, which credits the caller. This makes
    /// "Add money" one transaction, with no approval.
    /// @param data Passed to the receiver. For cUSD, leave it empty to credit the caller.
    function faucetAndCall(address to, uint256 amount, bytes calldata data) external {
        _useFaucet(to, amount);
        ERC1363Utils.checkOnERC1363TransferReceived(msg.sender, msg.sender, to, amount, data);
    }

    /// @notice Lets the owner fund the venue's reserve and the dividend pool.
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    function _useFaucet(address to, uint256 amount) private {
        require(amount != 0 && amount <= REQUEST_LIMIT, InvalidAmount(amount));
        uint256 remaining = faucetRemaining(msg.sender);
        require(amount <= remaining, DailyLimitReached(msg.sender, remaining));
        _requested[msg.sender][block.timestamp / 1 days] += amount;
        _mint(to, amount);
        emit FaucetUsed(msg.sender, to, amount);
    }
}
