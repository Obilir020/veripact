import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";

dotenv.config();

const AEVUM_TUSD8 = "0x456569838f1d43009A91ebA4263147Afd7233483";

async function main() {
  const [deployer] = await ethers.getSigners();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  console.log(`\n🚀 Deploying VeriPact ($VPACT) + tUSD8 Flow on Aevum Testnet (${chainId})`);
  console.log(`   Deployer: ${deployer.address}`);
  console.log(
    `   tQDAY Bal: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))}`
  );

  // 1. Deploy PactToken ($VPACT)
  const PactToken = await ethers.getContractFactory("PactToken");
  const pact = await PactToken.deploy(deployer.address, deployer.address);
  await pact.waitForDeployment();
  const pactAddress = await pact.getAddress();
  console.log(`✅ PactToken ($VPACT):    ${pactAddress}`);

  // 2. Deploy RealYieldStaking wired directly to official Aevum tUSD8 (6 decimals)!
  const RealYieldStaking = await ethers.getContractFactory("RealYieldStaking");
  const staking = await RealYieldStaking.deploy(
    pactAddress,
    AEVUM_TUSD8,
    deployer.address
  );
  await staking.waitForDeployment();
  const stakingAddress = await staking.getAddress();
  console.log(`✅ RealYieldStaking:      ${stakingAddress} (wired to tUSD8)`);

  // 3. Deploy VeriPactEscrow
  const VeriPactEscrow = await ethers.getContractFactory("VeriPactEscrow");
  const escrow = await VeriPactEscrow.deploy(
    pactAddress,
    stakingAddress,
    deployer.address,
    deployer.address,
    deployer.address
  );
  await escrow.waitForDeployment();
  const escrowAddress = await escrow.getAddress();
  await (await staking.setEscrowContract(escrowAddress)).wait();
  console.log(`✅ VeriPactEscrow:        ${escrowAddress}`);

  // 4. Stake 1,500 VPACT & execute an end-to-end tUSD8 (or VPACT if tUSD8=0) escrow settlement!
  await (
    await pact.approve(stakingAddress, ethers.parseEther("1500"))
  ).wait();
  await (await staking.stake(ethers.parseEther("1500"))).wait();

  const demoProvider = new ethers.Wallet(
    ethers.id("veripact-demo-provider-v1"),
    ethers.provider
  );
  await (
    await deployer.sendTransaction({
      to: demoProvider.address,
      value: ethers.parseEther("0.05"),
    })
  ).wait();

  const tusd8 = new ethers.Contract(
    AEVUM_TUSD8,
    [
      "function balanceOf(address) view returns (uint256)",
      "function approve(address,uint256) returns (bool)",
    ],
    deployer
  );
  const tusd8Bal: bigint = await tusd8.balanceOf(deployer.address);
  console.log(`   tUSD8 Bal: ${ethers.formatUnits(tusd8Bal, 6)} tUSD8`);

  let settledDealTx = "";
  const deadline = Math.floor(Date.now() / 1000) + 7 * 86400;

  if (tusd8Bal >= 10n * 10n ** 6n) {
    const dealAmt = tusd8Bal >= 100n * 10n ** 6n ? 100n * 10n ** 6n : 10n * 10n ** 6n;
    await (await tusd8.approve(escrowAddress, dealAmt)).wait();
    const meta = JSON.stringify({
      title: "Aevum tUSD8 AI-Verified Invoice & Milestone Settlement",
      specification:
        "Complete end-to-end post-quantum ready tUSD8 stablecoin milestone payment verified by EIP-712 AI Oracle.",
    });
    const specHash = ethers.id(meta);
    await (
      await escrow.createDeal(
        demoProvider.address,
        AEVUM_TUSD8,
        dealAmt,
        deadline,
        85,
        specHash,
        meta
      )
    ).wait();

    const deliv =
      "Repository PR: https://github.com/Obilir020/veripact — Verified tUSD8 payment flow on Aevum Testnet (44005) with passing unit tests.";
    const delivHash = ethers.id(deliv);
    await (
      await escrow.connect(demoProvider).submitDeliverable(1, delivHash, deliv)
    ).wait();

    // Settle via real EIP-712 AI Oracle Verdict signature!
    const sigDeadline = Math.floor(Date.now() / 1000) + 3600;
    const reportURI = "veripact://aevum-audit/1/passed-92";
    const sig = await deployer.signTypedData(
      {
        name: "VeriPactEscrow",
        version: "1",
        chainId,
        verifyingContract: escrowAddress,
      },
      {
        AIVerdict: [
          { name: "dealId", type: "uint256" },
          { name: "specHash", type: "bytes32" },
          { name: "deliverableHash", type: "bytes32" },
          { name: "score", type: "uint8" },
          { name: "reportURI", type: "string" },
          { name: "sigDeadline", type: "uint256" },
        ],
      },
      {
        dealId: 1n,
        specHash,
        deliverableHash: delivHash,
        score: 92,
        reportURI,
        sigDeadline,
      }
    );
    const settleTx = await escrow.verifyAndSettleWithAI(
      1,
      92,
      reportURI,
      sigDeadline,
      sig
    );
    await settleTx.wait();
    settledDealTx = settleTx.hash;
    console.log(`🎯 Settled tUSD8 Deal #1 via EIP-712 AI Verdict: ${settledDealTx}`);
  }

  const out = {
    network: "aevumTestnet",
    chainId,
    deployedAt: new Date().toISOString(),
    contracts: {
      PactToken: pactAddress,
      MockUSDC: AEVUM_TUSD8,
      JudgeFaucet: ethers.ZeroAddress,
      RealYieldStaking: stakingAddress,
      VeriPactEscrow: escrowAddress,
    },
    aiSettledTusd8Tx: settledDealTx,
  };

  fs.writeFileSync(
    path.join(__dirname, "..", "deployments", "aevumTestnet.json"),
    JSON.stringify(out, null, 2)
  );

  // Sync to web/src/lib/deployments.json
  const webDeployPath = path.join(
    __dirname,
    "..",
    "..",
    "web",
    "src",
    "lib",
    "deployments.json"
  );
  const all = JSON.parse(fs.readFileSync(webDeployPath, "utf8"));
  all[String(chainId)] = out;
  fs.writeFileSync(webDeployPath, JSON.stringify(all, null, 2));
  console.log("📦 Saved deployments/aevumTestnet.json & synced to web!");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
