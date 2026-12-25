// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";
import {IIdentityRegistry} from "./IIdentityRegistry.sol";

/// @title Who has passed the identity check
/// @notice The attester signs (address, expiry) offchain and anyone can submit it. Nothing about the person is stored.
contract IdentityRegistry is IIdentityRegistry, EIP712, Ownable2Step {
    bytes32 public constant ATTESTATION_TYPEHASH = keccak256("Attestation(address account,uint64 expiry)");

    address public attester;
    mapping(address account => uint64) public verifiedUntil;
    /// @notice Revoked accounts stay out even if someone submits an old signature again.
    mapping(address account => bool) public revoked;
    /// @notice Bourse's own contracts, such as the batchers, which hold shares between steps.
    mapping(address account => bool) public isSystemContract;

    event AttesterChanged(address indexed attester);
    event Verified(address indexed account, uint64 expiry);
    event RevokedSet(address indexed account, bool revoked);
    event SystemContractSet(address indexed account, bool allowed);

    error InvalidAttester();
    error InvalidSignature();
    error AttestationExpired(uint64 expiry);
    error AttestationNotNewer(uint64 expiry, uint64 current);
    error AccountRevoked(address account);
    error NotAContract(address account);

    constructor(address owner_, address attester_) EIP712("Bourse IdentityRegistry", "1") Ownable(owner_) {
        _setAttester(attester_);
    }

    /// @inheritdoc IIdentityRegistry
    function isVerified(address account) external view returns (bool) {
        return isSystemContract[account] || (!revoked[account] && verifiedUntil[account] > block.timestamp);
    }

    /// @notice Records an attestation. It must end later than the current one, so an old signature can't shorten it.
    function submit(address account, uint64 expiry, bytes calldata signature) external {
        require(!revoked[account], AccountRevoked(account));
        require(expiry > block.timestamp, AttestationExpired(expiry));
        uint64 current = verifiedUntil[account];
        require(expiry > current, AttestationNotNewer(expiry, current));

        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(ATTESTATION_TYPEHASH, account, expiry)));
        require(SignatureChecker.isValidSignatureNow(attester, digest, signature), InvalidSignature());

        verifiedUntil[account] = expiry;
        emit Verified(account, expiry);
    }

    function setAttester(address attester_) external onlyOwner {
        _setAttester(attester_);
    }

    /// @notice Stops an account from sending or receiving shares, or lets it back in.
    function setRevoked(address account, bool revoked_) external onlyOwner {
        revoked[account] = revoked_;
        emit RevokedSet(account, revoked_);
    }

    function setSystemContract(address account, bool allowed) external onlyOwner {
        require(!allowed || account.code.length != 0, NotAContract(account));
        isSystemContract[account] = allowed;
        emit SystemContractSet(account, allowed);
    }

    function _setAttester(address attester_) private {
        require(attester_ != address(0), InvalidAttester());
        attester = attester_;
        emit AttesterChanged(attester_);
    }
}
