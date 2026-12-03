import { ethers, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  const aiOracleAddress = process.env.AI_ORACLE_ADDRESS || deployer.address;
  const treasuryAddress = process.env.TREASURY_ADDRESS || deployer.address;

  console.log(`\n🚀 Deploying VeriPact ($VPACT) Protocol on ${network.name} (chainId: ${chainId})`);
  console.log(`   Deployer:  ${deployer.address}`);
  console.log(`   AI Oracle: ${aiOracleAddress}`);
  console.log(`   Treasury:  ${treasuryAddress}\n`);

  // 1. Deploy PactToken ($VPACT)
  const PactToken = await ethers.getContractFactory("PactToken");
  const pact = await PactToken.deploy(deployer.address, deployer.address);
  await pact.waitForDeployment();
  const pactAddress = await pact.getAddress();
  console.log(`✅ PactToken ($VPACT):    ${pactAddress}`);

  // 2. Deploy MockUSDC (for Testnets & Local Judge Sandbox)
  const MockUSDC = await ethers.getContractFactory("MockUSDC");
  const usdc = await MockUSDC.deploy(deployer.address);
  await usdc.waitForDeployment();
  const usdcAddress = await usdc.getAddress();
  console.log(`✅ MockUSDC (Testnet):    ${usdcAddress}`);

  // 3. Deploy JudgeFaucet & fund with 5,000,000 VPACT + USDC minter role
  const JudgeFaucet = await ethers.getContractFactory("JudgeFaucet");
  const faucet = await JudgeFaucet.deploy(pactAddress, usdcAddress, deployer.address);
  await faucet.waitForDeployment();
  const faucetAddress = await faucet.getAddress();
  await (await usdc.setMinter(faucetAddress, true)).wait();
  await (await pact.transfer(faucetAddress, ethers.parseEther("5000000"))).wait();
  console.log(`✅ JudgeFaucet:           ${faucetAddress} (Funded with 5M VPACT + USDC Minter)`);

  // 4. Deploy RealYieldStaking
  const RealYieldStaking = await ethers.getContractFactory("RealYieldStaking");
  const staking = await RealYieldStaking.deploy(pactAddress, usdcAddress, deployer.address);
  await staking.waitForDeployment();
  const stakingAddress = await staking.getAddress();
  console.log(`✅ RealYieldStaking:      ${stakingAddress}`);

  // 5. Deploy VeriPactEscrow
  const VeriPactEscrow = await ethers.getContractFactory("VeriPactEscrow");
  const escrow = await VeriPactEscrow.deploy(
    pactAddress,
    stakingAddress,
    aiOracleAddress,
    treasuryAddress,
    deployer.address
  );
  await escrow.waitForDeployment();
  const escrowAddress = await escrow.getAddress();
  await (await staking.setEscrowContract(escrowAddress)).wait();
  console.log(`✅ VeriPactEscrow:        ${escrowAddress}`);

  // Export deployed addresses for the Next.js Web3 Frontend
  const deploymentInfo = {
    network: network.name,
    chainId,
    deployedAt: new Date().toISOString(),
    contracts: {
      PactToken: pactAddress,
      MockUSDC: usdcAddress,
      JudgeFaucet: faucetAddress,
      RealYieldStaking: stakingAddress,
      VeriPactEscrow: escrowAddress,
    },
    aiOracleSigner: aiOracleAddress,
  };

  const outDir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, `${network.name}.json`),
    JSON.stringify(deploymentInfo, null, 2)
  );

  // Also sync into web/src/lib/deployments.json if web folder exists
  const webLibDir = path.join(__dirname, "..", "..", "web", "src", "lib");
  fs.mkdirSync(webLibDir, { recursive: true });
  const webDeployPath = path.join(webLibDir, "deployments.json");
  let allDeployments: Record<string, unknown> = {};
  if (fs.existsSync(webDeployPath)) {
    try {
      allDeployments = JSON.parse(fs.readFileSync(webDeployPath, "utf8"));
    } catch {
      allDeployments = {};
    }
  }
  allDeployments[String(chainId)] = deploymentInfo;
  fs.writeFileSync(webDeployPath, JSON.stringify(allDeployments, null, 2));

  console.log(`\n📦 Deployment manifest saved to contracts/deployments/${network.name}.json`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
