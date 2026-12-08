import { describe, it, expect, beforeEach } from "vitest";
import { useChatUiStore, initialChatUiState } from "../useChatUiStore";
import type { Message } from "../../domain/types";

const msg: Message = {
  id: 1,
  chat_id: 2,
  sender_id: 3,
  sender_name: "x",
  text: "t",
  date: "d",
  is_outgoing: false,
};

describe("useChatUiStore", () => {
  beforeEach(() => {
    useChatUiStore.getState().resetUi();
  });

  it("starts from the documented defaults", () => {
    const s = useChatUiStore.getState();
    expect(s.selectedMessageIds).toEqual([]);
    expect(s.isSelectionMode).toBe(false);
    expect(s.vipModal).toBeNull();
    expect(s.previewModalMsg).toBeNull();
    expect(s.inChatSearchIndex).toBe(0);
    expect(s.hashtagModalTargetMsgId).toBeNull();
  });

  it("setViewState accepts an updater function and merges against the previous state", () => {
    const { setViewState } = useChatUiStore.getState();
    setViewState((prev) => ({ ...prev, selectedMessageIds: [...prev.selectedMessageIds, 5] }));
    setViewState((prev) => ({ ...prev, selectedMessageIds: [...prev.selectedMessageIds, 6] }));
    expect(useChatUiStore.getState().selectedMessageIds).toEqual([5, 6]);
  });

  it("setViewState keeps unrelated fields untouched", () => {
    const { setViewState } = useChatUiStore.getState();
    setViewState((prev) => ({ ...prev, previewModalMsg: msg }));
    setViewState((prev) => ({ ...prev, profileModalOpen: true }));
    const s = useChatUiStore.getState();
    expect(s.previewModalMsg).toBe(msg);
    expect(s.profileModalOpen).toBe(true);
    expect(s.forwardModalOpen).toBe(false);
  });

  it("resetUi restores every field to its initial value", () => {
    const { setViewState, resetUi } = useChatUiStore.getState();
    setViewState((prev) => ({
      ...prev,
      isSelectionMode: true,
      selectedMessageIds: [1, 2],
      pinnedMessage: msg,
      inChatSearchQuery: "#x",
    }));
    resetUi();
    const { setViewState: _a, resetUi: _b, ...data } = useChatUiStore.getState();
    expect(data).toEqual(initialChatUiState);
  });

  it("does not share array state between resets", () => {
    const { setViewState, resetUi } = useChatUiStore.getState();
    setViewState((prev) => ({ ...prev, selectedMessageIds: [9] }));
    resetUi();
    expect(initialChatUiState.selectedMessageIds).toEqual([]);
    expect(useChatUiStore.getState().selectedMessageIds).toEqual([]);
  });
});
