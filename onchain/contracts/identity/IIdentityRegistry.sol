// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

interface IIdentityRegistry {
    /// @notice Whether `account` may hold and move stock tokens right now.
    function isVerified(address account) external view returns (bool);
}
