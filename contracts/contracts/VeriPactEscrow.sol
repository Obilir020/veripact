// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

interface IRealYieldStaking {
    function hasFeeDiscount(address user) external view returns (bool);
    function isEligibleJuror(address user) external view returns (bool);
    function getJurorWeight(address user) external view returns (uint256);
    function isRewardToken(address token) external view returns (bool);
    function notifyRewardAmount(
        address rewardToken,
        uint256 amount
    ) external payable;
    function lockJurorStake(address juror, uint64 unlockTimestamp) external;
}

interface IBurnablePact {
    function burn(uint256 value) external;
}

/**
 * @title VeriPactEscrow
 * @notice AI-Verified Onchain Escrow & Decentralized Arbitration Protocol.
 * @dev Combines EIP-712 cryptographic AI deliverable verification, stakeholder timelock
 *      protections, $PACT juror dispute resolution, Real Yield fee sharing (80%), and
 *      automated $PACT burn / buyback treasury routing (20%).
 */
contract VeriPactEscrow is EIP712, ReentrancyGuard, Pausable, Ownable2Step {
    using SafeERC20 for IERC20;

    enum DealStatus {
        None,
        Funded,
        Submitted,
        Disputed,
        Released,
        Refunded
    }

    struct Deal {
        address client;
        address provider;
        address paymentToken; // address(0) for native ETH, else ERC-20
        uint256 amount;
        bytes32 specHash;
        string metadataURI;
        bytes32 deliverableHash;
        string deliverableURI;
        uint64 createdAt;
        uint64 deadline;
        uint64 submittedAt;
        uint8 minAiScore;
        uint8 aiScore;
        bool aiEvaluated;
        string aiReportURI;
        DealStatus status;
    }

    struct Dispute {
        address initiator;
        string reasonURI;
        uint64 votingEndsAt;
        uint256 votesForProvider;
        uint256 votesForClient;
        uint32 voterCount;
        bool resolved;
    }

    error InvalidCounterparty();
    error InvalidAmount();
    error InvalidDeadline();
    error InvalidMinScore();
    error InvalidDealState(DealStatus current);
    error UnauthorizedCaller();
    error DeadlinePassed();
    error DeadlineNotReached();
    error GracePeriodNotElapsed();
    error SignatureExpired();
    error InvalidOracleSignature();
    error JurorNotEligible();
    error JurorConflictOfInterest();
    error AlreadyVoted();
    error VotingStillActive();
    error VotingClosed();
    error EthTransferFailed();
    error ZeroAddress();

    bytes32 public constant AI_VERDICT_TYPEHASH =
        keccak256(
            "AIVerdict(uint256 dealId,bytes32 specHash,bytes32 deliverableHash,uint8 score,string reportURI,uint256 sigDeadline)"
        );

    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant STANDARD_FEE_BPS = 100; // 1.00%
    uint256 public constant DISCOUNT_FEE_BPS = 50; // 0.50% for $PACT stakers
    uint256 public constant DISPUTE_FEE_BPS = 150; // 1.50% when resolved via juror pool
    uint256 public constant REAL_YIELD_SHARE_BPS = 8_000; // 80% to $PACT Stakers, 20% Burn/Treasury

    uint64 public constant AUTO_RELEASE_GRACE_PERIOD = 7 days;
    uint64 public constant DISPUTE_VOTING_PERIOD = 3 days;

    IRealYieldStaking public staking;
    address public immutable pactToken;
    address public aiOracleSigner;
    address public treasury;

    uint256 public nextDealId = 1;
    uint256 public totalVolumeUSDNormalized; // Informational counter for analytics
    uint256 public totalDealsSettled;

    mapping(uint256 => Deal) private deals;
    mapping(uint256 => Dispute) public disputes;
    mapping(uint256 => mapping(address => bool)) public hasVoted;

    event DealCreated(
        uint256 indexed dealId,
        address indexed client,
        address indexed provider,
        address paymentToken,
        uint256 amount,
        uint64 deadline,
        uint8 minAiScore,
        bytes32 specHash,
        string metadataURI
    );

    event DeliverableSubmitted(
        uint256 indexed dealId,
        address indexed provider,
        bytes32 deliverableHash,
        string deliverableURI
    );

    event AIVerificationRecorded(
        uint256 indexed dealId,
        uint8 score,
        bool passed,
        string reportURI
    );

    event DealSettled(
        uint256 indexed dealId,
        address indexed recipient,
        DealStatus finalStatus,
        uint256 payoutAmount,
        uint256 feeCollected
    );

    event DisputeRaised(
        uint256 indexed dealId,
        address indexed initiator,
        string reasonURI,
        uint64 votingEndsAt
    );

    event JurorVoted(
        uint256 indexed dealId,
        address indexed juror,
        bool supportProvider,
        uint256 weight
    );

    event OracleSignerUpdated(address indexed newSigner);
    event TreasuryUpdated(address indexed newTreasury);

    constructor(
        address _pactToken,
        address _staking,
        address _aiOracleSigner,
        address _treasury,
        address initialOwner
    ) EIP712("VeriPactEscrow", "1") Ownable(initialOwner) {
        if (
            _pactToken == address(0) ||
            _staking == address(0) ||
            _aiOracleSigner == address(0) ||
            _treasury == address(0)
        ) revert ZeroAddress();

        pactToken = _pactToken;
        staking = IRealYieldStaking(_staking);
        aiOracleSigner = _aiOracleSigner;
        treasury = _treasury;
    }

    function setAiOracleSigner(address _newSigner) external onlyOwner {
        if (_newSigner == address(0)) revert ZeroAddress();
        aiOracleSigner = _newSigner;
        emit OracleSignerUpdated(_newSigner);
    }

    function setTreasury(address _newTreasury) external onlyOwner {
        if (_newTreasury == address(0)) revert ZeroAddress();
        treasury = _newTreasury;
        emit TreasuryUpdated(_newTreasury);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function getDeal(uint256 dealId) external view returns (Deal memory) {
        return deals[dealId];
    }

    function getApplicableFeeBps(
        address client,
        address provider
    ) public view returns (uint256) {
        if (
            staking.hasFeeDiscount(client) || staking.hasFeeDiscount(provider)
        ) {
            return DISCOUNT_FEE_BPS;
        }
        return STANDARD_FEE_BPS;
    }

    /**
     * @notice Lock ETH or ERC-20 funds in escrow with task specification & AI pass threshold.
     */
    function createDeal(
        address provider,
        address paymentToken,
        uint256 amount,
        uint64 deadline,
        uint8 minAiScore,
        bytes32 specHash,
        string calldata metadataURI
    ) external payable nonReentrant whenNotPaused returns (uint256 dealId) {
        if (provider == address(0) || provider == msg.sender) {
            revert InvalidCounterparty();
        }
        if (amount == 0) revert InvalidAmount();
        if (deadline <= block.timestamp) revert InvalidDeadline();
        if (minAiScore < 50 || minAiScore > 100) revert InvalidMinScore();

        uint256 fundedAmount = amount;
        if (paymentToken == address(0)) {
            if (msg.value != amount) revert InvalidAmount();
        } else {
            if (msg.value != 0) revert InvalidAmount();
            uint256 balBefore = IERC20(paymentToken).balanceOf(address(this));
            IERC20(paymentToken).safeTransferFrom(
                msg.sender,
                address(this),
                amount
            );
            fundedAmount =
                IERC20(paymentToken).balanceOf(address(this)) -
                balBefore;
            if (fundedAmount == 0) revert InvalidAmount();
        }

        dealId = nextDealId++;
        Deal storage d = deals[dealId];
        d.client = msg.sender;
        d.provider = provider;
        d.paymentToken = paymentToken;
        d.amount = fundedAmount;
        d.specHash = specHash;
        d.metadataURI = metadataURI;
        d.createdAt = uint64(block.timestamp);
        d.deadline = deadline;
        d.minAiScore = minAiScore;
        d.status = DealStatus.Funded;

        emit DealCreated(
            dealId,
            msg.sender,
            provider,
            paymentToken,
            fundedAmount,
            deadline,
            minAiScore,
            specHash,
            metadataURI
        );
    }

    /**
     * @notice Provider submits deliverable hash and URI before the deadline.
     *         Can also re-submit an improved deliverable if a prior AI check scored below threshold.
     */
    function submitDeliverable(
        uint256 dealId,
        bytes32 deliverableHash,
        string calldata deliverableURI
    ) external nonReentrant whenNotPaused {
        Deal storage d = deals[dealId];
        if (msg.sender != d.provider) revert UnauthorizedCaller();
        if (
            d.status != DealStatus.Funded && d.status != DealStatus.Submitted
        ) {
            revert InvalidDealState(d.status);
        }
        if (block.timestamp > d.deadline) revert DeadlinePassed();

        d.deliverableHash = deliverableHash;
        d.deliverableURI = deliverableURI;
        d.submittedAt = uint64(block.timestamp);
        d.aiEvaluated = false;
        d.status = DealStatus.Submitted;

        emit DeliverableSubmitted(
            dealId,
            msg.sender,
            deliverableHash,
            deliverableURI
        );
    }

    /**
     * @notice Submit an EIP-712 signed AI evaluation verdict.
     *         Automatically releases funds to provider if score >= minAiScore!
     */
    function verifyAndSettleWithAI(
        uint256 dealId,
        uint8 score,
        string calldata reportURI,
        uint256 sigDeadline,
        bytes calldata signature
    ) external nonReentrant whenNotPaused {
        if (block.timestamp > sigDeadline) revert SignatureExpired();

        Deal storage d = deals[dealId];
        if (d.status != DealStatus.Submitted) revert InvalidDealState(d.status);

        bytes32 structHash = keccak256(
            abi.encode(
                AI_VERDICT_TYPEHASH,
                dealId,
                d.specHash,
                d.deliverableHash,
                score,
                keccak256(bytes(reportURI)),
                sigDeadline
            )
        );
        bytes32 digest = _hashTypedDataV4(structHash);
        address recovered = ECDSA.recover(digest, signature);
        if (recovered != aiOracleSigner) revert InvalidOracleSignature();

        d.aiScore = score;
        d.aiEvaluated = true;
        d.aiReportURI = reportURI;

        bool passed = score >= d.minAiScore;
        emit AIVerificationRecorded(dealId, score, passed, reportURI);

        if (passed) {
            uint256 feeBps = getApplicableFeeBps(d.client, d.provider);
            _settleDeal(dealId, d, d.provider, DealStatus.Released, feeBps);
        }
    }

    /**
     * @notice Client can manually approve and release funds at any point while Funded or Submitted.
     */
    function approveAndRelease(uint256 dealId) external nonReentrant {
        Deal storage d = deals[dealId];
        if (msg.sender != d.client) revert UnauthorizedCaller();
        if (
            d.status != DealStatus.Funded && d.status != DealStatus.Submitted
        ) {
            revert InvalidDealState(d.status);
        }

        uint256 feeBps = getApplicableFeeBps(d.client, d.provider);
        _settleDeal(dealId, d, d.provider, DealStatus.Released, feeBps);
    }

    /**
     * @notice Safety valve 1: Full refund to client if provider misses deadline without submitting.
     */
    function claimExpiredRefund(uint256 dealId) external nonReentrant {
        Deal storage d = deals[dealId];
        if (msg.sender != d.client) revert UnauthorizedCaller();
        if (d.status != DealStatus.Funded) revert InvalidDealState(d.status);
        if (block.timestamp <= d.deadline) revert DeadlineNotReached();

        _settleDeal(dealId, d, d.client, DealStatus.Refunded, 0);
    }

    /**
     * @notice Safety valve 2: Provider can claim release if work was submitted and client/oracle
     *         remained unresponsive for AUTO_RELEASE_GRACE_PERIOD (7 days) without raising a dispute.
     */
    function claimAutoReleaseAfterTimeout(
        uint256 dealId
    ) external nonReentrant {
        Deal storage d = deals[dealId];
        if (msg.sender != d.provider) revert UnauthorizedCaller();
        if (d.status != DealStatus.Submitted) revert InvalidDealState(d.status);
        if (block.timestamp <= d.submittedAt + AUTO_RELEASE_GRACE_PERIOD) {
            revert GracePeriodNotElapsed();
        }

        uint256 feeBps = getApplicableFeeBps(d.client, d.provider);
        _settleDeal(dealId, d, d.provider, DealStatus.Released, feeBps);
    }

    /**
     * @notice Either client or provider can escalate a Submitted deal to $PACT Juror Arbitration.
     */
    function raiseDispute(
        uint256 dealId,
        string calldata reasonURI
    ) external nonReentrant whenNotPaused {
        Deal storage d = deals[dealId];
        if (msg.sender != d.client && msg.sender != d.provider) {
            revert UnauthorizedCaller();
        }
        if (d.status != DealStatus.Submitted) revert InvalidDealState(d.status);

        d.status = DealStatus.Disputed;
        uint64 endsAt = uint64(block.timestamp) + DISPUTE_VOTING_PERIOD;

        Dispute storage disp = disputes[dealId];
        disp.initiator = msg.sender;
        disp.reasonURI = reasonURI;
        disp.votingEndsAt = endsAt;

        emit DisputeRaised(dealId, msg.sender, reasonURI, endsAt);
    }

    /**
     * @notice Eligible $PACT stakers (>= 1,000 PACT) vote on disputed escrows.
     *         Juror's stake is locked until votingEndsAt to prevent Sybil vote-hopping.
     */
    function castJurorVote(
        uint256 dealId,
        bool supportProvider
    ) external nonReentrant whenNotPaused {
        Deal storage d = deals[dealId];
        if (d.status != DealStatus.Disputed) revert InvalidDealState(d.status);

        Dispute storage disp = disputes[dealId];
        if (block.timestamp >= disp.votingEndsAt) revert VotingClosed();
        if (msg.sender == d.client || msg.sender == d.provider) {
            revert JurorConflictOfInterest();
        }
        if (hasVoted[dealId][msg.sender]) revert AlreadyVoted();
        if (!staking.isEligibleJuror(msg.sender)) revert JurorNotEligible();

        uint256 weight = staking.getJurorWeight(msg.sender);
        hasVoted[dealId][msg.sender] = true;

        staking.lockJurorStake(msg.sender, disp.votingEndsAt);

        if (supportProvider) {
            disp.votesForProvider += weight;
        } else {
            disp.votesForClient += weight;
        }
        disp.voterCount += 1;

        emit JurorVoted(dealId, msg.sender, supportProvider, weight);
    }

    /**
     * @notice Finalizes a disputed deal once the voting window closes.
     */
    function resolveDispute(uint256 dealId) external nonReentrant {
        Deal storage d = deals[dealId];
        if (d.status != DealStatus.Disputed) revert InvalidDealState(d.status);

        Dispute storage disp = disputes[dealId];
        if (block.timestamp < disp.votingEndsAt) revert VotingStillActive();

        disp.resolved = true;

        if (
            disp.voterCount > 0 && disp.votesForProvider > disp.votesForClient
        ) {
            _settleDeal(
                dealId,
                d,
                d.provider,
                DealStatus.Released,
                DISPUTE_FEE_BPS
            );
        } else if (disp.voterCount > 0) {
            _settleDeal(
                dealId,
                d,
                d.client,
                DealStatus.Refunded,
                DISPUTE_FEE_BPS
            );
        } else {
            // Zero juror participation fallback: full refund without charging dispute fee
            _settleDeal(dealId, d, d.client, DealStatus.Refunded, 0);
        }
    }

    function _settleDeal(
        uint256 dealId,
        Deal storage d,
        address recipient,
        DealStatus finalStatus,
        uint256 feeBps
    ) internal {
        d.status = finalStatus;
        totalDealsSettled += 1;

        uint256 grossAmount = d.amount;
        uint256 feeAmount = (grossAmount * feeBps) / BPS_DENOMINATOR;
        uint256 netPayout = grossAmount - feeAmount;
        address token = d.paymentToken;

        if (feeAmount > 0) {
            _distributeProtocolFee(token, feeAmount);
        }

        _transferAsset(token, recipient, netPayout);

        emit DealSettled(dealId, recipient, finalStatus, netPayout, feeAmount);
    }

    function _distributeProtocolFee(address token, uint256 feeAmount) internal {
        uint256 yieldShare = (feeAmount * REAL_YIELD_SHARE_BPS) /
            BPS_DENOMINATOR;
        uint256 burnOrTreasuryShare = feeAmount - yieldShare;

        if (yieldShare > 0 && staking.isRewardToken(token)) {
            if (token == address(0)) {
                staking.notifyRewardAmount{value: yieldShare}(
                    address(0),
                    yieldShare
                );
            } else {
                IERC20(token).forceApprove(address(staking), yieldShare);
                staking.notifyRewardAmount(token, yieldShare);
            }
        } else {
            burnOrTreasuryShare = feeAmount;
        }

        if (burnOrTreasuryShare > 0) {
            if (token == pactToken) {
                // Automated deflationary burn when protocol fees are collected in $PACT!
                IBurnablePact(pactToken).burn(burnOrTreasuryShare);
            } else {
                _transferAsset(token, treasury, burnOrTreasuryShare);
            }
        }
    }

    function _transferAsset(
        address token,
        address to,
        uint256 amount
    ) internal {
        if (amount == 0) return;
        if (token == address(0)) {
            (bool ok, ) = to.call{value: amount}("");
            if (!ok) revert EthTransferFailed();
        } else {
            IERC20(token).safeTransfer(to, amount);
        }
    }

    /**
     * @notice EIP-712 domain separator helper for off-chain verifiers & frontend SDK.
     */
    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }
}
