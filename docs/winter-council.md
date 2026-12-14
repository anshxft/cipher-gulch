# Winter Council

This optional Sepolia contract is independent of the game's existing deployments. The verification center for DustLoot works without Council. Council is hidden unless the build has a VITE_COUNCIL_ADDRESS. Never put a signing key in a frontend variable.

## Deployment

Sepolia: `0x983B06b13d5BbDC03793785e15C0F0398f12e308` (source matched on Sourcify). On 14 December 2026, `contracts/scripts/councilSmoke.ts` ran it with three throwaway wallets: known votes gave the expected public decision, each wallet decrypted its own goal, another wallet was refused, and three reports published the expected total.

## Release

1. From contracts, install the locked packages with npm ci and run npx hardhat test test/WinterCouncil.ts. The local FHEVM mock does not test the live coprocessor.
2. Use a dedicated testnet signer in the deployment environment. Run npx hardhat run scripts/deployCouncil.ts --network sepolia from contracts. Record the receipt and check the address, network and source before setting the public build variable.
3. Set VITE_COUNCIL_ADDRESS to that contract and rebuild the frontend from master. Removing the variable and rebuilding hides Council. Existing sessions remain on chain.
4. Test with three different wallets first. Check the public outcome against known votes, verify that another account cannot decrypt the quota, and compare the final group result with the three local outcomes. Test account switching, map reload and a rejected wallet prompt.

## Player flow

Open Zama or With Friends before joining a room. Create a squad with 2–11 other addresses and share the generated squad ID. Each player connects, refreshes and submits two encrypted choices. When all have voted, any member can request a proof and publish the winning map and initial district direction. Ties resolve to Silver Creek and west.

Refresh and load the chosen map. After a map reload reopen Council and decrypt your personal goal. Join the same game room separately. Council does not change room permissions or forcibly switch anyone’s map. Cross eight metres beyond both central axes to enter a district. The first district must be on the selected side. Each of the four districts counts once. Submit your final encrypted count on the results screen. Refresh after all reports and publish the aggregate with a proof.

## Limits

The roster, participation, transaction metadata, winning choices and total successful reports are public. Individual goals are readable by the assigned wallet. No plaintext votes, positions or goals go to the game relay from this feature. Normal multiplayer position updates are unchanged. A small group can infer private information from an outcome. Unanimous completion, for instance, discloses everyone's success.

Participants self-report progress. A proof certifies the computation over those inputs, not gameplay, unique humans or attendance in one room. There is no financial payout. An absent voter or reporter leaves that stage pending. Start another squad to change membership. The tab remembers only the squad ID across reloads. A reload, map change or wallet change clears local mission progress.
