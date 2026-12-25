// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";
import {BourseAsset} from "../assets/BourseAsset.sol";
import {IIdentityRegistry} from "../identity/IIdentityRegistry.sol";

/// @dev Test only. BourseAsset with the PRD's dividend formula, used to measure what it adds to a transfer.
contract DividendCheck is BourseAsset {
    uint64 private constant SCALE = 1e12;
    uint64 private _accumulated;
    mapping(address account => uint64) private _settledAt;
    mapping(address account => euint64) private _owed;

    constructor(
        IERC20 stock,
        IIdentityRegistry registry_
    ) BourseAsset(stock, registry_, "Dividend check", "CHECK", "") {}

    /// @param dollarsPerShare With 6 decimals.
    function declare(uint64 dollarsPerShare) external {
        _accumulated += dollarsPerShare * (SCALE / 1e6);
    }

    function owedTo(address account) external view returns (euint64) {
        return _owed[account];
    }

    function _update(address from, address to, euint64 amount) internal override returns (euint64) {
        _settle(from);
        _settle(to);
        return super._update(from, to, amount);
    }

    function _settle(address account) private {
        uint64 since = _accumulated - _settledAt[account];
        if (account == address(0) || since == 0) return;
        _settledAt[account] = _accumulated;
        euint64 balance = confidentialBalanceOf(account);
        if (!FHE.isInitialized(balance)) return;
        euint64 owed = FHE.add(_owed[account], FHE.mulDiv(balance, since, SCALE));
        FHE.allowThis(owed);
        FHE.allow(owed, account);
        _owed[account] = owed;
    }
}
