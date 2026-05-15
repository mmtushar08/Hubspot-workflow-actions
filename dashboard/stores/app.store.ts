import { create } from 'zustand';
import { Conversation, User } from '../types';

interface AppState {
  currentUser: User | null;
  activeConversationId: string | null;
  sidebarCollapsed: boolean;
  unreadTotal: number;

  setCurrentUser: (user: User | null) => void;
  setActiveConversation: (id: string | null) => void;
  toggleSidebar: () => void;
  setUnreadTotal: (count: number) => void;
  incrementUnread: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  currentUser: null,
  activeConversationId: null,
  sidebarCollapsed: false,
  unreadTotal: 0,

  setCurrentUser: (user) => set({ currentUser: user }),
  setActiveConversation: (id) => set({ activeConversationId: id }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setUnreadTotal: (count) => set({ unreadTotal: count }),
  incrementUnread: () => set((s) => ({ unreadTotal: s.unreadTotal + 1 })),
}));

interface ConversationUIState {
  filter: {
    status?: string;
    assignedUserId?: string;
    search: string;
  };
  setFilter: (patch: Partial<ConversationUIState['filter']>) => void;
  resetFilter: () => void;
}

export const useConversationStore = create<ConversationUIState>((set) => ({
  filter: { search: '' },
  setFilter: (patch) => set((s) => ({ filter: { ...s.filter, ...patch } })),
  resetFilter: () => set({ filter: { search: '' } }),
}));

interface MessageDraftState {
  drafts: Record<string, string>;
  setDraft: (conversationId: string, text: string) => void;
  clearDraft: (conversationId: string) => void;
}

export const useMessageDraftStore = create<MessageDraftState>((set) => ({
  drafts: {},
  setDraft: (id, text) => set((s) => ({ drafts: { ...s.drafts, [id]: text } })),
  clearDraft: (id) =>
    set((s) => {
      const drafts = { ...s.drafts };
      delete drafts[id];
      return { drafts };
    }),
}));
