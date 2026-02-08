// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title AllowanceCap
 * @notice A proxy contract that makes unlimited token approvals safe by enforcing spending limits
 * @dev Users approve this contract, then configure caps. Spenders pull through this contract.
 * 
 * Instead of: wallet -> approve(dApp, UNLIMITED)
 * Do this:    wallet -> approve(AllowanceCap, amount)
 *             wallet -> setCap(spender, maxPerTx, maxPerDay)
 *             dApp   -> AllowanceCap.pullFrom(wallet, amount)
 */
contract AllowanceCap is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // The token this cap manages (e.g., USDC)
    IERC20 public immutable token;

    // Spending cap configuration per user per spender
    struct Cap {
        uint256 maxPerTx;      // Maximum amount per single transaction
        uint256 maxPerDay;     // Maximum amount per 24-hour period
        uint256 spentToday;    // Amount spent in current period
        uint256 periodStart;   // Timestamp when current period started
        bool enabled;          // Whether this spender is whitelisted
    }

    // user => spender => Cap
    mapping(address => mapping(address => Cap)) public caps;

    // Emergency freeze per user
    mapping(address => bool) public frozen;

    // Events
    event CapSet(address indexed user, address indexed spender, uint256 maxPerTx, uint256 maxPerDay);
    event CapRevoked(address indexed user, address indexed spender);
    event SpendExecuted(address indexed user, address indexed spender, address indexed recipient, uint256 amount);
    event UserFrozen(address indexed user);
    event UserUnfrozen(address indexed user);

    // Errors
    error SpenderNotEnabled();
    error ExceedsMaxPerTx();
    error ExceedsMaxPerDay();
    error UserIsFrozen();
    error ZeroAddress();
    error ZeroAmount();

    constructor(address _token) Ownable(msg.sender) {
        if (_token == address(0)) revert ZeroAddress();
        token = IERC20(_token);
    }

    /**
     * @notice Set spending cap for a spender
     * @param spender Address allowed to pull tokens
     * @param maxPerTx Maximum tokens per transaction (0 = no limit)
     * @param maxPerDay Maximum tokens per 24h period (0 = no limit)
     */
    function setCap(address spender, uint256 maxPerTx, uint256 maxPerDay) external {
        if (spender == address(0)) revert ZeroAddress();
        
        caps[msg.sender][spender] = Cap({
            maxPerTx: maxPerTx,
            maxPerDay: maxPerDay,
            spentToday: 0,
            periodStart: block.timestamp,
            enabled: true
        });

        emit CapSet(msg.sender, spender, maxPerTx, maxPerDay);
    }

    /**
     * @notice Revoke a spender's access
     * @param spender Address to revoke
     */
    function revokeCap(address spender) external {
        delete caps[msg.sender][spender];
        emit CapRevoked(msg.sender, spender);
    }

    /**
     * @notice Emergency freeze - stop all spending from your account
     */
    function freeze() external {
        frozen[msg.sender] = true;
        emit UserFrozen(msg.sender);
    }

    /**
     * @notice Unfreeze account
     */
    function unfreeze() external {
        frozen[msg.sender] = false;
        emit UserUnfrozen(msg.sender);
    }

    /**
     * @notice Pull tokens from a user (called by approved spender)
     * @param from User to pull from
     * @param to Recipient of tokens
     * @param amount Amount to transfer
     */
    function pullFrom(address from, address to, uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        if (to == address(0)) revert ZeroAddress();
        if (frozen[from]) revert UserIsFrozen();

        Cap storage cap = caps[from][msg.sender];
        if (!cap.enabled) revert SpenderNotEnabled();

        // Check per-tx limit
        if (cap.maxPerTx > 0 && amount > cap.maxPerTx) {
            revert ExceedsMaxPerTx();
        }

        // Reset daily counter if new period
        if (block.timestamp >= cap.periodStart + 1 days) {
            cap.spentToday = 0;
            cap.periodStart = block.timestamp;
        }

        // Check daily limit
        if (cap.maxPerDay > 0 && cap.spentToday + amount > cap.maxPerDay) {
            revert ExceedsMaxPerDay();
        }

        // Update spent amount
        cap.spentToday += amount;

        // Execute transfer
        token.safeTransferFrom(from, to, amount);

        emit SpendExecuted(from, msg.sender, to, amount);
    }

    /**
     * @notice Check remaining daily allowance for a spender
     * @param user Token owner
     * @param spender Approved spender
     * @return remaining Amount still available today
     */
    function remainingDaily(address user, address spender) external view returns (uint256 remaining) {
        Cap storage cap = caps[user][spender];
        if (!cap.enabled) return 0;
        if (cap.maxPerDay == 0) return type(uint256).max; // No limit

        // Check if period reset
        if (block.timestamp >= cap.periodStart + 1 days) {
            return cap.maxPerDay;
        }

        if (cap.spentToday >= cap.maxPerDay) return 0;
        return cap.maxPerDay - cap.spentToday;
    }

    /**
     * @notice Get cap details for a user-spender pair
     * @param user Token owner
     * @param spender Approved spender
     */
    function getCap(address user, address spender) external view returns (
        uint256 maxPerTx,
        uint256 maxPerDay,
        uint256 spentToday,
        uint256 periodStart,
        bool enabled
    ) {
        Cap storage cap = caps[user][spender];
        return (cap.maxPerTx, cap.maxPerDay, cap.spentToday, cap.periodStart, cap.enabled);
    }
}
