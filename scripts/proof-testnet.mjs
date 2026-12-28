// WarungSplit — end-to-end proof on Stellar testnet.
//
// Scenario (a warung group meal, total bill split between friends):
//   1. Friendbot-fund three throwaway testnet accounts: organizer + 2 participants.
//   2. Participant A locks her share (12.5 XLM) as a claimable balance:
//        - organizer may claim BEFORE the deadline  (predicate: beforeAbsoluteTime)
//        - A may reclaim AFTER the deadline         (predicate: not(beforeAbsoluteTime))
//      Organizer claims in time. ✅
//   3. Participant B locks his share with a short deadline and the organizer
//      never claims. After expiry, B reclaims his own share. ✅ (auto-refund path)
//
// Every transaction hash is verified against Horizon before being reported.
// Usage: npm run proof   (writes proof-result.json next to this script's folder)
import {
  Keypair, Horizon, TransactionBuilder, Networks, Operation, Asset, Claimant, BASE_FEE,
} from '@stellar/stellar-sdk';
import { writeFileSync } from 'node:fs';

const server = new Horizon.Server('https://horizon-testnet.stellar.org');
const NET = Networks.TESTNET;
const log = (...a) => console.log(...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function friendbot(kp, label) {
  const res = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error(`friendbot ${label}: HTTP ${res.status}`);
  log(`funded ${label}: ${kp.publicKey()}`);
}

async function submit(kp, ops, label) {
  const account = await server.loadAccount(kp.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NET })
    .addOperation(ops)
    .setTimeout(120)
    .build();
  tx.sign(kp);
  const res = await server.submitTransaction(tx);
  // Verify independently on Horizon (not just the submit response).
  const check = await server.transactions().transaction(res.hash).call();
  if (!check.successful) throw new Error(`${label} tx ${res.hash} not successful on Horizon`);
  log(`${label}: tx ${res.hash} (verified successful on Horizon, ${check.created_at})`);
  return res.hash;
}

async function balanceOf(pub) {
  const acc = await server.loadAccount(pub);
  return acc.balances.find((b) => b.asset_type === 'native').balance;
}

// Create a split-share claimable balance: organizer-before-deadline / payer-after-deadline.
async function lockShare(payer, organizerPub, amount, deadlineUnix, label) {
  const claimants = [
    new Claimant(organizerPub, Claimant.predicateBeforeAbsoluteTime(String(deadlineUnix))),
    new Claimant(payer.publicKey(), Claimant.predicateNot(
      Claimant.predicateBeforeAbsoluteTime(String(deadlineUnix)))),
  ];
  const hash = await submit(payer, Operation.createClaimableBalance({
    asset: Asset.native(), amount, claimants,
  }), label);
  // Find the balance ID via Horizon (sponsor = payer).
  const page = await server.claimableBalances().sponsor(payer.publicKey()).call();
  const rec = page.records.find((r) => r.amount === Number(amount).toFixed(7));
  if (!rec) throw new Error(`${label}: claimable balance not found on Horizon`);
  log(`${label}: claimable balance id ${rec.id}, amount ${rec.amount} XLM, deadline ${new Date(deadlineUnix * 1000).toISOString()}`);
  return { hash, balanceId: rec.id };
}

const organizer = Keypair.random();
const participantA = Keypair.random();
const participantB = Keypair.random();
const result = {
  network: 'Stellar testnet', generated_at: new Date().toISOString(),
  accounts: { organizer: organizer.publicKey(), participantA: participantA.publicKey(), participantB: participantB.publicKey() },
  tx: {},
};

log('== WarungSplit testnet proof ==');
await friendbot(organizer, 'organizer');
await friendbot(participantA, 'participantA');
await friendbot(participantB, 'participantB');

// --- Scenario 1: organizer collects A's share before the deadline ---
const deadlineA = Math.floor(Date.now() / 1000) + 600;
const lockA = await lockShare(participantA, organizer.publicKey(), '12.5', deadlineA, 'A locks share');
result.tx.lockA = lockA.hash; result.balanceIdA = lockA.balanceId;
const orgBefore = await balanceOf(organizer.publicKey());
result.tx.claimA = await submit(organizer,
  Operation.claimClaimableBalance({ balanceId: lockA.balanceId }), 'organizer claims A share');
const orgAfter = await balanceOf(organizer.publicKey());
log(`organizer balance ${orgBefore} -> ${orgAfter} XLM (+12.5 minus fee)`);

// --- Scenario 2: organizer never claims; B reclaims after expiry ---
const deadlineB = Math.floor(Date.now() / 1000) + 30;
const lockB = await lockShare(participantB, organizer.publicKey(), '12.5', deadlineB, 'B locks share (short deadline)');
result.tx.lockB = lockB.hash; result.balanceIdB = lockB.balanceId;
const waitMs = deadlineB * 1000 - Date.now() + 6000;
log(`waiting ${Math.ceil(waitMs / 1000)}s for B deadline to pass...`);
await sleep(Math.max(waitMs, 1000));
const bBefore = await balanceOf(participantB.publicKey());
result.tx.reclaimB = await submit(participantB,
  Operation.claimClaimableBalance({ balanceId: lockB.balanceId }), 'B reclaims own share after expiry');
const bAfter = await balanceOf(participantB.publicKey());
log(`participantB balance ${bBefore} -> ${bAfter} XLM (+12.5 minus fee)`);

result.balances = {
  organizer: await balanceOf(organizer.publicKey()),
  participantA: await balanceOf(participantA.publicKey()),
  participantB: await balanceOf(participantB.publicKey()),
};
result.explorer = Object.fromEntries(Object.entries(result.tx)
  .map(([k, h]) => [k, `https://stellar.expert/explorer/testnet/tx/${h}`]));
writeFileSync(new URL('../proof-result.json', import.meta.url), JSON.stringify(result, null, 2));
log('\nALL STEPS VERIFIED ON HORIZON. proof-result.json written.');
log(JSON.stringify(result.tx, null, 2));
