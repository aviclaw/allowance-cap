# AllowanceCap 🛡️

A smart contract that makes unlimited token approvals safe by enforcing spending limits on-chain.

**The Problem:** When you approve a dApp to spend your USDC, you typically approve MAX_UINT256 (unlimited). If that contract gets compromised, attackers drain everything.

**The Solution:** Approve AllowanceCap instead. It enforces:
- Maximum per transaction
- Maximum per 24-hour period
- Instant emergency freeze
- Whitelist of allowed spenders

## How It Works

```
Traditional (dangerous):
  Wallet → approve(dApp, UNLIMITED) → dApp can drain everything

With AllowanceCap (safe):
  Wallet → approve(AllowanceCap, amount)
  Wallet → setCap(dApp, 100 USDC per tx, 1000 USDC per day)
  dApp   → AllowanceCap.pullFrom(wallet, recipient, amount)
           ↳ Enforces limits, reverts if exceeded
```

## Features

- **Per-Transaction Limit**: Cap the maximum amount per single pull
- **Daily Limit**: Cap total spending per 24-hour rolling period
- **Emergency Freeze**: Instantly stop all spending with one call
- **Spender Whitelist**: Only approved addresses can pull
- **Audit Trail**: All spends emit events for monitoring

## Installation

```bash
npm install
npx hardhat compile
npx hardhat test
```

## Deployment

```bash
# Set your deployer private key
export DEPLOYER_PRIVATE_KEY=0x...

# Deploy to Base Sepolia
npx hardhat run scripts/deploy.js --network base-sepolia
```

## Usage

### 1. Approve AllowanceCap to spend your USDC

```solidity
USDC.approve(allowanceCapAddress, amount);
```

### 2. Set spending cap for a spender

```solidity
// Allow spender to pull max 100 USDC per tx, max 1000 USDC per day
allowanceCap.setCap(
    spenderAddress,
    100 * 1e6,  // maxPerTx (100 USDC)
    1000 * 1e6  // maxPerDay (1000 USDC)
);
```

### 3. Spender pulls tokens

```solidity
// Spender calls this to move tokens
allowanceCap.pullFrom(userAddress, recipientAddress, amount);
```

### 4. Emergency controls

```solidity
// Instantly freeze all spending
allowanceCap.freeze();

// Resume spending
allowanceCap.unfreeze();

// Revoke a specific spender
allowanceCap.revokeCap(spenderAddress);
```

## Contract Interface

```solidity
// Set spending limits for a spender
function setCap(address spender, uint256 maxPerTx, uint256 maxPerDay) external;

// Revoke spender access
function revokeCap(address spender) external;

// Emergency freeze/unfreeze
function freeze() external;
function unfreeze() external;

// Pull tokens (called by spender)
function pullFrom(address from, address to, uint256 amount) external;

// View functions
function remainingDaily(address user, address spender) external view returns (uint256);
function getCap(address user, address spender) external view returns (...);
```

## Security Considerations

- Uses OpenZeppelin's SafeERC20 and ReentrancyGuard
- No admin functions that can drain user funds
- Each user controls their own caps independently
- Freeze is instant and doesn't require gas-expensive revocations

## For AI Agents

AllowanceCap is designed for autonomous agents that need to approve contracts but want safety limits:

1. Agent approves AllowanceCap for USDC
2. Agent sets conservative caps for each dApp it uses
3. Even if agent's signing key is compromised, damage is limited
4. Human owner can freeze instantly if suspicious activity detected

## License

MIT
