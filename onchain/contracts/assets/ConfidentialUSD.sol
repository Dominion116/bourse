// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";
import {ERC7984ObserverAccess} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ObserverAccess.sol";
import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";

/// @title Encrypted cash (cUSD)
/// @notice Wraps the test dollar one to one. Anyone can hold it. A holder can name an accountant who may read it.
contract ConfidentialUSD is ZamaMultiChainConfig, ERC7984ERC20Wrapper, ERC7984ObserverAccess {
    constructor(
        IERC20 usd,
        string memory contractURI_
    ) ERC7984("Confidential USD (testnet mock)", "cUSD", contractURI_) ERC7984ERC20Wrapper(usd) {}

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
