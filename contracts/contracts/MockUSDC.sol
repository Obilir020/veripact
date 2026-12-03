// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title MockUSDC
 * @notice 6-decimal Testnet USDC representation for hackathon judges & testnet demos.
 */
contract MockUSDC is ERC20, ERC20Permit, Ownable {
    mapping(address => bool) public isMinter;

    error UnauthorizedMinter();

    constructor(
        address initialOwner
    )
        ERC20("USD Coin (Testnet)", "USDC")
        ERC20Permit("USD Coin (Testnet)")
        Ownable(initialOwner)
    {
        isMinter[initialOwner] = true;
        _mint(initialOwner, 10_000_000 * 1e6);
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function setMinter(address minter, bool allowed) external onlyOwner {
        isMinter[minter] = allowed;
    }

    function mint(address to, uint256 amount) external {
        if (!isMinter[msg.sender]) revert UnauthorizedMinter();
        _mint(to, amount);
    }
}
