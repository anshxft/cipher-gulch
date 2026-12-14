import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";

describe("WinterCouncil", function () {
  this.timeout(120000);
  async function fixture(n = 3) {
    if (!fhevm.isMock) throw Error("Mock only");
    const users = await ethers.getSigners();
    const c = await (await ethers.getContractFactory("WinterCouncil")).deploy();
    const id = ethers.id("expedition");
    const roster = users.slice(0, n).map((u) => u.address);
    await c.create(id, roster);
    const address = await c.getAddress();
    async function vote(i: number, map: number, route: number) {
      const input = await fhevm.createEncryptedInput(address, users[i].address).add8(map).add8(route).encrypt();
      return c.connect(users[i]).vote(id, input.handles[0], input.handles[1], input.inputProof);
    }
    async function publish() {
      const res = await fhevm.publicDecrypt([await c.pending(id)]);
      await c.connect(users[n]).publish(id, res.abiEncodedClearValues, res.decryptionProof);
    }
    return { c, id, users, roster, address, vote, publish };
  }

  it("locks the roster and prevents early reveal, duplicate and outsider votes", async () => {
    const { c, id, roster, vote } = await fixture();
    await expect(c.create(id, roster)).to.be.revertedWith("Invalid squad");
    await expect(c.create(ethers.id("other"), [roster[0], roster[1], roster[1]])).to.be.revertedWith("Invalid member");
    await vote(0, 1, 1);
    await expect(vote(0, 0, 0)).to.be.revertedWith("Ineligible");
    await expect(vote(3, 0, 0)).to.be.revertedWith("Ineligible");
    await expect(c.pending(id)).to.be.revertedWith("Waiting for votes");
  });

  it("bounds votes and resolves ties to snow and west", async () => {
    const { c, id, roster, vote, publish } = await fixture(4);
    for (let i = 0; i < 4; i++) await vote(i, i < 2 ? 255 : 0, i % 2);
    await expect(c.publish(id, "0x", "0x")).to.be.reverted;
    await publish();
    expect((await c.status(id, roster[0])).decision).to.equal(1);
  });

  it("reveals only joint outcomes, checks personal quotas under encryption and publishes once", async () => {
    const { c, id, roster, users, address, vote, publish } = await fixture();
    for (let i = 0; i < 3; i++) await vote(i, i === 0 ? 0 : 1, i === 2 ? 1 : 0);
    await publish();
    const s = await c.status(id, roster[0]);
    expect(s.decision).to.equal(2);
    const read = (i: number) => fhevm.userDecryptEuint(FhevmType.euint8, s.goal, address, users[i]);
    const quota = Number(await read(0));
    expect(quota).within(1, 4);
    let denied = false;
    try {
      await read(1);
    } catch {
      denied = true;
    }
    expect(denied).to.equal(true);
    for (let i = 0; i < 3; i++) {
      await expect(c.pending(id)).to.be.revertedWith("Waiting for reports");
      const val = await fhevm
        .createEncryptedInput(address, roster[i])
        .add8(i === 0 ? quota : i === 1 ? 0 : 4)
        .encrypt();
      const report = () => c.connect(users[i]).report(id, val.handles[0], val.inputProof);
      await report();
      await expect(report()).to.be.revertedWith("Ineligible");
    }
    await publish();
    expect((await c.status(id, roster[0])).completed).to.equal(2);
    await expect(c.pending(id)).to.be.revertedWith("No session");
  });
});
