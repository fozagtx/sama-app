import { BASE_URL } from '@/config/config';
import React, { useEffect, useRef, useCallback, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  View,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  Message,
  loadConversation,
  addMessage,
  clearConversation,
} from '@/services/conversationService';
import { MessageBubble } from '@/components/MessageBubble';
import { TypingIndicator } from '@/components/TypingIndicator';

export default function HomeScreen() {
  const [text, setText] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const flatListRef = useRef<FlatList>(null);

  // Load conversation history on mount
  useEffect(() => {
    loadMessages();
  }, []);

  const loadMessages = useCallback(async () => {
    try {
      const conversation = await loadConversation();
      setMessages(conversation.messages);
    } catch (error) {
      console.error('Error loading messages:', error);
    }
  }, []);

  // Auto-scroll to bottom when new messages are added
  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages]);

  const fetchData = useCallback(async () => {
    const trimmedText = text.trim();
    if (!trimmedText) {
      Alert.alert('Empty Message', 'Please enter a message to send.');
      return;
    }

    setLoading(true);
    setLastError(null);

    try {
      // Add user message to conversation
      const userMessage = await addMessage('user', trimmedText);
      setMessages((prev) => [...prev, userMessage]);
      setText(''); // Clear input immediately after sending

      // Make API request
      const url = `${BASE_URL}/sama`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ prompt: trimmedText }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errText = await response.text();
        const errorMessage = `HTTP ${response.status} (${response.statusText}): ${errText}`;
        setLastError(errorMessage);

        // Add error message to conversation
        const assistantMessage = await addMessage('assistant', `Error: ${errorMessage}`);
        setMessages((prev) => [...prev, assistantMessage]);
        return;
      }

      let data;
      try {
        data = await response.json();
      } catch (error) {
        const rawText = await response.text();
        const errorMessage = `Received non-JSON response: ${rawText}`;
        setLastError(errorMessage);

        const assistantMessage = await addMessage('assistant', errorMessage);
        setMessages((prev) => [...prev, assistantMessage]);
        return;
      }

      // Extract response and add to conversation
      const responseContent =
        data.answers && data.answers.length > 0
          ? data.answers[0]
          : JSON.stringify(data, null, 2);

      const assistantMessage = await addMessage('assistant', responseContent);
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error: any) {
      let errorMessage = '';

      if (error.name === 'AbortError') {
        errorMessage = 'Request timed out. Please try again.';
      } else {
        errorMessage = `An error occurred: ${error?.message || error?.toString()}`;
      }

      setLastError(errorMessage);

      // Add error message to conversation
      const assistantMessage = await addMessage('assistant', `Error: ${errorMessage}`);
      setMessages((prev) => [...prev, assistantMessage]);
    } finally {
      setLoading(false);
    }
  }, [text]);

  const handleClearHistory = useCallback(async () => {
    Alert.alert(
      'Clear Conversation',
      'Are you sure you want to clear all conversation history? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            try {
              await clearConversation();
              setMessages([]);
              setLastError(null);
            } catch (error) {
              console.error('Error clearing conversation:', error);
              Alert.alert('Error', 'Failed to clear conversation history.');
            }
          },
        },
      ]
    );
  }, []);

  const handleRetry = useCallback(() => {
    if (messages.length > 0) {
      const lastUserMessage = [...messages].reverse().find((msg) => msg.role === 'user');
      if (lastUserMessage) {
        setText(lastUserMessage.content);
      }
    }
  }, [messages]);

  const renderMessage = useCallback(({ item }: { item: Message }) => {
    return <MessageBubble message={item} />;
  }, []);

  const renderEmptyComponent = useCallback(() => {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyTitle}>Chat with Sam Altman's Blog</Text>
        <Text style={styles.emptySubtitle}>Ask me anything about Sam's writings and thoughts!</Text>
      </View>
    );
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView
          style={styles.keyboardView}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
        >
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Sam Altman Chat</Text>
            {messages.length > 0 && (
              <TouchableOpacity onPress={handleClearHistory} style={styles.clearButton}>
                <Ionicons name="trash-outline" size={22} color="#AB6400" />
              </TouchableOpacity>
            )}
          </View>

          {/* Messages List */}
          <FlatList
            ref={flatListRef}
            data={messages}
            renderItem={renderMessage}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.messagesList}
            ListEmptyComponent={renderEmptyComponent}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          />

          {/* Typing Indicator */}
          {loading && <TypingIndicator />}

          {/* Error with Retry */}
          {lastError && !loading && (
            <View style={styles.errorContainer}>
              <Text style={styles.errorText}>Failed to send message</Text>
              <TouchableOpacity onPress={handleRetry} style={styles.retryButton}>
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Input Area */}
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              onChangeText={setText}
              value={text}
              placeholder="Ask about Sam's blog..."
              placeholderTextColor="#999"
              multiline
              maxLength={500}
              editable={!loading}
            />
            <TouchableOpacity
              onPress={fetchData}
              style={[styles.sendButton, loading && styles.sendButtonDisabled]}
              disabled={loading || !text.trim()}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Ionicons name="send" size={20} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  keyboardView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
    backgroundColor: '#FFFFFF',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000000',
  },
  clearButton: {
    padding: 4,
  },
  messagesList: {
    paddingVertical: 8,
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingTop: 100,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#AB6400',
    textAlign: 'center',
    marginBottom: 12,
  },
  emptySubtitle: {
    fontSize: 16,
    color: '#666666',
    textAlign: 'center',
  },
  errorContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFE5E5',
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginHorizontal: 12,
    marginBottom: 8,
    borderRadius: 8,
  },
  errorText: {
    color: '#D32F2F',
    fontSize: 14,
    flex: 1,
  },
  retryButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#D32F2F',
    borderRadius: 6,
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  inputContainer: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    alignItems: 'flex-end',
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    backgroundColor: '#F5F5F5',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 16,
    color: '#000000',
    marginRight: 8,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#AB6400',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
});


