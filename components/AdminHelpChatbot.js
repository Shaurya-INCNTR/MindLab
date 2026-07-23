import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';

const ACCENT_CYAN = '#0284c7';
const DARK_TEXT = '#0f172a';

const GREETING_TEXT =
  "Hi! I'm the Help Assistant. Ask me how to do something in the app, " +
  "or tap a topic below to get started.";

let _messageIdCounter = 0;
const nextMessageId = () => {
  _messageIdCounter += 1;
  return `msg-${_messageIdCounter}`;
};

// Floating help button + chat modal for admins. Pure rule-based FAQ lookup
// against /admin/help-chatbot/* — no LLM, no external API calls.
const AdminHelpChatbot = () => {
  const [visible, setVisible] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [categories, setCategories] = useState([]);
  const [loadingTopics, setLoadingTopics] = useState(false);
  const scrollRef = useRef(null);

  const scrollToEnd = () => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const appendMessage = (msg) => {
    setMessages((prev) => [...prev, msg]);
    scrollToEnd();
  };

  const loadTopics = async () => {
    setLoadingTopics(true);
    try {
      const email = await AsyncStorage.getItem('email');
      const response = await fetch(
        buildApiUrl(`/admin/help-chatbot/topics?email=${encodeURIComponent(email || '')}`)
      );
      const result = await response.json();
      if (response.ok && result.categories) {
        setCategories(result.categories);
      }
    } catch (error) {
      console.error('Error loading help chatbot topics:', error);
    } finally {
      setLoadingTopics(false);
    }
  };

  const openChat = () => {
    setVisible(true);
    if (messages.length === 0) {
      setMessages([{ id: nextMessageId(), sender: 'bot', text: GREETING_TEXT }]);
      loadTopics();
    }
  };

  const closeChat = () => setVisible(false);

  const handleBotResult = (response, result) => {
    if (response.ok) {
      appendMessage({
        id: nextMessageId(),
        sender: 'bot',
        text: result.answer,
        related: result.related || [],
      });
      if (result.matched === false && result.categories) {
        setCategories(result.categories);
      }
    } else {
      appendMessage({
        id: nextMessageId(),
        sender: 'bot',
        text: "Sorry, I couldn't look that up right now.",
      });
    }
  };

  const sendMessage = async (text) => {
    const trimmed = (text || '').trim();
    if (!trimmed || sending) return;
    appendMessage({ id: nextMessageId(), sender: 'user', text: trimmed });
    setInput('');
    setSending(true);
    try {
      const email = await AsyncStorage.getItem('email');
      const response = await fetch(buildApiUrl('/admin/help-chatbot/ask'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, message: trimmed }),
      });
      const result = await response.json();
      handleBotResult(response, result);
    } catch (error) {
      console.error('Error asking help chatbot:', error);
      appendMessage({ id: nextMessageId(), sender: 'bot', text: 'Network error — please try again.' });
    } finally {
      setSending(false);
    }
  };

  const askQuestionById = async (entryId, questionText) => {
    if (sending) return;
    appendMessage({ id: nextMessageId(), sender: 'user', text: questionText });
    setSending(true);
    try {
      const email = await AsyncStorage.getItem('email');
      const response = await fetch(
        buildApiUrl(`/admin/help-chatbot/question/${entryId}?email=${encodeURIComponent(email || '')}`)
      );
      const result = await response.json();
      handleBotResult(response, result);
    } catch (error) {
      console.error('Error asking help chatbot:', error);
      appendMessage({ id: nextMessageId(), sender: 'bot', text: 'Network error — please try again.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <TouchableOpacity style={styles.fab} onPress={openChat} activeOpacity={0.85}>
        <Ionicons name="help-buoy" size={26} color="#fff" />
      </TouchableOpacity>

      <Modal visible={visible} animationType="slide" transparent onRequestClose={closeChat}>
        <View style={styles.overlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.sheet}
          >
            <View style={styles.header}>
              <View style={styles.headerTitleWrap}>
                <Ionicons name="help-buoy" size={20} color="#fff" />
                <Text style={styles.headerTitle}>Help Assistant</Text>
              </View>
              <TouchableOpacity onPress={closeChat} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            <ScrollView
              ref={scrollRef}
              style={styles.messagesArea}
              contentContainerStyle={styles.messagesContent}
              onContentSizeChange={scrollToEnd}
            >
              {messages.map((msg) => (
                <View key={msg.id}>
                  <View style={[styles.bubble, msg.sender === 'user' ? styles.bubbleUser : styles.bubbleBot]}>
                    <Text style={[styles.bubbleText, msg.sender === 'user' && styles.bubbleTextUser]}>
                      {msg.text}
                    </Text>
                  </View>
                  {!!msg.related && msg.related.length > 0 && (
                    <View style={styles.chipRow}>
                      {msg.related.map((rel) => (
                        <TouchableOpacity
                          key={rel.id}
                          style={styles.chip}
                          onPress={() => askQuestionById(rel.id, rel.question)}
                          disabled={sending}
                        >
                          <Text style={styles.chipText}>{rel.question}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              ))}

              {messages.length <= 1 && (
                <View style={styles.topicsWrap}>
                  {loadingTopics ? (
                    <ActivityIndicator color={ACCENT_CYAN} />
                  ) : (
                    categories.map((cat) => (
                      <View key={cat.id} style={styles.categoryBlock}>
                        <Text style={styles.categoryLabel}>{cat.label}</Text>
                        <View style={styles.chipRow}>
                          {cat.sample_questions.map((q) => (
                            <TouchableOpacity
                              key={q.id}
                              style={styles.chip}
                              onPress={() => askQuestionById(q.id, q.question)}
                              disabled={sending}
                            >
                              <Text style={styles.chipText}>{q.question}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    ))
                  )}
                </View>
              )}

              {sending && (
                <View style={[styles.bubble, styles.bubbleBot]}>
                  <ActivityIndicator color={ACCENT_CYAN} size="small" />
                </View>
              )}
            </ScrollView>

            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={input}
                onChangeText={setInput}
                placeholder="Ask a question about the app..."
                placeholderTextColor="#94a3b8"
                onSubmitEditing={() => sendMessage(input)}
                returnKeyType="send"
                editable={!sending}
              />
              <TouchableOpacity
                style={[styles.sendButton, (!input.trim() || sending) && styles.sendButtonDisabled]}
                onPress={() => sendMessage(input)}
                disabled={!input.trim() || sending}
              >
                <Ionicons name="send" size={18} color="#fff" />
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    bottom: Platform.OS === 'web' ? 30 : 20,
    left: Platform.OS === 'web' ? 250 : 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: ACCENT_CYAN,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: ACCENT_CYAN,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 100,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    height: 540,
    maxHeight: '85%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: ACCENT_CYAN,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
  },
  messagesArea: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  messagesContent: {
    padding: 14,
    paddingBottom: 20,
  },
  bubble: {
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 8,
    maxWidth: '88%',
  },
  bubbleBot: {
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  bubbleUser: {
    alignSelf: 'flex-end',
    backgroundColor: ACCENT_CYAN,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
    color: DARK_TEXT,
  },
  bubbleTextUser: {
    color: '#fff',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 10,
  },
  chip: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: ACCENT_CYAN,
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginRight: 6,
    marginBottom: 6,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: ACCENT_CYAN,
  },
  topicsWrap: {
    marginTop: 2,
  },
  categoryBlock: {
    marginBottom: 12,
  },
  categoryLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#fff',
  },
  input: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: DARK_TEXT,
    marginRight: 8,
    maxHeight: 100,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: ACCENT_CYAN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#cbd5e1',
  },
});

export default AdminHelpChatbot;
