const hre = require("hardhat");

async function main() {
  // USDC addresses
  const USDC_ADDRESSES = {
    "base-sepolia": "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    "ethereum-sepolia": "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238"
  };

  const network = hre.network.name;
  const usdcAddress = USDC_ADDRESSES[network];

  if (!usdcAddress) {
    throw new Error(`No USDC address configured for network: ${network}`);
  }

  console.log(`\nDeploying AllowanceCap to ${network}...`);
  console.log(`USDC address: ${usdcAddress}`);

  const AllowanceCap = await hre.ethers.getContractFactory("AllowanceCap");
  const allowanceCap = await AllowanceCap.deploy(usdcAddress);

  await allowanceCap.waitForDeployment();
  const address = await allowanceCap.getAddress();

  console.log(`\n✅ AllowanceCap deployed to: ${address}`);
  console.log(`\nVerify on explorer:`);
  console.log(`npx hardhat verify --network ${network} ${address} ${usdcAddress}`);

  // Log usage instructions
  console.log(`\n📖 Usage:`);
  console.log(`1. Approve AllowanceCap to spend your USDC:`);
  console.log(`   USDC.approve(${address}, amount)`);
  console.log(`2. Set spending cap for a spender:`);
  console.log(`   AllowanceCap.setCap(spenderAddress, maxPerTx, maxPerDay)`);
  console.log(`3. Spender pulls tokens:`);
  console.log(`   AllowanceCap.pullFrom(yourAddress, recipientAddress, amount)`);

  return address;
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
