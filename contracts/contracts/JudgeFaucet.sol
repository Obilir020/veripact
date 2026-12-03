// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

interface IMintableUSDC {
    function mint(address to, uint256 amount) external;
}

/**
 * @title JudgeFaucet
 * @notice One-click testnet starter pack for hackathon judges and grant reviewers.
 *         Dispenses 2,500 PACT + 1,000 Testnet USDC so reviewers can immediately test
 *         staking, fee discounts, juror arbitration, and USDC escrows.
 */
contract JudgeFaucet is Ownable {
    using SafeERC20 for IERC20;

    error CooldownActive(uint256 nextClaimTimestamp);
    error InsufficientPactReserve();

    IERC20 public immutable pactToken;
    IMintableUSDC public immutable mockUsdc;

    uint256 public pactDripAmount = 2_500 * 1e18;
    uint256 public usdcDripAmount = 1_000 * 1e6;
    uint256 public cooldownSeconds = 1 hours;

    mapping(address => uint256) public lastClaimedAt;

    event StarterPackClaimed(
        address indexed recipient,
        uint256 pactAmount,
        uint256 usdcAmount
    );

    constructor(
        address _pactToken,
        address _mockUsdc,
        address initialOwner
    ) Ownable(initialOwner) {
        pactToken = IERC20(_pactToken);
        mockUsdc = IMintableUSDC(_mockUsdc);
    }

    function claimStarterPack() external {
        uint256 nextAllowed = lastClaimedAt[msg.sender] + cooldownSeconds;
        if (lastClaimedAt[msg.sender] != 0 && block.timestamp < nextAllowed) {
            revert CooldownActive(nextAllowed);
        }
        if (pactToken.balanceOf(address(this)) < pactDripAmount) {
            revert InsufficientPactReserve();
        }

        lastClaimedAt[msg.sender] = block.timestamp;

        pactToken.safeTransfer(msg.sender, pactDripAmount);
        mockUsdc.mint(msg.sender, usdcDripAmount);

        emit StarterPackClaimed(msg.sender, pactDripAmount, usdcDripAmount);
    }

    function configureDrip(
        uint256 _pactAmount,
        uint256 _usdcAmount,
        uint256 _cooldownSeconds
    ) external onlyOwner {
        pactDripAmount = _pactAmount;
        usdcDripAmount = _usdcAmount;
        cooldownSeconds = _cooldownSeconds;
    }

    function rescueTokens(address token, uint256 amount) external onlyOwner {
        IERC20(token).safeTransfer(msg.sender, amount);
    }
}
