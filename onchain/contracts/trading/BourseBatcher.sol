// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {euint64} from "@fhevm/solidity/lib/FHE.sol";
import {BatcherConfidential} from "@openzeppelin/confidential-contracts/finance/BatcherConfidential.sol";
import {IERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/interfaces/IERC7984ERC20Wrapper.sol";
import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IIdentityRegistry} from "../identity/IIdentityRegistry.sol";
import {OracleVenue} from "../venue/OracleVenue.sol";

/// @title Orders for one asset, traded together so that only their total is public
/// @notice An investor joins by sending encrypted tokens here with `confidentialTransferAndCall`. Anyone can settle a
/// batch: `dispatchBatch` closes it, `dispatchBatchCallback` trades its decrypted total, and `claim` pays each investor.
/// @dev The minimum batch size makes it harder to single out one investor, but it is not a guarantee. An order can be
/// for zero without anyone knowing, and a lone order still settles once the window ends.
abstract contract BourseBatcher is ZamaMultiChainConfig, BatcherConfidential {
    struct Info {
        uint64 closesAt;
        uint64 dispatchedAt;
        uint32 investors;
        uint64 total;
    }

    /// @notice A batch with this many investors can settle before its window ends.
    uint32 public constant MIN_INVESTORS = 3;
    /// @notice If a closed batch still can't trade after this long, it is canceled and everyone can take back what they
    /// put in.
    uint64 public constant CANCEL_AFTER = 1 hours;

    OracleVenue public immutable venue;
    IIdentityRegistry public immutable registry;
    /// @notice How long a batch stays open, counted from its first order.
    uint64 public immutable window;

    mapping(uint256 batchId => Info) private _info;
    mapping(uint256 batchId => mapping(address account => bool)) public hasJoined;
    mapping(address account => uint256[]) private _batchesOf;

    event BatchOpened(uint256 indexed batchId, uint64 closesAt);
    event BatchTraded(uint256 indexed batchId, uint64 total, uint256 output);

    error NotVerified(address account);
    error BatchMovedOn(uint256 expected, uint256 current);
    error BatchNotReady(uint256 batchId, uint32 investors, uint64 closesAt);
    error OnlyCanceledBatch(uint256 batchId);

    constructor(OracleVenue venue_, IIdentityRegistry registry_, uint64 window_) {
        venue = venue_;
        registry = registry_;
        window = window_;
        SafeERC20.forceApprove(IERC20(fromToken().underlying()), address(venue_), type(uint256).max);
    }

    /// @notice What anyone can see about a batch. `closesAt` is zero until someone joins, and `total` is zero until it
    /// has traded.
    function batchInfo(uint256 batchId) external view returns (Info memory) {
        return _info[batchId];
    }

    /// @notice The batches an account has joined, oldest first.
    function batchesOf(address account) external view returns (uint256[] memory) {
        return _batchesOf[account];
    }

    /// @dev The default of 6 decimals would price one dollar of a $341 share at 0.002930, and round away up to 0.03%
    /// of an order.
    function exchangeRateDecimals() public pure override returns (uint8) {
        return 12;
    }

    /// @notice Closes the current batch once it has enough investors or its window has ended.
    function dispatchBatch() public override {
        uint256 batchId = currentBatchId();
        Info storage info = _info[batchId];
        bool ready = info.investors >= MIN_INVESTORS || (info.investors != 0 && block.timestamp >= info.closesAt);
        require(ready, BatchNotReady(batchId, info.investors, info.closesAt));
        info.dispatchedAt = uint64(block.timestamp);
        super.dispatchBatch();
    }

    /// @notice Returns the caller's deposit from a canceled batch. An open batch can't be left, because the change in
    /// its total could give away the amount.
    function quit(uint256 batchId) public override returns (euint64) {
        require(batchState(batchId) == BatchState.Canceled, OnlyCanceledBatch(batchId));
        return super.quit(batchId);
    }

    /// @dev Works out who is joining. The base contract's receive function can't be overridden, so the transfer's
    /// `data` is read from the call itself. The token wrote that call, so its layout can be trusted.
    function _join(address from, euint64 amount) internal override returns (euint64) {
        (, , , bytes memory data) = abi.decode(msg.data[4:], (address, address, bytes32, bytes));
        uint256 batchId = currentBatchId();
        address investor = _investorFor(from, data);
        if (investor == from && data.length != 0) {
            uint256 expected = abi.decode(data, (uint256));
            require(expected == batchId, BatchMovedOn(expected, batchId));
        }
        require(registry.isVerified(investor), NotVerified(investor));

        if (!hasJoined[batchId][investor]) {
            hasJoined[batchId][investor] = true;
            _batchesOf[investor].push(batchId);
            Info storage info = _info[batchId];
            if (info.investors++ == 0) {
                info.closesAt = uint64(block.timestamp) + window;
                emit BatchOpened(batchId, info.closesAt);
            }
        }
        return super._join(investor, amount);
    }

    /// @dev Who an order belongs to. It is the sender, unless a subclass knows better.
    function _investorFor(address from, bytes memory) internal view virtual returns (address) {
        return from;
    }

    /// @dev Trades the whole batch. If the venue refuses, for example because the price is too old, the call reverts and
    /// can be repeated. After `CANCEL_AFTER` the batch is canceled instead, so deposits are never stuck.
    function _executeRoute(uint256 batchId, uint256 amount) internal override returns (ExecuteOutcome) {
        try this.trade(amount) returns (uint256 output) {
            // A batch worth less than the smallest unit would have a price of zero, which can never settle.
            if (output == 0) return ExecuteOutcome.Cancel;
            _info[batchId].total = uint64(amount);
            _onTraded(batchId);
            emit BatchTraded(batchId, uint64(amount), output);
            return ExecuteOutcome.Complete;
        } catch (bytes memory reason) {
            if (block.timestamp >= _info[batchId].dispatchedAt + CANCEL_AFTER) return ExecuteOutcome.Cancel;
            assembly ("memory-safe") {
                revert(add(32, reason), mload(reason))
            }
        }
    }

    /// @dev Only this contract can call it. It is external so that a failed trade can be caught as a whole.
    /// @return output What the batch gets, in units of the encrypted token. It is zero if nothing was traded.
    function trade(uint256 amount) external returns (uint256 output) {
        require(msg.sender == address(this), Unauthorized());
        uint256 rate = toToken().rate();
        uint256 amountIn = amount * fromToken().rate();
        if (_quote(amountIn) < rate) return 0;
        return _trade(amountIn) / rate;
    }

    function _quote(uint256 amountIn) internal view virtual returns (uint256);

    function _trade(uint256 amountIn) internal virtual returns (uint256);

    function _onTraded(uint256 batchId) internal virtual {}
}
