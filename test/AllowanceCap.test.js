const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("AllowanceCap", function () {
  let allowanceCap;
  let mockToken;
  let owner, user, spender, recipient;
  const INITIAL_BALANCE = ethers.parseUnits("10000", 6); // 10k USDC

  beforeEach(async function () {
    [owner, user, spender, recipient] = await ethers.getSigners();

    // Deploy mock ERC20 (simulating USDC)
    const MockToken = await ethers.getContractFactory("MockERC20");
    mockToken = await MockToken.deploy("Mock USDC", "mUSDC", 6);
    await mockToken.waitForDeployment();

    // Mint tokens to user
    await mockToken.mint(user.address, INITIAL_BALANCE);

    // Deploy AllowanceCap
    const AllowanceCap = await ethers.getContractFactory("AllowanceCap");
    allowanceCap = await AllowanceCap.deploy(await mockToken.getAddress());
    await allowanceCap.waitForDeployment();

    // User approves AllowanceCap
    await mockToken.connect(user).approve(await allowanceCap.getAddress(), ethers.MaxUint256);
  });

  describe("Cap Management", function () {
    it("should set a spending cap", async function () {
      const maxPerTx = ethers.parseUnits("100", 6);
      const maxPerDay = ethers.parseUnits("1000", 6);

      await allowanceCap.connect(user).setCap(spender.address, maxPerTx, maxPerDay);

      const cap = await allowanceCap.getCap(user.address, spender.address);
      expect(cap.maxPerTx).to.equal(maxPerTx);
      expect(cap.maxPerDay).to.equal(maxPerDay);
      expect(cap.enabled).to.be.true;
    });

    it("should revoke a cap", async function () {
      await allowanceCap.connect(user).setCap(spender.address, 100, 1000);
      await allowanceCap.connect(user).revokeCap(spender.address);

      const cap = await allowanceCap.getCap(user.address, spender.address);
      expect(cap.enabled).to.be.false;
    });
  });

  describe("Spending Limits", function () {
    beforeEach(async function () {
      // Set caps: 100 USDC per tx, 500 USDC per day
      await allowanceCap.connect(user).setCap(
        spender.address,
        ethers.parseUnits("100", 6),
        ethers.parseUnits("500", 6)
      );
    });

    it("should allow spending within limits", async function () {
      const amount = ethers.parseUnits("50", 6);
      
      await allowanceCap.connect(spender).pullFrom(user.address, recipient.address, amount);

      expect(await mockToken.balanceOf(recipient.address)).to.equal(amount);
    });

    it("should reject spending over per-tx limit", async function () {
      const amount = ethers.parseUnits("150", 6); // Over 100 limit

      await expect(
        allowanceCap.connect(spender).pullFrom(user.address, recipient.address, amount)
      ).to.be.revertedWithCustomError(allowanceCap, "ExceedsMaxPerTx");
    });

    it("should reject spending over daily limit", async function () {
      const amount = ethers.parseUnits("100", 6);

      // First 5 txs should succeed (5 * 100 = 500, at limit)
      for (let i = 0; i < 5; i++) {
        await allowanceCap.connect(spender).pullFrom(user.address, recipient.address, amount);
      }

      // 6th tx should fail
      await expect(
        allowanceCap.connect(spender).pullFrom(user.address, recipient.address, amount)
      ).to.be.revertedWithCustomError(allowanceCap, "ExceedsMaxPerDay");
    });

    it("should reset daily limit after 24 hours", async function () {
      const amount = ethers.parseUnits("100", 6);

      // Spend full daily limit
      for (let i = 0; i < 5; i++) {
        await allowanceCap.connect(spender).pullFrom(user.address, recipient.address, amount);
      }

      // Fast forward 24 hours
      await time.increase(24 * 60 * 60);

      // Should succeed again
      await allowanceCap.connect(spender).pullFrom(user.address, recipient.address, amount);
      expect(await mockToken.balanceOf(recipient.address)).to.equal(ethers.parseUnits("600", 6));
    });
  });

  describe("Emergency Freeze", function () {
    beforeEach(async function () {
      await allowanceCap.connect(user).setCap(spender.address, ethers.parseUnits("100", 6), 0);
    });

    it("should freeze all spending", async function () {
      await allowanceCap.connect(user).freeze();

      await expect(
        allowanceCap.connect(spender).pullFrom(user.address, recipient.address, ethers.parseUnits("10", 6))
      ).to.be.revertedWithCustomError(allowanceCap, "UserIsFrozen");
    });

    it("should allow spending after unfreeze", async function () {
      await allowanceCap.connect(user).freeze();
      await allowanceCap.connect(user).unfreeze();

      const amount = ethers.parseUnits("10", 6);
      await allowanceCap.connect(spender).pullFrom(user.address, recipient.address, amount);
      expect(await mockToken.balanceOf(recipient.address)).to.equal(amount);
    });
  });

  describe("Remaining Daily Allowance", function () {
    it("should return correct remaining allowance", async function () {
      await allowanceCap.connect(user).setCap(
        spender.address,
        ethers.parseUnits("100", 6),
        ethers.parseUnits("500", 6)
      );

      // Spend 200
      await allowanceCap.connect(spender).pullFrom(user.address, recipient.address, ethers.parseUnits("100", 6));
      await allowanceCap.connect(spender).pullFrom(user.address, recipient.address, ethers.parseUnits("100", 6));

      const remaining = await allowanceCap.remainingDaily(user.address, spender.address);
      expect(remaining).to.equal(ethers.parseUnits("300", 6));
    });
  });
});
