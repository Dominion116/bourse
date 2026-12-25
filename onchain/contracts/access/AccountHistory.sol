// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title What each account has done in Bourse
/// @notice One read returns an account's whole history, so nobody needs an indexer or a node that keeps old events.
/// Dates and kinds are public, as they are in the events. Amounts stay encrypted, and only the account can read them.
/// @dev Only Bourse's own contracts write here, and only when the account itself acts or is paid. A writer can be added
/// but never removed, because an investor must always be able to claim.
contract AccountHistory is ZamaMultiChainConfig, Ownable2Step {
    enum Kind {
        Deposit,
        Join,
        PlanJoin,
        Claim,
        TakeBack,
        PlanFund,
        PlanReturn,
        Dividend
    }

    struct Entry {
        /// The contract that wrote it: the cash token, a batcher, the plan vault or an asset.
        address source;
        uint48 at;
        Kind kind;
        /// The batch or the plan it belongs to.
        uint40 ref;
        /// An encrypted amount, except for a deposit. A deposit is public before it is wrapped, so it is a plain number.
        bytes32 amount;
    }

    struct Share {
        address client;
        uint48 since;
    }

    mapping(address source => bool) public isWriter;
    /// @notice When an account last named an accountant.
    mapping(address account => uint48) public sharedSince;

    mapping(address account => Entry[]) private _entriesOf;
    mapping(address accountant => Share[]) private _sharesWith;

    event WriterAdded(address indexed writer);

    error OnlyWriter(address caller);

    modifier onlyWriter() {
        require(isWriter[msg.sender], OnlyWriter(msg.sender));
        _;
    }

    constructor(address owner_) Ownable(owner_) {}

    function addWriter(address writer) external onlyOwner {
        isWriter[writer] = true;
        emit WriterAdded(writer);
    }

    /* ---------- For Bourse's contracts ---------- */

    /// @dev The writer first allows this contract to use `amount`. Keeping that permission lets an investor decrypt
    /// their whole history through this one contract.
    function record(address account, Kind kind, uint256 ref, euint64 amount) external onlyWriter {
        FHE.allowThis(amount);
        _entriesOf[account].push(Entry(msg.sender, uint48(block.timestamp), kind, uint40(ref), euint64.unwrap(amount)));
    }

    function recordDeposit(address account, uint256 amount) external onlyWriter {
        _entriesOf[account].push(Entry(msg.sender, uint48(block.timestamp), Kind.Deposit, 0, bytes32(amount)));
    }

    function recordShare(address client, address accountant) external onlyWriter {
        sharedSince[client] = uint48(block.timestamp);
        _sharesWith[accountant].push(Share(client, uint48(block.timestamp)));
    }

    /* ---------- Views ---------- */

    /// @notice Everything an account has done, oldest first.
    function entriesOf(address account) external view returns (Entry[] memory) {
        return _entriesOf[account];
    }

    /// @notice Everyone who ever named an accountant, oldest first. The cash token's `observer` says who still does.
    function sharesWith(address accountant) external view returns (Share[] memory) {
        return _sharesWith[accountant];
    }
}
