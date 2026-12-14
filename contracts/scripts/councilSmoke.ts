import { FhevmType } from "@fhevm/hardhat-plugin";
import { ethers, fhevm, network } from "hardhat";

/**
 * Three-player check of a deployed WinterCouncil on Sepolia, with known votes and reports so every public result can
 * be checked. Makes three throwaway wallets and gives each a little test ETH from the configured signer.
 *
 *   COUNCIL_ADDRESS=0x... npx hardhat run scripts/councilSmoke.ts --network sepolia
 */
const GAS_MONEY = ethers.parseEther("0.0004");

function expect(label: string, actual: unknown, wanted: unknown) {
  if (String(actual) !== String(wanted)) throw new Error(`${label}: got ${actual}, wanted ${wanted}`);
  console.log(`ok  ${label}: ${actual}`);
}

async function main() {
  if (network.name !== "sepolia") throw new Error("Run with --network sepolia");
  const address = process.env.COUNCIL_ADDRESS;
  if (!address) throw new Error("Set COUNCIL_ADDRESS");
  await fhevm.initializeCLIApi();
  const [funder] = await ethers.getSigners();
  const council = await ethers.getContractAt("WinterCouncil", address, funder);
  const players = [0, 1, 2].map(() => ethers.Wallet.createRandom().connect(ethers.provider));
  for (const p of players) await (await funder.sendTransaction({ to: p.address, value: GAS_MONEY })).wait();

  const id = ethers.hexlify(ethers.randomBytes(32));
  const send = async (label: string, tx: Promise<{ hash: string; wait: () => Promise<unknown> }>) => {
    const sent = await tx;
    await sent.wait();
    console.log(`tx  ${label} ${sent.hash}`);
  };
  await send(
    "create",
    council.connect(players[0]).create(
      id,
      players.map((p) => p.address),
    ),
  );

  // maps 1,1,0 -> Dust Gulch wins; routes 1,0,0 -> west wins; decision = 1 + 1 + 2 * 0 = 2
  const votes = [
    [1, 1],
    [1, 0],
    [0, 0],
  ];
  for (const [i, [map, route]] of votes.entries()) {
    const input = await fhevm.createEncryptedInput(address, players[i].address).add8(map).add8(route).encrypt();
    await send(`vote ${i + 1}`, council.connect(players[i]).vote(id, input.handles[0], input.handles[1], input.inputProof));
  }
  const publish = async (label: string) => {
    const result = await fhevm.publicDecrypt([await council.pending(id)]);
    await send(label, council.connect(players[0]).publish(id, result.abiEncodedClearValues, result.decryptionProof));
  };
  await publish("publish decision");
  expect("public decision", (await council.status(id, players[0].address)).decision, 2);

  const goals: bigint[] = [];
  for (const [i, p] of players.entries()) {
    const handle = (await council.status(id, p.address)).goal;
    goals.push(await fhevm.userDecryptEuint(FhevmType.euint8, handle, address, p));
    console.log(`ok  wallet ${i + 1} decrypted its own goal: ${goals[i]}`);
  }
  let refused = "";
  try {
    const first = (await council.status(id, players[0].address)).goal;
    await fhevm.userDecryptEuint(FhevmType.euint8, first, address, players[1]);
  } catch (e) {
    refused = e instanceof Error ? e.message.slice(0, 140) : String(e);
  }
  if (!refused) throw new Error("another wallet could read a private goal");
  console.log(`ok  another wallet was refused: ${refused}`);

  // visited 4,0,4: the first and third always pass, the second never does
  for (const [i, visited] of [4, 0, 4].entries()) {
    const input = await fhevm.createEncryptedInput(address, players[i].address).add8(visited).encrypt();
    await send(`report ${i + 1}`, council.connect(players[i]).report(id, input.handles[0], input.inputProof));
  }
  await publish("publish total");
  const end = await council.status(id, players[0].address);
  expect("public total of completed goals", end.completed, 2);
  expect("published", end.published, true);
}

main().catch((e) => {
  console.error(String(e?.message ?? e).slice(0, 400));
  process.exit(1);
});
