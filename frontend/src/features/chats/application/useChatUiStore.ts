import { create } from "zustand";
import type { ManagedChannel, VipMembership } from "@/features/channels/infrastructure/channelApi";
import type { Message, VipModalState } from "../domain/types";

export interface ChatUiData {
  editText: string;
  vipModal: VipModalState | null;
  channels: ManagedChannel[];
  isSubmitting: boolean;
  userMemberships: VipMembership[];
  showUserVipPopover: boolean;
  deleteMessageTargetId: number | null;
  selectedMessageIds: number[];
  isSelectionMode: boolean;
  organizeModalOpen: boolean;
  previewModalMsg: Message | null;
  broadcastModalOpen: boolean;
  isIngestionModalOpen: boolean;
  isFeedWatcherModalOpen: boolean;
  forwardModalOpen: boolean;
  forwardMessageIds: number[];
  profileModalOpen: boolean;
  inviteUrlToJoin: string | null;
  highlightedMessageId: number | null;
  hashtagModalOpen: boolean;
  hashtagModalTargetMsgId: number | null;
  inChatSearchQuery: string | null;
  inChatSearchMatches: number[];
  inChatSearchIndex: number;
  pinnedMessage: Message | null;
  pinConfirmTargetMsg: Message | null;
}

export const initialChatUiState: ChatUiData = {
  editText: "",
  vipModal: null,
  channels: [],
  isSubmitting: false,
  userMemberships: [],
  showUserVipPopover: false,
  deleteMessageTargetId: null,
  selectedMessageIds: [],
  isSelectionMode: false,
  organizeModalOpen: false,
  previewModalMsg: null,
  broadcastModalOpen: false,
  isIngestionModalOpen: false,
  isFeedWatcherModalOpen: false,
  forwardModalOpen: false,
  forwardMessageIds: [],
  profileModalOpen: false,
  inviteUrlToJoin: null,
  highlightedMessageId: null,
  hashtagModalOpen: false,
  hashtagModalTargetMsgId: null,
  inChatSearchQuery: null,
  inChatSearchMatches: [],
  inChatSearchIndex: 0,
  pinnedMessage: null,
  pinConfirmTargetMsg: null,
};

interface ChatUiActions {
  /** Functional updater, drop-in replacement for the former `useState` setter. */
  setViewState: (updater: (prev: ChatUiData) => ChatUiData) => void;
  resetUi: () => void;
}

export type ChatUiState = ChatUiData & ChatUiActions;

const pickData = (state: ChatUiState): ChatUiData => {
  const { setViewState: _setViewState, resetUi: _resetUi, ...data } = state;
  return data;
};

export const useChatUiStore = create<ChatUiState>((set, get) => ({
  ...initialChatUiState,
  setViewState: (updater) => set(updater(pickData(get()))),
  resetUi: () => set({ ...initialChatUiState }),
}));
