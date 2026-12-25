// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";
import {ERC7984ObserverAccess} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ObserverAccess.sol";
import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";
import {AccountHistory} from "../access/AccountHistory.sol";

/// @title Encrypted cash (cUSD)
/// @notice Wraps the test dollar one to one. Anyone can hold it. A holder can name an accountant who may read it.
contract ConfidentialUSD is ZamaMultiChainConfig, ERC7984ERC20Wrapper, ERC7984ObserverAccess {
    AccountHistory public immutable history;

    constructor(
        IERC20 usd,
        AccountHistory history_,
        string memory contractURI_
    ) ERC7984("Confidential USD (testnet mock)", "cUSD", contractURI_) ERC7984ERC20Wrapper(usd) {
        history = history_;
    }

    /// @notice Wraps test dollars that arrive with `transferAndCall` or `faucetAndCall`, which take one transaction.
    /// @dev Only a deposit into the sender's own account goes into the history, so nobody can fill someone else's.
    function onTransferReceived(
        address operator,
        address from,
        uint256 amount,
        bytes calldata data
    ) public override returns (bytes4) {
        bytes4 accepted = super.onTransferReceived(operator, from, amount, data);
        if (data.length < 20) history.recordDeposit(from, amount);
        return accepted;
    }

    /// @inheritdoc ERC7984ObserverAccess
    function setObserver(address account, address newObserver) public override {
        bool named = newObserver != address(0) && newObserver != observer(account);
        super.setObserver(account, newObserver);
        if (named) history.recordShare(account, newObserver);
    }

    function decimals() public view override(ERC7984, ERC7984ERC20Wrapper) returns (uint8) {
        return super.decimals();
    }

    function supportsInterface(bytes4 id) public view override(ERC7984, ERC7984ERC20Wrapper) returns (bool) {
        return super.supportsInterface(id);
    }

    function _update(
        address from,
        address to,
        euint64 amount
    ) internal override(ERC7984ERC20Wrapper, ERC7984ObserverAccess) returns (euint64) {
        return super._update(from, to, amount);
    }
}
