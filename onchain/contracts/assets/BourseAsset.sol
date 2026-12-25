// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";
import {ERC7984ObserverAccess} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ObserverAccess.sol";
import {ERC7984Restricted} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984Restricted.sol";
import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";
import {IIdentityRegistry} from "../identity/IIdentityRegistry.sol";

/// @title Encrypted shares of one asset
/// @notice Wraps a stock token. Only verified addresses can send or receive it. A holder can name an accountant who
/// may read their balance and transfers.
/// @dev Dividends are added in phase 4, inside `_update`.
contract BourseAsset is ZamaMultiChainConfig, ERC7984ERC20Wrapper, ERC7984Restricted, ERC7984ObserverAccess {
    IIdentityRegistry public immutable registry;

    constructor(
        IERC20 stock,
        IIdentityRegistry registry_,
        string memory name_,
        string memory symbol_,
        string memory contractURI_
    ) ERC7984(name_, symbol_, contractURI_) ERC7984ERC20Wrapper(stock) {
        registry = registry_;
    }

    /// @notice The holding rule. The registry alone decides, so there is no second list to keep in step.
    function canTransact(address account) public view override returns (bool) {
        return registry.isVerified(account);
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
    ) internal virtual override(ERC7984ERC20Wrapper, ERC7984Restricted, ERC7984ObserverAccess) returns (euint64) {
        return super._update(from, to, amount);
    }
}
