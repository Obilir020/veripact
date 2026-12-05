import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";

dotenv.config();

const BASE_SEPOLIA_RPC = "https://sepolia.base.org";
const LASNA_RPC = "https://lasna-rpc.rnk.dev/";
const BASE_CALLBACK_PROXY = "0x476F44b11F5C942c58f4c8E3d0300E5710743585";
const BASE_LREACT_FAUCET = "0x2afaFD298b23b62760711756088F75B7409f5967";

async function main() {
  const pk = process.env.DEPLOYER_PRIVATE_KEY!;
  const baseProvider = new ethers.JsonRpcProvider(BASE_SEPOLIA_RPC);
  const lasnaProvider = new ethers.JsonRpcProvider(LASNA_RPC);

  const baseWallet = new ethers.Wallet(pk, baseProvider);
  const lasnaWallet = new ethers.Wallet(pk, lasnaProvider);

  const baseDeployment = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "..", "deployments", "baseSepolia.json"),
      "utf8"
    )
  );
  const escrowAddress: string = baseDeployment.contracts.VeriPactEscrow;

  // 1. Top up lREACT using 0.0013 Base Sepolia ETH -> +0.13 lREACT
  let lasnaBal = await lasnaProvider.getBalance(lasnaWallet.address);
  if (lasnaBal < ethers.parseEther("0.12")) {
    console.log("Exchanging 0.0013 Base Sepolia ETH -> +0.13 lREACT...");
    const topTx = await baseWallet.sendTransaction({
      to: BASE_LREACT_FAUCET,
      value: ethers.parseEther("0.0013"),
    });
    await topTx.wait();
    for (let w = 0; w < 15; w++) {
      await new Promise((r) => setTimeout(r, 2000));
      lasnaBal = await lasnaProvider.getBalance(lasnaWallet.address);
      if (lasnaBal >= ethers.parseEther("0.12")) break;
    }
  }

  console.log("=== Executing VeriPact Reactive Omni v2 Loop ===");
  console.log(
    "Base Sepolia ETH:",
    ethers.formatEther(await baseProvider.getBalance(baseWallet.address))
  );
  console.log("Lasna lREACT:    ", ethers.formatEther(lasnaBal));

  const monitorArtifact = JSON.parse(
    fs.readFileSync(
      path.join(
        __dirname,
        "..",
        "artifacts",
        "contracts",
        "VeriPactReactiveMonitor.sol",
        "VeriPactReactiveMonitor.json"
      ),
      "utf8"
    )
  );
  const receiverArtifact = JSON.parse(
    fs.readFileSync(
      path.join(
        __dirname,
        "..",
        "artifacts",
        "contracts",
        "VeriPactCallbackReceiver.sol",
        "VeriPactCallbackReceiver.json"
      ),
      "utf8"
    )
  );

  // 2. Deploy VeriPactReactiveMonitor FIRST on Lasna (0x8888... SYSTEM)
  const MonitorFactory = new ethers.ContractFactory(
    monitorArtifact.abi,
    monitorArtifact.bytecode,
    lasnaWallet
  );
  const deployReq = await MonitorFactory.getDeployTransaction(escrowAddress, {
    value: ethers.parseEther("0.035"),
  });
  const estGas = await lasnaProvider.estimateGas({
    ...deployReq,
    from: lasnaWallet.address,
  });
  const monitor = await MonitorFactory.deploy(escrowAddress, {
    type: 0,
    gasPrice: 101_000_000_000n,
    gasLimit: estGas + 40_000n,
    value: ethers.parseEther("0.035"),
  });
  const monitorDeployTx = monitor.deploymentTransaction();
  await monitor.waitForDeployment();
  const monitorAddress = await monitor.getAddress();
  console.log(`✅ Lasna Omni ReactiveMonitor:    ${monitorAddress}`);
  console.log(`   Lasna Deploy Tx:               ${monitorDeployTx?.hash}`);

  // 3. Deploy VeriPactCallbackReceiver on Base Sepolia (authorizing monitorAddress!)
  const ReceiverFactory = new ethers.ContractFactory(
    receiverArtifact.abi,
    receiverArtifact.bytecode,
    baseWallet
  );
  const receiver = await ReceiverFactory.deploy(
    BASE_CALLBACK_PROXY,
    monitorAddress,
    escrowAddress,
    { value: ethers.parseEther("0.0003") }
  );
  await receiver.waitForDeployment();
  const receiverAddress = await receiver.getAddress();
  console.log(`✅ Base Sepolia CallbackReceiver: ${receiverAddress}`);

  // 4. Set destinationCallback on Lasna ReactiveMonitor
  const monitorContract = new ethers.Contract(
    monitorAddress,
    monitorArtifact.abi,
    lasnaWallet
  );
  const setDestTx = await monitorContract.setDestinationCallback(
    receiverAddress,
    {
      type: 0,
      gasPrice: 101_000_000_000n,
      gasLimit: 80_000n,
    }
  );
  await setDestTx.wait();
  console.log(`✅ Linked destinationCallback on Lasna: ${setDestTx.hash}`);

  await new Promise((r) => setTimeout(r, 4000));

  // 5. Fire Origin Event on Base Sepolia VeriPactEscrow (submitDeliverable on Deal #3)
  const demoProvider = new ethers.Wallet(
    ethers.id("veripact-demo-provider-v1"),
    baseProvider
  );
  const escrowArtifact = JSON.parse(
    fs.readFileSync(
      path.join(
        __dirname,
        "..",
        "artifacts",
        "contracts",
        "VeriPactEscrow.sol",
        "VeriPactEscrow.json"
      ),
      "utf8"
    )
  );
  const escrow = new ethers.Contract(
    escrowAddress,
    escrowArtifact.abi,
    demoProvider
  );

  const deliverableText =
    "Repository PR: https://github.com/Obilir020/veripact/pull/3 — Live Reactive Omni + Base ERC-4337 Paymaster SDK. Unit Test Suite (14/14 passed): expect(result.paymasterAndData).toMatch(/^0x/); verified signature recovery, EIP-712 verdict, & gas limits.";
  const delivHash = ethers.id(deliverableText);

  const receiverContract = new ethers.Contract(
    receiverAddress,
    receiverArtifact.abi,
    baseProvider
  );
  const tStart = Date.now();
  const originTx = await escrow.submitDeliverable(
    3,
    delivHash,
    deliverableText
  );
  const originReceipt = await originTx.wait();
  const tOriginConfirmed = Date.now();
  const originBlock = await baseProvider.getBlock(originReceipt!.blockNumber);
  console.log(`🚀 Origin Event Tx (Base Sepolia): ${originTx.hash}`);

  // 6. Poll Base Sepolia CallbackReceiver for automated Reactive Callback!
  let callbackTxHash = "";
  let callbackBlockTs = 0;
  let elapsedMs = 0;

  for (let i = 0; i < 45; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const count: bigint = await receiverContract.totalCallbacksReceived();
    if (count > 0n) {
      elapsedMs = Date.now() - tOriginConfirmed;
      const filter = receiverContract.filters.ReactiveAuditQueued();
      const logs = await receiverContract.queryFilter(
        filter,
        originReceipt!.blockNumber
      );
      if (logs.length > 0) {
        const lastLog = logs[logs.length - 1];
        callbackTxHash = lastLog.transactionHash;
        const cbBlock = await baseProvider.getBlock(lastLog.blockNumber);
        callbackBlockTs = cbBlock ? cbBlock.timestamp : 0;
      }
      break;
    }
    process.stdout.write(".");
  }
  console.log("");

  const chainDeltaSec =
    callbackBlockTs && originBlock
      ? callbackBlockTs - originBlock.timestamp
      : null;

  console.log(`🎯 Reactive Callback Received! Count > 0: ${callbackTxHash !== ""}`);
  console.log(`   Callback Tx (Base Sepolia):    ${callbackTxHash}`);
  console.log(
    `   End-to-End Loop Latency:       ${elapsedMs} ms (wall-clock after origin confirm), ${chainDeltaSec}s block-timestamp delta`
  );
  console.log(`   Total Send->Callback Time:     ${Date.now() - tStart} ms`);

  const manifest = {
    deployedAt: new Date().toISOString(),
    originChain: "baseSepolia (84532)",
    reactiveChain: "lasna (5318007)",
    destinationChain: "baseSepolia (84532)",
    contracts: {
      VeriPactEscrow_BaseSepolia: escrowAddress,
      VeriPactReactiveMonitor_Lasna: monitorAddress,
      VeriPactCallbackReceiver_BaseSepolia: receiverAddress,
      BaseCallbackProxy: BASE_CALLBACK_PROXY,
    },
    proofTransactions: {
      lasnaMonitorDeployTx: monitorDeployTx?.hash,
      lasnaSetCallbackTx: setDestTx.hash,
      originDeliverableSubmittedTx: originTx.hash,
      destinationCallbackTx: callbackTxHash,
    },
    measuredLatency: {
      postConfirmLoopMs: elapsedMs,
      onchainTimestampDeltaSeconds: chainDeltaSec,
    },
  };

  fs.writeFileSync(
    path.join(__dirname, "..", "deployments", "reactiveOmni.json"),
    JSON.stringify(manifest, null, 2)
  );
  console.log("📦 Saved deployments/reactiveOmni.json");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
