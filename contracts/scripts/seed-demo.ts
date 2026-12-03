import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const deployFile = path.join(__dirname, "..", "deployments", "localhost.json");
  if (!fs.existsSync(deployFile)) {
    throw new Error("Run deploy:local before seeding demo data.");
  }
  const deployment = JSON.parse(fs.readFileSync(deployFile, "utf8"));
  const [client, provider, juror] = await ethers.getSigners();

  const pact = await ethers.getContractAt("PactToken", deployment.contracts.PactToken);
  const usdc = await ethers.getContractAt("MockUSDC", deployment.contracts.MockUSDC);
  const staking = await ethers.getContractAt(
    "RealYieldStaking",
    deployment.contracts.RealYieldStaking
  );
  const escrow = await ethers.getContractAt(
    "VeriPactEscrow",
    deployment.contracts.VeriPactEscrow
  );

  // 1. Fund Juror & Client and stake $VPACT
  await (await pact.transfer(juror.address, ethers.parseEther("5000"))).wait();
  await (
    await pact.connect(juror).approve(await staking.getAddress(), ethers.parseEther("2500"))
  ).wait();
  await (await staking.connect(juror).stake(ethers.parseEther("2500"))).wait();

  await (
    await pact.connect(client).approve(await staking.getAddress(), ethers.parseEther("1000"))
  ).wait();
  await (await staking.connect(client).stake(ethers.parseEther("1000"))).wait();

  // 2. Create a 2,500 USDC Demo Escrow Deal & Submit Deliverable
  const amount = 2_500n * 10n ** 6n;
  await (await usdc.connect(client).approve(await escrow.getAddress(), amount)).wait();

  const metadataPayload = JSON.stringify({
    title: "Build TypeScript SDK for Base ERC-4337 Gas Paymaster",
    specification:
      "Deliver a TypeScript module exporting sponsorUserOperation() with viem types, fallback error handling, and unit test suite covering valid sponsorship and signature verification.",
  });
  const specHash = ethers.id(metadataPayload);
  const deadline = Math.floor(Date.now() / 1000) + 7 * 86400;

  await (
    await escrow
      .connect(client)
      .createDeal(
        provider.address,
        await usdc.getAddress(),
        amount,
        deadline,
        85,
        specHash,
        metadataPayload
      )
  ).wait();

  const sampleDeliverable =
    "Repository PR: https://github.com/veripact-labs/paymaster-sdk/pull/14\n\nexport async function sponsorUserOperation(userOp: UserOperation, entryPoint: Address) {\n  if (!userOp.sender) throw new Error('Invalid sender');\n  return await verifyAndSignPaymasterData(userOp, entryPoint);\n}\n\nUnit Test Suite (12/12 passed): expect(result.paymasterAndData).toMatch(/^0x/); verified signature recovery & gas limits.";

  await (
    await escrow
      .connect(provider)
      .submitDeliverable(1, ethers.id(sampleDeliverable), sampleDeliverable)
  ).wait();

  console.log("✅ Demo state seeded: 3,500 VPACT staked + Deal #1 (2,500 USDC) ready for AI verification!");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
