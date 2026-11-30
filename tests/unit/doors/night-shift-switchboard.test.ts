import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { getBbsOffer } from '../../../src/bbs/offer.ts';
import { createBbsDoorSession } from '../../../src/bbs/door-session.ts';
import { readContentDir } from '../../../src/content/node.ts';
import { loadContent } from '../../../src/content/validate.ts';
import { createDoorHost } from '../../../src/doors/host.ts';
import { createDoorRegistry } from '../../../src/doors/registry.ts';
import { settleEvents } from '../../../src/progress/events.ts';
import {
  factsOf,
  freshSave,
  openSaveSession,
  writeSave,
  type SaveData,
  type SaveStorage,
} from '../../../src/progress/save.ts';

const doorId = 'night-shift-switchboard';
const reward = 'night-shift-switchboard-routed';
const success = 'Circuit steady. All three callers are connected.';
const ending = 'Shift logged. All three callers routed.';
const unavailable = 'Unknown or unavailable action.';
const correctRoute = 'Beacon / Bridge / Return';
const missingLineTag = "Bridge needs Beacon's line tag.";
const missingBridgeTone = "Return needs Bridge's tone.";
const wrongRoutes = [
  { label: 'Beacon / Return / Bridge', feedback: missingBridgeTone },
  { label: 'Bridge / Beacon / Return', feedback: missingLineTag },
  { label: 'Bridge / Return / Beacon', feedback: missingLineTag },
  { label: 'Return / Beacon / Bridge', feedback: missingBridgeTone },
  { label: 'Return / Bridge / Beacon', feedback: missingBridgeTone },
];

