// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";
import {ERC7984ObserverAccess} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ObserverAccess.sol";
import {ERC7984Restricted} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984Restricted.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {AccountHistory} from "../access/AccountHistory.sol";
import {IIdentityRegistry} from "../identity/IIdentityRegistry.sol";
import {ConfidentialUSD} from "./ConfidentialUSD.sol";

/// @title Encrypted shares of one asset, and the dividends they earn
/// @notice Wraps a stock token. Only verified addresses can send or receive it. A holder can name an accountant who
/// may read their balance, transfers and dividends.
/// @dev Dividends use a running total per share. It is public, and what each holder is owed is encrypted. Whoever holds
/// a share when a dividend is declared earns it: a buyer from the moment their batch settles, and a seller until their
/// order joins a batch. The owner is the issuer.
contract BourseAsset is
    ZamaMultiChainConfig,
    ERC7984ERC20Wrapper,
    ERC7984Restricted,
    ERC7984ObserverAccess,
    Ownable2Step
{
    using SafeERC20 for IERC20;

    struct Dividend {
        uint64 dollarsPerShare;
        uint64 date;
    }

    /// @notice The scale of `accumulated`, which holds dollars per share with 12 decimals.
    uint64 public constant DIVIDEND_SCALE = 1e12;
    uint256 private constant SHARE = 1e6;

    IIdentityRegistry public immutable registry;
    /// @notice Dividends are paid in encrypted cash, from this contract's own balance.
    ConfidentialUSD public immutable cash;
    AccountHistory private immutable _history;

    /// @notice Everything ever declared for one share.
    uint64 public accumulated;
    /// @notice The value of `accumulated` up to which `owedTo` already counts an account's shares.
    mapping(address account => uint64) public settledAt;
    mapping(address account => euint64) private _owed;
    Dividend[] private _dividends;

    event DividendDeclared(uint64 dollarsPerShare, uint256 funded);
    event DividendClaimed(address indexed account, euint64 amount);

    error InvalidDividend();
    error NothingOwed(address account);
    error OnlySystemContract(address caller);

    constructor(
        address issuer,
        IERC20 stock,
        ConfidentialUSD cash_,
        IIdentityRegistry registry_,
        string memory name_,
        string memory symbol_,
        string memory contractURI_
    ) ERC7984(name_, symbol_, contractURI_) ERC7984ERC20Wrapper(stock) Ownable(issuer) {
        registry = registry_;
        cash = cash_;
        _history = cash_.history();
    }

    /// @notice The holding rule. The registry alone decides, so there is no second list to keep in step.
    function canTransact(address account) public view override returns (bool) {
        return registry.isVerified(account);
    }

    /* ---------- Dividends ---------- */

    /// @notice Declares a dividend, in dollars for one share with 6 decimals. The caller pays for every wrapped share
    /// in test dollars, which is a public number. Anything left over by rounding stays here.
    function declareDividend(uint64 dollarsPerShare) external onlyOwner {
        uint256 funding = Math.mulDiv(inferredTotalSupply(), dollarsPerShare, SHARE, Math.Rounding.Ceil);
        require(funding != 0, InvalidDividend());

        accumulated += dollarsPerShare * (DIVIDEND_SCALE / uint64(SHARE));
        _dividends.push(Dividend(dollarsPerShare, uint64(block.timestamp)));

        IERC20 usd = IERC20(cash.underlying());
        usd.safeTransferFrom(msg.sender, address(this), funding);
        usd.forceApprove(address(cash), funding);
        cash.wrap(address(this), funding);
        emit DividendDeclared(dollarsPerShare, funding);
    }

    /// @notice Sends the caller every dividend they are owed, as encrypted cash.
    function claimDividends() external returns (euint64 paid) {
        _settle(msg.sender);
        euint64 owed = _owed[msg.sender];
        require(FHE.isInitialized(owed), NothingOwed(msg.sender));

        FHE.allowTransient(owed, address(cash));
        paid = cash.confidentialTransfer(msg.sender, owed);
        _setOwed(msg.sender, FHE.sub(owed, paid));
        FHE.allowTransient(paid, address(_history));
        _history.record(msg.sender, AccountHistory.Kind.Dividend, 0, paid);
        emit DividendClaimed(msg.sender, paid);
    }

    /// @notice Lets a batcher pass on dividends declared while it held shares that already belonged to `account`.
    function creditDividend(address account, euint64 amount) external {
        require(registry.isSystemContract(msg.sender), OnlySystemContract(msg.sender));
        require(FHE.isAllowed(amount, msg.sender), ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender));
        _setOwed(account, FHE.add(_owed[account], amount));
    }

    /// @notice What an account is owed up to `settledAt`. The rest is balance × (accumulated − settledAt) ÷
    /// DIVIDEND_SCALE, which the holder can work out from their decrypted balance.
    function owedTo(address account) external view returns (euint64) {
        return _owed[account];
    }

    /// @notice Every dividend declared so far, oldest first.
    function dividends() external view returns (Dividend[] memory) {
        return _dividends;
    }

    /// @dev Counts the shares `account` holds now towards the dividends declared since the last time. Bourse's own
    /// contracts are skipped, because the shares they hold belong to investors.
    function _settle(address account) private {
        uint64 since = accumulated - settledAt[account];
        if (since == 0 || account == address(0) || registry.isSystemContract(account)) return;
        settledAt[account] = accumulated;
        euint64 balance = confidentialBalanceOf(account);
        if (!FHE.isInitialized(balance)) return;
        _setOwed(account, FHE.add(_owed[account], FHE.mulDiv(balance, since, DIVIDEND_SCALE)));
    }

    function _setOwed(address account, euint64 owed) private {
        _owed[account] = owed;
        FHE.allowThis(owed);
        FHE.allow(owed, account);
        address accountant = observer(account);
        if (accountant != address(0)) FHE.allow(owed, accountant);
    }

    /* ---------- Combining the extensions ---------- */

    /// @inheritdoc ERC7984ObserverAccess
    function setObserver(address account, address newObserver) public override {
        super.setObserver(account, newObserver);
        euint64 owed = _owed[account];
        if (newObserver != address(0) && FHE.isInitialized(owed)) FHE.allow(owed, newObserver);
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
    ) internal override(ERC7984ERC20Wrapper, ERC7984Restricted, ERC7984ObserverAccess) returns (euint64) {
        _settle(from);
        _settle(to);
        return super._update(from, to, amount);
    }
}
