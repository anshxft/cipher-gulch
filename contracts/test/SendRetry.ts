import { expect } from "chai";

import { isRetryableSend, withDeadline, withRetry } from "../scripts/retry";

const noSleep = async () => {};

describe("sending a transaction through a lagging RPC", () => {
  it("tries again when a node that is behind reports a revert", () => {
    expect(isRetryableSend(new Error("execution reverted"))).to.equal(true);
    expect(isRetryableSend(new Error("header not found"))).to.equal(true);
    expect(isRetryableSend(new Error("nonce too low"))).to.equal(true);
  });

  it("does not send again once a transaction was mined and failed", () => {
    expect(isRetryableSend(Object.assign(new Error("transaction execution reverted"), { receipt: { status: 0 } }))).to.equal(false);
    expect(isRetryableSend(new Error("insufficient funds for gas"))).to.equal(false);
  });

  it("gives up after the last delay", async () => {
    let calls = 0;
    const flaky = async () => {
      calls += 1;
      if (calls < 3) throw new Error("execution reverted");
      return "ok";
    };
    expect(await withRetry(flaky, isRetryableSend, [1, 1, 1], noSleep)).to.equal("ok");
    calls = -10;
    await expect(withRetry(flaky, isRetryableSend, [1], noSleep)).to.be.rejectedWith("execution reverted");
  });

  it("frees the queue when the chain never answers, without asking for a second send", async () => {
    const stuck = withDeadline(new Promise(() => {}), 5);
    await expect(stuck).to.be.rejectedWith("gave up waiting");
    const error = await stuck.catch((e: Error) => e);
    expect(isRetryableSend(error)).to.equal(false);
    expect(await withDeadline(Promise.resolve(7), 1000)).to.equal(7);
  });
});
