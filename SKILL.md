---
name: allowance-cap
description: Smart contract that makes unlimited USDC approvals safe by enforcing per-tx and daily spending limits on-chain. Essential for agents that need to approve contracts.
---

# AllowanceCap 🛡️

Makes unlimited token approvals safe with on-chain spending limits.

## Quick Start

```bash
# Compile
npx hardhat compile

# Test
npx hardhat test

# Deploy (needs DEPLOYER_PRIVATE_KEY env var)
npx hardhat run scripts/deploy.js --network base-sepolia
```

## User Flow

1. **Approve AllowanceCap** to spend your USDC (instead of approving dApps directly)
2. **Set caps** for each dApp: `setCap(spender, maxPerTx, maxPerDay)`
3. **dApps pull through AllowanceCap**: `pullFrom(user, recipient, amount)`
4. **Emergency freeze**: `freeze()` stops all spending instantly

## Key Functions

| Function | Description |
|----------|-------------|
| `setCap(spender, maxPerTx, maxPerDay)` | Allow spender with limits |
| `revokeCap(spender)` | Remove spender access |
| `freeze()` / `unfreeze()` | Emergency stop/resume |
| `remainingDaily(user, spender)` | Check remaining daily allowance |

## Why This Matters

Agents approving contracts risk unlimited drainage if the contract is compromised. AllowanceCap limits the blast radius.

**Without AllowanceCap**: Compromised contract = all approved tokens gone
**With AllowanceCap**: Compromised contract = max 1 day's limit lost
