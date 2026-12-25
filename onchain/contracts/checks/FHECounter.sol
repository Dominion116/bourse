// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";

/// @dev Zama's example counter, reduced to one function. It proves that encryption and decryption work on a chain.
contract FHECounter is ZamaMultiChainConfig {
    euint32 private _count;

    function getCount() external view returns (euint32) {
        return _count;
    }

    function increment(externalEuint32 value, bytes calldata proof) external {
        _count = FHE.add(_count, FHE.fromExternal(value, proof));
        FHE.allowThis(_count);
        FHE.allow(_count, msg.sender);
    }
}
