import { describe, expect, it } from 'vitest';
import { getBbsOffer } from '../../../src/bbs/bbs.ts';
import { createBbsDoorSession } from '../../../src/bbs/door-session.ts';
import { readContentDir } from '../../../src/content/node.ts';
import { loadContent } from '../../../src/content/validate.ts';
import { createDoorHost } from '../../../src/doors/host.ts';
import { createDoorRegistry } from '../../../src/doors/registry.ts';
import {
  factsOf,
  freshSave,
  openSaveSession,
  writeSave,
  type SaveStorage,
} from '../../../src/progress/save.ts';

const bundled = loadContent(readContentDir('content'));
const registry = createDoorRegistry(bundled.content.doors);
const doorId = 'dead-letter-office';
const doorName = 'DEAD LETTER OFFICE';
const reward = 'dead-letter-office-filed';
const switchboardId = 'night-shift-switchboard';
const switchboardReward = 'night-shift-switchboard-routed';
const switchboardSlot = {
  version: 1,
  payload: {
    locationId: 'switchboard',
    inspectedItemIds: ['beacon-card', 'bridge-card', 'return-card'],
    flags: ['circuit-steady'],
    endingId: 'shift-logged',
  },
};
const receipts = {
  A: { id: 'receipt-a', sequence: 208 },
  B: { id: 'receipt-b', sequence: 205 },
};
const accepted = 'Live packet accepted to the delivery spool.';
const held = 'Duplicate held for review.';
const blocked = 'Unknown or unavailable action.';
const exit = { command: 'EXIT', label: 'EXIT' };
const counterActions = [
  { command: 'READ RECEIPT A', label: 'Read receipt A' },
  { command: 'READ RECEIPT B', label: 'Read receipt B' },
  { command: 'REGISTER', label: 'Visit register desk' },
];
const filingActions = [
  { command: 'FILE PACKET A', label: 'File packet A' },
  { command: 'FILE PACKET B', label: 'File packet B' },
];
const deskActions = [
  { command: 'READ REGISTER', label: 'Read dispatch register' },
  { command: 'COUNTER', label: 'Return to filing counter' },
  exit,
];
const registerLines = [
  'Tray 4 dispatch register',
  'Packet A (208) is live.',
  'Packet B (205) is superseded.',
];

function memorySave(withSwitchboard = false): SaveStorage {
  let bytes: string | null = null;
  const storage = {
    getItem: () => bytes,
    setItem: (_key: string, value: string) => {
      bytes = value;
    },
    removeItem: () => {
      bytes = null;
    },
  };
  const data = freshSave(42);
  data.episodes.push('episode.000');
  data.profile.designation = 'OBS-02FF';
  if (withSwitchboard) {
    data.doorState[switchboardId] = switchboardSlot;
    data.flags.push(switchboardReward);
  }
  expect(writeSave(storage, data)).toBe(true);
  return storage;
}

function openSession(storage: SaveStorage) {
  const { data, persist, status } = openSaveSession(storage, () => 42);
  expect(status).toBe('loaded');
  const offer = getBbsOffer(bundled.content, factsOf(data));
  if (!offer) throw new Error('Expected a Deep Field offer for the saved observer');
  const bbs = createBbsDoorSession(offer, () => data, createDoorHost(registry, data, persist));
  return {
    data,
    screen: bbs.screen,
    async run(command: string) {
      const result = await bbs.dispatch(command);
      if (!result) throw new Error(`Expected a BBS response to ${command}`);
      return result.output.flatMap(({ lines }) => lines);
    },
  };
}

type Session = ReturnType<typeof openSession>;

function counterSlot(endingId: string | null, inspectedItemIds: string[]) {
  return {
    version: 1,
    payload: { locationId: 'counter', inspectedItemIds, flags: [], endingId },
  };
}

async function signIn(session: Session) {
  await session.run('CONNECT');
  expect(await session.run('DESIGNATION')).toContain('DEEP FIELD MAIN MENU');
  expect(session.screen().phase).toBe('menu');
}

async function enterDoor(session: Session) {
  const command = `OPEN ${doorId}`;
  await session.run('DOORS');
  expect(session.screen().phase).toBe('doors');
  expect(session.screen().actions).toContainEqual({ command, label: doorName });
  const lines = await session.run(command);
  expect(session.screen().phase).toBe('door');
  expect(lines).toContain(doorName);
  return lines;
}

async function exitToMenu(session: Session) {
  expect(session.screen().actions).toContainEqual(exit);
  expect(await session.run('EXIT')).toContain('DEEP FIELD MAIN MENU');
  expect(session.screen().phase).toBe('menu');
}

async function readReceipt(session: Session, packet: keyof typeof receipts) {
  expect(await session.run(`READ RECEIPT ${packet}`)).toEqual(
    expect.arrayContaining([
      `Receipt ${packet} claims live release for Tray 4.`,
      `Dispatch sequence ${receipts[packet].sequence}.`,
    ]),
  );
}

