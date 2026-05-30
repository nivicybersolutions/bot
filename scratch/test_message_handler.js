import dotenv from 'dotenv';
import { resolve } from 'path';
import { handleTextMessage } from '../bot/dist/handlers/message.js';

dotenv.config({ path: resolve('.env') });

async function test() {
  console.log("Mocking Telegraf Context...");

  const mockProfile = {
    id: '297e0845-b643-4687-9be6-48906ef2df4b',
    email: 'spmteja09@gmail.com',
    telegram_id: '5690789813',
    telegram_verified: true,
    status: 'active',
    credits: 12975
  };

  const mockSession = {
    searchState: 'awaiting_input',
    currentSubModuleId: 'phone-_phone-data-breach'
  };

  const mockCtx = {
    message: {
      text: '919248512382'
    },
    session: mockSession,
    profile: mockProfile,
    chat: {
      id: 5690789813
    },
    reply: async (text, extra) => {
      console.log("[MOCK_REPLY]:", text, extra);
      return { message_id: 12345 };
    },
    telegram: {
      editMessageText: async (chatId, messageId, inlineMessageId, text, extra) => {
        console.log("[MOCK_EDIT_MESSAGE]:", text, extra);
        return true;
      },
      sendChatAction: async (chatId, action) => {
        console.log("[MOCK_SEND_CHAT_ACTION]:", action);
        return true;
      }
    },
    sendChatAction: async (action) => {
      console.log("[MOCK_CTX_SEND_CHAT_ACTION]:", action);
      return true;
    }
  };

  console.log("Invoking handleTextMessage...");
  await handleTextMessage(mockCtx, async () => {
    console.log("Called next()");
  });
  console.log("handleTextMessage run completed successfully!");
}

test().catch(console.error);