it('routes the callers in Deep Field and preserves one reward after replay', async () => {
  const { content, errors, manifest } = loadContent(readContentDir('content'));
  expect(errors).toEqual([]);
  expect(manifest.entries).toContainEqual({
    kind: 'doors',
    id: doorId,
    file: 'content/doors/night-shift-switchboard.json',
  });

  const registry = createDoorRegistry(content.doors);
  expect(getBbsOffer(content, new Set())).toBeUndefined();
  const admission = new Set(['completed:episode.000']);
  expect(getBbsOffer(content, admission)?.board.id).toBe('deep-field');
  expect(registry.list(admission).map(({ id }) => id)).toContain(doorId);

  let bytes: string | null = null;
  const storage: SaveStorage = {
    getItem: () => bytes,
    setItem: (_key, value) => {
      bytes = value;
    },
    removeItem: () => {
      bytes = null;
    },
  };
  const baseline = freshSave(42);
  baseline.episodes.push('episode.000');
  baseline.profile.designation = 'OBS-02FF';
  baseline.flags.push('unrelated');
  baseline.doorState['relay-trivia'] = { version: 1, payload: 1 };
  const settle = (candidate: SaveData) => settleEvents(content.events, candidate);
  settle(baseline);
  expect(writeSave(storage, baseline)).toBe(true);

  function reload() {
    const saved = openSaveSession(storage, () => 42);
    expect(saved.status).toBe('loaded');
    return saved;
  }

  function rawFlags() {
    assert(bytes, 'Expected serialized save data');
    const saved = JSON.parse(bytes) as Pick<SaveData, 'flags'>;
    return saved.flags;
  }

  async function signIn() {
    const { data, persist } = reload();
    const offer = getBbsOffer(content, factsOf(data));
    assert(offer, 'Expected the Deep Field offer after completing Episode 000');
    const host = createDoorHost(registry, data, persist, settle);
    const bbs = createBbsDoorSession(offer, () => data, host);
    const commands = () => bbs.screen().actions.map(({ command }) => command);

    async function run(command: string) {
      const result = await bbs.dispatch(command);
      assert(result, `Expected a BBS response for ${command}`);
      return result.output.flatMap(({ lines }) => lines);
    }

    async function openDoor() {
      await run('DOORS');
      expect(bbs.screen().phase).toBe('doors');
      const open = `OPEN ${doorId}`;
      expect(commands()).toContain(open);
      const lines = await run(open);
      expect(bbs.screen().phase).toBe('door');
      return lines;
    }

    async function exitToMenu() {
      expect(await run('EXIT')).toContain('DEEP FIELD MAIN MENU');
      expect(bbs.screen().phase).toBe('menu');
      expect(commands()).toContain('DOORS');
    }

    await run('CONNECT');
    await run('DESIGNATION');
    expect(bbs.screen().phase).toBe('menu');
    return { bbs, commands, run, openDoor, exitToMenu };
  }

  const visit = await signIn();
  expect(await visit.openDoor()).toEqual(
    expect.arrayContaining([
      'NIGHT SHIFT SWITCHBOARD',
      'Each caller must receive any signal it needs from an earlier caller in the route.',
    ]),
  );
  const initialActions = visit.bbs.screen().actions;
  expect(visit.commands()).toEqual(
    expect.arrayContaining(['READ BEACON', 'READ BRIDGE', 'READ RETURN', 'EXIT']),
  );
  for (const label of [correctRoute, ...wrongRoutes.map(({ label }) => label)]) {
    expect(initialActions).toContainEqual({ command: label.toUpperCase(), label });
  }
  expect(visit.commands()).not.toContain('LOG SHIFT');
  expect(await visit.run('LOG SHIFT')).toContain(unavailable);
  await visit.exitToMenu();
  await visit.openDoor();

  expect(await visit.run('READ BEACON')).toContain(
    'BEACON: Can start the route. Sends the line tag.',
  );
  expect(await visit.run('READ BRIDGE')).toContain(
    "BRIDGE: Needs Beacon's line tag. Sends the bridge tone.",
  );
  const route = correctRoute.toUpperCase();
  expect(await visit.run(route)).toContain('Read all three line cards before routing the callers.');
  expect(visit.commands()).not.toContain('LOG SHIFT');
  const unrouted = {
    version: 1,
    payload: {
      locationId: 'switchboard',
      inspectedItemIds: ['beacon-card', 'bridge-card', 'return-card'],
      flags: [],
      endingId: null,
    },
  };
  expect(reload().data.doorState[doorId]).toEqual({
    ...unrouted,
    payload: { ...unrouted.payload, inspectedItemIds: ['beacon-card', 'bridge-card'] },
  });
  expect(rawFlags()).not.toContain(reward);
  expect(await visit.run('READ RETURN')).toContain("RETURN: Needs Bridge's tone to reconnect.");

  for (const { label, feedback } of wrongRoutes) {
    const command = label.toUpperCase();
    expect(await visit.run(command), command).toContain(feedback);
    expect(visit.commands(), command).toContain(route);
    expect(visit.commands(), command).not.toContain('LOG SHIFT');
    expect(reload().data.doorState[doorId], command).toEqual(unrouted);
    expect(rawFlags(), command).not.toContain(reward);
  }

  expect(await visit.run(route)).toContain(success);
  expect(visit.commands()).toContain('LOG SHIFT');
  const routed = { ...unrouted, payload: { ...unrouted.payload, flags: ['circuit-steady'] } };
  expect(reload().data.doorState[doorId]).toEqual(routed);
  expect(rawFlags()).not.toContain(reward);

  expect(await visit.run('LOG SHIFT')).toContain(ending);
  const logged = reload().data;
  expect(logged.doorState[doorId]).toEqual({
    ...routed,
    payload: { ...routed.payload, endingId: 'shift-logged' },
  });
  expect(logged.flags).toContain(reward);
  expect(rawFlags().filter((flag) => flag === reward)).toEqual([reward]);
  await visit.exitToMenu();

  const replay = await signIn();
  expect(await replay.openDoor()).toContain(ending);
  expect(reload().data.doorState[doorId]).toEqual(logged.doorState[doorId]);
  expect(replay.bbs.screen().actions).toEqual(initialActions);
  expect(replay.commands()).not.toContain('LOG SHIFT');
  expect(await replay.run('READ BEACON')).toContain(ending);
  expect(await replay.run(route)).toEqual(expect.arrayContaining([success, ending]));
  expect(await replay.run('LOG SHIFT')).toEqual(expect.arrayContaining([unavailable, ending]));
  await replay.exitToMenu();

  const saved = reload().data;
  expect(saved.doorState).toEqual({ ...baseline.doorState, [doorId]: logged.doorState[doorId] });
  expect(saved.episodes).toEqual(baseline.episodes);
  expect(saved.events).toEqual(baseline.events);
  expect(rawFlags()).toEqual([...baseline.flags, reward]);
});
