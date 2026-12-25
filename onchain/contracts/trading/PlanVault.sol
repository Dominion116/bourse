// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {AccountHistory} from "../access/AccountHistory.sol";
import {ConfidentialUSD} from "../assets/ConfidentialUSD.sol";

/// @title Plans that invest a fixed amount on a schedule
/// @notice The asset and the schedule are public. The amount and the budget are encrypted. An investor first makes this
/// contract an operator of their cash, so that a plan can take its budget.
/// @dev Inputs come from the investor directly, not through the cash token. An input that arrived through the token
/// would be tied to the token and not to the investor, and anyone could copy it into a plan of their own to read it.
contract PlanVault is ZamaMultiChainConfig, Ownable2Step {
    enum Every {
        Week,
        Fortnight,
        Month
    }

    struct Plan {
        address investor;
        address batcher;
        Every every;
        bool paused;
        bool ended;
        uint64 nextRun;
        euint64 amount;
        euint64 remaining;
    }

    ConfidentialUSD public immutable cash;
    AccountHistory private immutable _history;
    /// @notice Batchers that plans can buy through. One can be added but never removed or replaced.
    mapping(address batcher => bool) public isBatcher;

    Plan[] private _plans;
    mapping(address investor => uint256[]) private _plansOf;

    event BatcherAdded(address indexed batcher);
    event PlanCreated(uint256 indexed planId, address indexed investor, address indexed batcher, Every every);
    event PlanFunded(uint256 indexed planId, euint64 amount);
    event PlanRun(uint256 indexed planId, euint64 spent, uint64 nextRun);
    event PlanPaused(uint256 indexed planId, bool paused);
    event PlanEnded(uint256 indexed planId, euint64 returned);

    error UnknownBatcher(address batcher);
    error UnknownPlan(uint256 planId);
    error NotYourPlan(uint256 planId, address caller);
    error PlanHasEnded(uint256 planId);
    error PlanIsPaused(uint256 planId);
    error PlanNotDue(uint256 planId, uint64 nextRun);

    constructor(address owner_, ConfidentialUSD cash_) Ownable(owner_) {
        cash = cash_;
        _history = cash_.history();
    }

    function addBatcher(address batcher) external onlyOwner {
        isBatcher[batcher] = true;
        emit BatcherAdded(batcher);
    }

    /* ---------- For the investor ---------- */

    /// @notice Creates a plan that can run straight away. If the budget is more than the investor has, it starts empty.
    /// @param proof One proof for both encrypted inputs.
    function createPlan(
        address batcher,
        Every every,
        externalEuint64 amount,
        externalEuint64 budget,
        bytes calldata proof
    ) external returns (uint256 planId) {
        require(isBatcher[batcher], UnknownBatcher(batcher));
        planId = _plans.length;
        euint64 perRun = FHE.fromExternal(amount, proof);
        FHE.allowThis(perRun);
        FHE.allow(perRun, msg.sender);
        _plans.push(
            Plan(msg.sender, batcher, every, false, false, uint64(block.timestamp), perRun, euint64.wrap(0))
        );
        _plansOf[msg.sender].push(planId);
        emit PlanCreated(planId, msg.sender, batcher, every);
        _fund(planId, FHE.fromExternal(budget, proof));
    }

    function topUp(uint256 planId, externalEuint64 amount, bytes calldata proof) external {
        _ownPlan(planId);
        _fund(planId, FHE.fromExternal(amount, proof));
    }

    /// @notice Pauses or resumes a plan. A plan that was due while it was paused runs once after it resumes.
    function setPaused(uint256 planId, bool paused) external {
        _ownPlan(planId).paused = paused;
        emit PlanPaused(planId, paused);
    }

    /// @notice Ends a plan and returns the whole unspent budget to the investor's cash.
    function endPlan(uint256 planId) external returns (euint64 returned) {
        Plan storage plan = _ownPlan(planId);
        plan.ended = true;
        FHE.allowTransient(plan.remaining, address(cash));
        returned = cash.confidentialTransfer(msg.sender, plan.remaining);
        _setRemaining(plan, FHE.sub(plan.remaining, returned));
        _record(AccountHistory.Kind.PlanReturn, planId, returned);
        emit PlanEnded(planId, returned);
    }

    /* ---------- For the keeper, or anyone ---------- */

    /// @notice Places a plan's next order, once per period. Periods that were missed are skipped, not made up for.
    /// @dev It spends the plan's amount or whatever is left, whichever is smaller. When nothing is left it still joins
    /// with zero, because stopping would tell everyone that the budget has run out.
    function run(uint256 planId) external returns (euint64 spent) {
        Plan storage plan = _plan(planId);
        require(!plan.ended, PlanHasEnded(planId));
        require(!plan.paused, PlanIsPaused(planId));
        require(block.timestamp >= plan.nextRun, PlanNotDue(planId, plan.nextRun));
        uint64 period = _period(plan.every);
        plan.nextRun += period * ((uint64(block.timestamp) - plan.nextRun) / period + 1);

        euint64 spend = FHE.min(plan.amount, plan.remaining);
        FHE.allowTransient(spend, address(cash));
        spent = cash.confidentialTransferAndCall(plan.batcher, spend, abi.encode(plan.investor));
        _setRemaining(plan, FHE.sub(plan.remaining, spent));

        FHE.allow(spent, plan.investor);
        emit PlanRun(planId, spent, plan.nextRun);
    }

    /* ---------- Views ---------- */

    function planCount() external view returns (uint256) {
        return _plans.length;
    }

    function getPlan(uint256 planId) external view returns (Plan memory) {
        return _plan(planId);
    }

    /// @notice Every plan an investor has made, including the ones that ended.
    function plansOf(address investor) external view returns (uint256[] memory) {
        return _plansOf[investor];
    }

    /* ---------- Internals ---------- */

    function _plan(uint256 planId) private view returns (Plan storage) {
        require(planId < _plans.length, UnknownPlan(planId));
        return _plans[planId];
    }

    function _ownPlan(uint256 planId) private view returns (Plan storage plan) {
        plan = _plan(planId);
        require(plan.investor == msg.sender, NotYourPlan(planId, msg.sender));
        require(!plan.ended, PlanHasEnded(planId));
    }

    /// @dev Adds what actually arrived, so the budgets never add up to more than the cash held here.
    function _fund(uint256 planId, euint64 amount) private {
        FHE.allowTransient(amount, address(cash));
        euint64 received = cash.confidentialTransferFrom(msg.sender, address(this), amount);
        Plan storage plan = _plans[planId];
        _setRemaining(plan, FHE.add(plan.remaining, received));
        _record(AccountHistory.Kind.PlanFund, planId, received);
        emit PlanFunded(planId, received);
    }

    function _record(AccountHistory.Kind kind, uint256 planId, euint64 amount) private {
        FHE.allowTransient(amount, address(_history));
        _history.record(msg.sender, kind, planId, amount);
    }

    function _setRemaining(Plan storage plan, euint64 remaining) private {
        plan.remaining = remaining;
        FHE.allowThis(remaining);
        FHE.allow(remaining, plan.investor);
    }

    function _period(Every every) private pure returns (uint64) {
        if (every == Every.Week) return 7 days;
        if (every == Every.Fortnight) return 14 days;
        return 30 days;
    }
}
