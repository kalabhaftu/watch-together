import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';
import { BlocksRequestError, blocksRequest, readCreatedBlock } from '../blocks/blocks-client';
import type { DirectMessageSummary } from '../../../../../packages/contracts/direct-messages';
import type { ConversationListState } from './use-conversation-list';

export function useBlockDirectMessagePeer({
  selectedConversation,
  setState,
  setFeedback,
  setConversations,
  setSelectedId,
  clearThreadMessages,
  loadConversations,
}: {
  selectedConversation: DirectMessageSummary | null;
  setState: Dispatch<SetStateAction<ConversationListState>>;
  setFeedback: Dispatch<SetStateAction<string>>;
  setConversations: Dispatch<SetStateAction<DirectMessageSummary[]>>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  clearThreadMessages: () => void;
  loadConversations: (silent?: boolean) => Promise<boolean>;
}) {
  const [blocking, setBlocking] = useState(false);

  const blockSelectedUser = useCallback(async () => {
    const conversation = selectedConversation;
    if (!conversation || blocking) return;
    setBlocking(true);
    setFeedback('');
    try {
      const result = await blocksRequest('/api/blocks', 'POST', { userId: conversation.peer.id });
      if (!readCreatedBlock(result)) throw new BlocksRequestError('The block settings service returned an unexpected response.', 502);
      clearThreadMessages();
      setConversations((current) => current.filter((entry) => entry.peer.id !== conversation.peer.id));
      setSelectedId(null);
      setFeedback(`Blocked @${conversation.peer.username}. Your friend links and direct messages are removed; shared room access may still be available.`);
      void loadConversations(true);
    } catch (error) {
      if (error instanceof BlocksRequestError && error.status === 401) setState('signed-out');
      setFeedback(error instanceof BlocksRequestError ? error.message : 'Could not block that account. Try again.');
    } finally {
      setBlocking(false);
    }
  }, [blocking, clearThreadMessages, loadConversations, selectedConversation, setConversations, setFeedback, setSelectedId, setState]);

  return { blocking, blockSelectedUser };
}
