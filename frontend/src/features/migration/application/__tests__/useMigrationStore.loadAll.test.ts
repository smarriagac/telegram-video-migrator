import { describe, it, expect, vi, beforeEach } from "vitest";
import { useMigrationStore } from "../useMigrationStore";
import { migrationApi } from "../../infrastructure/migrationApi";
import type { ChannelMessageItem } from "../../domain/types";

vi.mock("../../infrastructure/migrationApi", () => ({
  migrationApi: { fetchChannelMessages: vi.fn() },
}));

const fetchPage = migrationApi.fetchChannelMessages as unknown as ReturnType<typeof vi.fn>;

const msg = (id: number): ChannelMessageItem => ({
  id,
  channel_id: 1,
  text: `m${id}`,
  media_type: "text",
  date: "2026-01-01 10:00",
  file_size: null,
  views: null,
  is_migrated: false,
});

/** A channel of `total` messages (ids total..1). Honours limit and offset_id like the backend. */
const channelOf = (total: number) => async (_c: number, limit: number, offsetId?: number) => {
  const start = offsetId ? offsetId - 1 : total;
  const out: ChannelMessageItem[] = [];
  for (let id = start; id >= 1 && out.length < limit; id--) out.push(msg(id));
  return out;
};

const firstPage = (total: number) => Array.from({ length: Math.min(100, total) }, (_, i) => msg(total - i));

const seed = (total: number) =>
  useMigrationStore.setState({
    selectedSourceId: 1,
    selectedTargetId: null,
    channels: [{ id: 1, title: "Origen", username: null, can_post: false, account_id: 1 }],
    sourceMessages: firstPage(total),
    hasMoreMessages: total >= 100,
    isLoadingMoreMessages: false,
    isLoadingAllMessages: false,
    loadAllCancelRequested: false,
  } as never);

const ids = () => useMigrationStore.getState().sourceMessages.map((m) => m.id);

beforeEach(() => {
  fetchPage.mockReset();
});

describe("loadAllSourceMessages", () => {
  it("loads every remaining page until the channel is exhausted, without duplicates or gaps", async () => {
    fetchPage.mockImplementation(channelOf(1030));
    seed(1030);
    await useMigrationStore.getState().loadAllSourceMessages();
    const all = ids();
    expect(all).toHaveLength(1030);
    expect(new Set(all).size).toBe(1030);
    expect(all).toEqual([...all].sort((a, b) => b - a));
    expect(useMigrationStore.getState().hasMoreMessages).toBe(false);
    expect(useMigrationStore.getState().isLoadingAllMessages).toBe(false);
  });

  it("requests each page from the oldest loaded id (no repeated requests)", async () => {
    fetchPage.mockImplementation(channelOf(350));
    seed(350);
    await useMigrationStore.getState().loadAllSourceMessages();
    const offsets = fetchPage.mock.calls.map((c) => c[2]);
    // The last page has 50 items (< 100): that is how the end of the channel is detected.
    expect(offsets).toEqual([251, 151, 51]);
  });

  it("does nothing when there is nothing more to load", async () => {
    seed(40);
    await useMigrationStore.getState().loadAllSourceMessages();
    expect(fetchPage).not.toHaveBeenCalled();
    expect(useMigrationStore.getState().isLoadingAllMessages).toBe(false);
  });

  it("ignores a second call while a load-all is already running", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    fetchPage.mockImplementation(async (...args: [number, number, number?]) => {
      await gate;
      return channelOf(500)(...args);
    });
    seed(500);
    const first = useMigrationStore.getState().loadAllSourceMessages();
    await Promise.resolve();
    expect(useMigrationStore.getState().isLoadingAllMessages).toBe(true);
    const second = useMigrationStore.getState().loadAllSourceMessages();
    release();
    await Promise.all([first, second]);
    expect(new Set(ids()).size).toBe(500);
    // 4 full pages + 1 empty page: with an exact multiple of 100 the end is only known after an empty page.
    expect(fetchPage.mock.calls.length).toBe(5);
  });

  it("stops after the current page when cancelled and keeps what was loaded", async () => {
    let calls = 0;
    fetchPage.mockImplementation(async (...args: [number, number, number?]) => {
      calls += 1;
      if (calls === 2) useMigrationStore.getState().cancelLoadAllMessages();
      return channelOf(2000)(...args);
    });
    seed(2000);
    await useMigrationStore.getState().loadAllSourceMessages();
    expect(calls).toBe(2);
    expect(ids()).toHaveLength(300);
    expect(useMigrationStore.getState().hasMoreMessages).toBe(true);
    expect(useMigrationStore.getState().isLoadingAllMessages).toBe(false);
  });

  it("can be started again after a cancel", async () => {
    fetchPage.mockImplementation(channelOf(300));
    seed(300);
    useMigrationStore.getState().cancelLoadAllMessages();
    await useMigrationStore.getState().loadAllSourceMessages();
    expect(ids()).toHaveLength(300);
  });

  it("stops when a page fails instead of looping, and reports the failure in the log", async () => {
    fetchPage.mockRejectedValue(new Error("FloodWait"));
    seed(1000);
    await useMigrationStore.getState().loadAllSourceMessages();
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(ids()).toHaveLength(100);
    expect(useMigrationStore.getState().isLoadingAllMessages).toBe(false);
    expect(useMigrationStore.getState().logs.some((l) => /Error loading more messages/.test(l.text))).toBe(true);
  });

  it("stops when the user switches to another source channel mid-way", async () => {
    let calls = 0;
    fetchPage.mockImplementation(async (...args: [number, number, number?]) => {
      calls += 1;
      if (calls === 2) useMigrationStore.setState({ selectedSourceId: 99 } as never);
      return channelOf(2000)(...args);
    });
    seed(2000);
    await useMigrationStore.getState().loadAllSourceMessages();
    expect(calls).toBe(2);
    expect(useMigrationStore.getState().isLoadingAllMessages).toBe(false);
  });

  it("never runs away on a bottomless channel: it stops at the safety cap", async () => {
    fetchPage.mockImplementation(async (_c: number, limit: number, offsetId?: number) =>
      Array.from({ length: limit }, (_, i) => msg((offsetId ?? 10_000_000) - 1 - i))
    );
    seed(100);
    await useMigrationStore.getState().loadAllSourceMessages();
    expect(fetchPage.mock.calls.length).toBeLessThanOrEqual(500);
    expect(useMigrationStore.getState().isLoadingAllMessages).toBe(false);
  });
});
