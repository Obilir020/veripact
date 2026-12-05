// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {IPayable} from "./reactive-omni/interfaces/IPayable.sol";
import {AbstractCallback} from "./reactive-omni/base/AbstractCallback.sol";

/**
 * @title VeriPactCallbackReceiver
 * @notice Destination callback contract on Base Sepolia (84532) receiving real-time
 *         cross-chain callbacks from VeriPactReactiveMonitor on Reactive Lasna (5318007).
 * @dev Uses block.timestamp (never block counts) to respect Base Sepolia 200ms Flashblocks.
 */
contract VeriPactCallbackReceiver is AbstractCallback {
    address public immutable escrowContract;
    uint256 public totalCallbacksReceived;

    mapping(uint256 => bytes32) public latestQueuedDeliverable;
    mapping(uint256 => uint64) public latestQueuedTimestamp;

    event ReactiveAuditQueued(
        uint256 indexed dealId,
        bytes32 deliverableHash,
        uint64 dispatchedAt,
        uint256 callbackIndex
    );

    constructor(
        IPayable callbackProxy_,
        address reactiveMonitor_,
        address escrowContract_
    ) payable AbstractCallback(callbackProxy_, reactiveMonitor_) {
        escrowContract = escrowContract_;
    }

    function onDeliverableSubmitted(
        address reactiveSender_,
        uint256 dealId,
        bytes32 deliverableHash
    ) external onlyServiceProvider onlyCallbackSender(reactiveSender_) {
        unchecked {
            ++totalCallbacksReceived;
        }
        uint64 nowTs = uint64(block.timestamp);
        latestQueuedDeliverable[dealId] = deliverableHash;
        latestQueuedTimestamp[dealId] = nowTs;

        emit ReactiveAuditQueued(
            dealId,
            deliverableHash,
            nowTs,
            totalCallbacksReceived
        );
    }
}