describe('Dead Letter Office', () => {
  it.each([
    { first: 'A', second: 'B', endingId: 'packet-filed', result: accepted, withSwitchboard: true },
    { first: 'B', second: 'A', endingId: 'duplicate-held', result: held, withSwitchboard: false },
  ] as const)(
    'files packet $first after reading receipts $first then $second and restores the outcome',
    async ({ first, second, endingId, result, withSwitchboard }) => {
      expect(bundled.errors).toEqual([]);
      const storage = memorySave(withSwitchboard);
      const session = openSession(storage);
      const originalFlags = withSwitchboard ? [switchboardReward] : [];
      const originalSwitchboard = withSwitchboard ? switchboardSlot : undefined;
      const expectedFlags =
        endingId === 'packet-filed' ? [...originalFlags, reward] : originalFlags;
      const filed = counterSlot(endingId, ['receipt-a', 'receipt-b']);
      const counter = [...counterActions, exit];
      const readyToFile = [...counterActions, ...filingActions, exit];
      expect(session.data.doorState[switchboardId]).toEqual(originalSwitchboard);
      expect(session.data.flags).toEqual(originalFlags);

      await signIn(session);
      expect(await enterDoor(session)).toEqual(
        expect.arrayContaining([
          'FILING COUNTER',
          'For the same tray, the later dispatch sequence supersedes the earlier receipt.',
          'Compare both receipts here, or read the dispatch register at the register desk.',
          'Filing closes the case for this save.',
        ]),
      );
      expect(session.screen().actions).toEqual(counter);

      await readReceipt(session, first);
      expect(session.screen().actions).toEqual(counter);
      expect(await session.run(`FILE PACKET ${first}`)).toContain(blocked);
      expect(session.data.doorState[doorId]).toEqual(counterSlot(null, [receipts[first].id]));
      expect(session.data.flags).toEqual(originalFlags);
      await readReceipt(session, second);
      expect(session.screen().actions).toEqual(readyToFile);
      await session.run('REGISTER');
      expect(session.screen().actions).toEqual(deskActions);
      await session.run('COUNTER');
      expect(session.screen().actions).toEqual(readyToFile);

      expect(await session.run(`FILE PACKET ${first}`)).toContain(result);
      expect(session.screen().actions).toEqual(counter);
      expect(session.data.doorState[doorId]).toEqual(filed);
      expect(session.data.doorState[switchboardId]).toEqual(originalSwitchboard);
      expect(session.data.flags).toEqual(expectedFlags);
      await exitToMenu(session);

      expect(await enterDoor(session)).toContain(result);
      expect(session.screen().actions).toEqual(counter);
      expect(session.data.doorState[doorId]).toEqual(filed);
      await exitToMenu(session);

      const restored = openSession(storage);
      await signIn(restored);
      expect(await enterDoor(restored)).toContain(result);
      expect(restored.screen().actions).toEqual(counter);
      expect(restored.data.doorState[doorId]).toEqual(filed);
      for (const { command } of filingActions) {
        expect(await restored.run(command)).toEqual(expect.arrayContaining([blocked, result]));
      }
      expect(restored.data.doorState[doorId]).toEqual(filed);
      await restored.run('REGISTER');
      expect(restored.screen().actions).toEqual(deskActions);
      expect(await restored.run('READ REGISTER')).toEqual(
        expect.arrayContaining([...registerLines, result]),
      );
      expect(await restored.run('COUNTER')).toContain(result);
      expect(restored.screen().actions).toEqual(counter);
      await exitToMenu(restored);

      const { data } = openSession(storage);
      expect(data.doorState[doorId]).toEqual(
        counterSlot(endingId, ['dispatch-register', 'receipt-a', 'receipt-b']),
      );
      expect(data.doorState[switchboardId]).toEqual(originalSwitchboard);
      expect(data.flags).toEqual(expectedFlags);
    },
  );

  it('files packet A using only the dispatch register on a save without Switchboard progress', async () => {
    const storage = memorySave();
    const session = openSession(storage);
    await signIn(session);
    await enterDoor(session);
    expect(await session.run('REGISTER')).toContain('REGISTER DESK');
    expect(session.screen().actions).toEqual(deskActions);
    await session.run('COUNTER');
    expect(session.screen().actions).toEqual([...counterActions, exit]);
    expect(session.data.doorState[doorId]).toEqual(counterSlot(null, []));

    await session.run('REGISTER');
    expect(await session.run('READ REGISTER')).toEqual(expect.arrayContaining(registerLines));
    expect(session.screen().actions).toEqual(deskActions);
    await session.run('COUNTER');
    expect(session.screen().actions).toEqual([...counterActions, ...filingActions, exit]);
    expect(session.data.doorState[doorId]).toEqual(counterSlot(null, ['dispatch-register']));
    expect(await session.run('FILE PACKET A')).toContain(accepted);
    await exitToMenu(session);

    const { data } = openSession(storage);
    expect(data.doorState[doorId]).toEqual(counterSlot('packet-filed', ['dispatch-register']));
    expect(data.doorState[switchboardId]).toBeUndefined();
    expect(data.flags).toEqual([reward]);
  });
});
