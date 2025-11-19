        const chatMessages = document.getElementById('chatMessages');
        const chatInput = document.getElementById('chatInput');
        const sendButton = document.getElementById('sendButton');
        const scrollBottom = document.getElementById('scrollBottom');
        const voiceButton = document.getElementById('voiceButton');
        const voiceModal = document.getElementById('voiceModal');
        const voiceTimer = document.getElementById('voiceTimer');
        const sidebar = document.getElementById('sidebar');
        const chatHistory = document.getElementById('chatHistory');

        let isRecording = false;
        let recordingStartTime = 0;
        let recordingInterval = null;
        let currentChatId = null;
        let chats = [];

        // Initialize app
        async function initApp() {
            await loadChats();
            if (chats.length === 0) {
                await createNewChat();
            } else {
                await loadChat(chats[0].id);
            }
        }

        // Load all chats from storage
        async function loadChats() {
            try {
                const result = await window.storage.list('chat:');
                if (result && result.keys) {
                    chats = [];
                    for (const key of result.keys) {
                        try {
                            const chatData = await window.storage.get(key);
                            if (chatData && chatData.value) {
                                chats.push(JSON.parse(chatData.value));
                            }
                        } catch (e) {
                            console.log('Chat not found:', key);
                        }
                    }
                    chats.sort((a, b) => b.lastUpdated - a.lastUpdated);
                    renderChatHistory();
                }
            } catch (error) {
                console.log('No existing chats, starting fresh');
                chats = [];
            }
        }

        // Render chat history sidebar
        function renderChatHistory() {
            chatHistory.innerHTML = '';
            chats.forEach(chat => {
                const chatItem = document.createElement('div');
                chatItem.className = `chat-item ${chat.id === currentChatId ? 'active' : ''}`;
                chatItem.innerHTML = `
                    <div class="chat-item-content" onclick="loadChat('${chat.id}')">
                        <div class="chat-item-title">${chat.title}</div>
                        <div class="chat-item-preview">${chat.preview}</div>
                    </div>
                    <button class="delete-chat-btn" onclick="deleteChat('${chat.id}', event)">🗑️</button>
                `;
                chatHistory.appendChild(chatItem);
            });
        }

        // Create new chat
        async function createNewChat() {
            const chatId = 'chat:' + Date.now();
            const newChat = {
                id: chatId,
                title: 'New Conversation',
                preview: 'Start a new chat...',
                messages: [],
                created: Date.now(),
                lastUpdated: Date.now()
            };

            try {
                await window.storage.set(chatId, JSON.stringify(newChat));
                chats.unshift(newChat);
                await loadChat(chatId);
                renderChatHistory();
            } catch (error) {
                console.error('Error creating chat:', error);
            }
        }

        // Load specific chat
        async function loadChat(chatId) {
            try {
                const result = await window.storage.get(chatId);
                if (result && result.value) {
                    const chat = JSON.parse(result.value);
                    currentChatId = chatId;
                    
                    // Clear and load messages
                    chatMessages.innerHTML = '';
                    if (chat.messages.length === 0) {
                        addMessage("👋 Hello! I'm your AI assistant. I can help you with questions, coding, creative writing, analysis, and much more. What can I help you with today?", 'bot', false);
                    } else {
                        chat.messages.forEach(msg => {
                            addMessage(msg.text, msg.sender, false);
                        });
                    }
                    
                    renderChatHistory();
                }
            } catch (error) {
                console.error('Error loading chat:', error);
            }
        }

        // Save current chat
        async function saveCurrentChat() {
            if (!currentChatId) return;

            try {
                const result = await window.storage.get(currentChatId);
                if (result && result.value) {
                    const chat = JSON.parse(result.value);
                    
                    // Get all messages from DOM
                    const messageElements = chatMessages.querySelectorAll('.message');
                    chat.messages = Array.from(messageElements).map(el => ({
                        text: el.querySelector('.message-content').textContent,
                        sender: el.classList.contains('user') ? 'user' : 'bot'
                    }));

                    // Update title and preview from first user message
                    const firstUserMsg = chat.messages.find(m => m.sender === 'user');
                    if (firstUserMsg) {
                        chat.title = firstUserMsg.text.substring(0, 30) + (firstUserMsg.text.length > 30 ? '...' : '');
                        chat.preview = firstUserMsg.text.substring(0, 50) + (firstUserMsg.text.length > 50 ? '...' : '');
                    }

                    chat.lastUpdated = Date.now();
                    await window.storage.set(currentChatId, JSON.stringify(chat));

                    // Update local chats array
                    const chatIndex = chats.findIndex(c => c.id === currentChatId);
                    if (chatIndex !== -1) {
                        chats[chatIndex] = chat;
                        chats.sort((a, b) => b.lastUpdated - a.lastUpdated);
                        renderChatHistory();
                    }
                }
            } catch (error) {
                console.error('Error saving chat:', error);
            }
        }

        // Delete chat
        async function deleteChat(chatId, event) {
            event.stopPropagation();
            if (!confirm('Delete this conversation?')) return;

            try {
                await window.storage.delete(chatId);
                chats = chats.filter(c => c.id !== chatId);
                
                if (currentChatId === chatId) {
                    if (chats.length > 0) {
                        await loadChat(chats[0].id);
                    } else {
                        await createNewChat();
                    }
                }
                
                renderChatHistory();
            } catch (error) {
                console.error('Error deleting chat:', error);
            }
        }

        // Toggle sidebar
        function toggleSidebar() {
            sidebar.classList.toggle('collapsed');
        }

        // Initialize on load
        initApp();

        // Auto-resize textarea
        chatInput.addEventListener('input', function() {
            this.style.height = 'auto';
            this.style.height = Math.min(this.scrollHeight, 120) + 'px';
        });

        // Send on Enter (Shift+Enter for new line)
        chatInput.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
            }
        });

        // Scroll detection
        chatMessages.addEventListener('scroll', function() {
            const isNearBottom = this.scrollHeight - this.scrollTop - this.clientHeight < 100;
            scrollBottom.classList.toggle('visible', !isNearBottom);
        });

        scrollBottom.addEventListener('click', function() {
            chatMessages.scrollTo({
                top: chatMessages.scrollHeight,
                behavior: 'smooth'
            });
        });

        function insertSuggestion(text) {
            chatInput.value = text;
            chatInput.focus();
        }

        function sendMessage() {
            const message = chatInput.value.trim();
            if (!message) return;

            // Add user message
            addMessage(message, 'user');
            chatInput.value = '';
            chatInput.style.height = 'auto';

            // Show typing indicator
            showTyping();

            // Simulate AI response
            setTimeout(() => {
                hideTyping();
                const responses = [
                    "That's a great question! Let me help you with that. I can provide detailed explanations, code examples, or creative solutions based on what you need.",
                    "I understand what you're looking for. Here's my analysis: This is a modern approach that combines best practices with efficient solutions.",
                    "Interesting! Let me break this down for you step by step. First, we need to consider the key components involved...",
                    "I'd be happy to help with that! Here's a comprehensive response that covers all the important aspects you mentioned.",
                    "Great choice! This is something I can definitely assist with. Let me provide you with a detailed and practical solution."
                ];
                const randomResponse = responses[Math.floor(Math.random() * responses.length)];
                addMessage(randomResponse, 'bot');
            }, 1500);
        }

        function addMessage(text, sender, save = true) {
            const messageDiv = document.createElement('div');
            messageDiv.className = `message ${sender}`;
            
            const avatar = document.createElement('div');
            avatar.className = `avatar ${sender}-avatar`;
            avatar.textContent = sender === 'user' ? 'U' : 'AI';
            
            const content = document.createElement('div');
            content.className = 'message-content';
            content.textContent = text;
            
            messageDiv.appendChild(avatar);
            messageDiv.appendChild(content);
            
            chatMessages.appendChild(messageDiv);
            scrollToBottom();

            // Save chat after adding message
            if (save) {
                saveCurrentChat();
            }
        }

        function showTyping() {
            const typingDiv = document.createElement('div');
            typingDiv.className = 'message bot';
            typingDiv.id = 'typingIndicator';
            
            const avatar = document.createElement('div');
            avatar.className = 'avatar bot-avatar';
            avatar.textContent = 'AI';
            
            const typing = document.createElement('div');
            typing.className = 'message-content typing-indicator active';
            typing.innerHTML = '<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>';
            
            typingDiv.appendChild(avatar);
            typingDiv.appendChild(typing);
            chatMessages.appendChild(typingDiv);
            scrollToBottom();
        }

        function hideTyping() {
            const typing = document.getElementById('typingIndicator');
            if (typing) typing.remove();
        }

        function scrollToBottom() {
            chatMessages.scrollTo({
                top: chatMessages.scrollHeight,
                behavior: 'smooth'
            });
        }