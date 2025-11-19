import { File, Paths } from 'expo-file-system';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface Conversation {
  messages: Message[];
}

const conversationFile = new File(Paths.document, 'conversation_history.json');

/**
 * Load conversation history from file
 */
export async function loadConversation(): Promise<Conversation> {
  try {
    if (!conversationFile.exists) {
      return { messages: [] };
    }

    const content = await conversationFile.text();
    const data = JSON.parse(content);
    return data;
  } catch (error) {
    console.error('Error loading conversation:', error);
    return { messages: [] };
  }
}

/**
 * Save conversation history to file
 */
export async function saveConversation(conversation: Conversation): Promise<void> {
  try {
    const content = JSON.stringify(conversation, null, 2);
    await conversationFile.write(content);
  } catch (error) {
    console.error('Error saving conversation:', error);
    throw error;
  }
}

/**
 * Add a new message to the conversation
 */
export async function addMessage(
  role: 'user' | 'assistant',
  content: string
): Promise<Message> {
  const conversation = await loadConversation();

  const newMessage: Message = {
    id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    role,
    content,
    timestamp: Date.now(),
  };

  conversation.messages.push(newMessage);
  await saveConversation(conversation);

  return newMessage;
}

/**
 * Clear all conversation history
 */
export async function clearConversation(): Promise<void> {
  try {
    if (conversationFile.exists) {
      conversationFile.delete();
    }
  } catch (error) {
    console.error('Error clearing conversation:', error);
    throw error;
  }
}

/**
 * Get conversation statistics
 */
export async function getConversationStats(): Promise<{
  messageCount: number;
  firstMessageTimestamp: number | null;
  lastMessageTimestamp: number | null;
}> {
  const conversation = await loadConversation();
  const messages = conversation.messages;

  return {
    messageCount: messages.length,
    firstMessageTimestamp: messages.length > 0 ? messages[0].timestamp : null,
    lastMessageTimestamp: messages.length > 0 ? messages[messages.length - 1].timestamp : null,
  };
}
