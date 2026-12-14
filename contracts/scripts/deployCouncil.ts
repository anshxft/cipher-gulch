import { ethers, network } from "hardhat";

async function main() {
  if (network.name !== "sepolia" || (await ethers.provider.getNetwork()).chainId !== 11155111n)
    throw Error("Select Sepolia for the optional Council deployment");
  if (!process.env.PRIVATE_KEY?.trim()) throw Error("Explicit deployer required; refusing fallback accounts");
  const [signer] = await ethers.getSigners();
  if (!signer) throw Error("Deployer not configured");
  const c = await (await ethers.getContractFactory("WinterCouncil", signer)).deploy();
  console.log("deployTx=" + c.deploymentTransaction()?.hash);
  await c.waitForDeployment();
  console.log("VITE_COUNCIL_ADDRESS=" + (await c.getAddress()));
}
main().catch(() => {
  console.error("Council deployment failed; check the configured Sepolia signer and RPC.");
  process.exitCode = 1;
});
