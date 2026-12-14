import { expect } from "chai";

import { KEEP_AWAKE_EVERY_MS, keepAwake } from "../scripts/keepAwake";

/** Captures the timer instead of starting one, so a test can fire it by hand. */
function fakeTimer() {
  const timer = { beat: undefined as (() => unknown) | undefined, ms: 0 };
  const every = (beat: () => unknown, ms: number) => Object.assign(timer, { beat, ms });
  return { timer, every };
}

describe("keeping the free server awake", function () {
  it("does nothing without a public address, as on a developer's machine", function () {
    const { timer, every } = fakeTimer();
    const self = keepAwake(undefined, async () => 200, every);
    expect(timer.beat).to.equal(undefined);
    expect(self.last()).to.equal(null);
  });

  it("asks its own health page more often than the host's 15 minute sleep", async function () {
    const { timer, every } = fakeTimer();
    const asked: string[] = [];
    const self = keepAwake(
      "https://x.example",
      async (url) => {
        asked.push(url);
        return 200;
      },
      every,
    );
    expect(timer.ms).to.equal(KEEP_AWAKE_EVERY_MS);
    expect(KEEP_AWAKE_EVERY_MS).to.be.lessThan(15 * 60 * 1000);
    await timer.beat!();
    expect(asked).to.deep.equal(["https://x.example/health"]);
    expect(self.last()?.status).to.equal(200);
  });

  it("records a failed ping instead of letting it take the server down", async function () {
    const { timer, every } = fakeTimer();
    const self = keepAwake("https://x.example", () => Promise.reject(new Error("no network")), every);
    await timer.beat!();
    expect(self.last()?.status).to.equal(0);
  });
});
