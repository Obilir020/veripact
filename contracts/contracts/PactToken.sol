// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Burnable} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/**
 * @title PactToken ($VPACT)
 * @notice Non-inflationary utility, arbitration, and Real Yield staking token for VeriPact.
 * @dev Fixed maximum supply of 100,000,000 VPACT minted once at deployment.
 *      Supports EIP-2612 gasless approvals (Permit) and deflationary Buyback & Burn.
 */
contract PactToken is ERC20, ERC20Burnable, ERC20Permit, Ownable2Step {
    error ZeroTreasuryAddress();

    /// @notice Hard-capped maximum supply: 100,000,000 VPACT (18 decimals)
    uint256 public constant MAX_SUPPLY = 100_000_000 * 1e18;

    /// @notice Cumulative amount of VPACT permanently burned via Buyback & Burn
    uint256 public totalBurned;

    event TokensBurned(address indexed burner, uint256 amount);

    constructor(
        address initialTreasury,
        address initialOwner
    )
        ERC20("VeriPact", "VPACT")
        ERC20Permit("VeriPact")
        Ownable(initialOwner)
    {
        if (initialTreasury == address(0)) revert ZeroTreasuryAddress();
        _mint(initialTreasury, MAX_SUPPLY);
    }

    /**
     * @notice Burns PACT from caller and tracks lifetime deflationary burn metrics.
     */
    function burn(uint256 value) public override {
        super.burn(value);
        totalBurned += value;
        emit TokensBurned(_msgSender(), value);
    }

    /**
     * @notice Burns PACT from an approved account and tracks lifetime burn metrics.
     */
    function burnFrom(address account, uint256 value) public override {
        super.burnFrom(account, value);
        totalBurned += value;
        emit TokensBurned(account, value);
    }
}
