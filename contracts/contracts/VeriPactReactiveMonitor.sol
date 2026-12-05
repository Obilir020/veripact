// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {ISystemContract} from "./reactive-omni/interfaces/ISystemContract.sol";
import {IReactive} from "./reactive-omni/interfaces/IReactive.sol";
import {AbstractReactive} from "./reactive-omni/base/AbstractReactive.sol";

/**
 * @title VeriPactReactiveMonitor
 * @notice Reactive Omni contract on Lasna Testnet (5318007) monitoring VeriPactEscrow
 *         on Base Sepolia (84532) and dispatching callbacks via SYSTEM.requestCallbackV_1_0.
 */
contract VeriPactReactiveMonitor is AbstractReactive {
    uint256 public constant BASE_SEPOLIA_CHAIN_ID = 84532;
    uint64 public constant CALLBACK_GAS_LIMIT = 250_000;
    uint256 public constant DELIVERABLE_SUBMITTED_TOPIC0 =
        uint256(
            keccak256("DeliverableSubmitted(uint256,address,bytes32,string)")
        );

    address public immutable owner;
    address public destinationCallback;

    event CallbackDispatched(
        uint256 indexed dealId,
        address indexed recipient,
        uint256 originTxHash
    );

    constructor(address originEscrow_) payable {
        owner = msg.sender;
        SYSTEM.subscribe(
            BASE_SEPOLIA_CHAIN_ID,
            originEscrow_,
            DELIVERABLE_SUBMITTED_TOPIC0,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE,
            REACTIVE_IGNORE
        );
    }

    function setDestinationCallback(address callback_) external {
        require(msg.sender == owner);
        destinationCallback = callback_;
    }

    function react(LogRecord calldata log_) external override onlySystem {
        address target = destinationCallback;
        if (target == address(0)) return;

        uint256 dealId = log_.topic1;
        (bytes32 deliverableHash, ) = abi.decode(log_.data, (bytes32, string));

        bytes memory payload = abi.encodeWithSignature(
            "onDeliverableSubmitted(address,uint256,bytes32)",
            address(0),
            dealId,
            deliverableHash
        );

        SYSTEM.requestCallbackV_1_0(
            ISystemContract.CallbackConfiguration_V_1_0({
                chainId: BASE_SEPOLIA_CHAIN_ID,
                recipient: target,
                gasLimit: CALLBACK_GAS_LIMIT,
                payload: payload
            })
        );

        emit CallbackDispatched(dealId, target, log_.txHash);
    }
}
