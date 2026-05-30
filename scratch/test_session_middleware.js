import { Telegraf, session } from './bot/node_modules/telegraf/lib/index.js';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve('.env') });

const token = process.env.TELEGRAM_BOT_TOKEN;
const bot = new Telegraf(token);

console.log("Telegraf session type:", typeof session);

bot.use(session());
bot.use((ctx, next) => {
  console.log("Session in middleware:", ctx.session);
  return next();
});

bot.command('test', (ctx) => {
  ctx.session = ctx.session || {};
  ctx.session.counter = (ctx.session.counter || 0) + 1;
  ctx.reply(`Counter: ${ctx.session.counter}`);
});

console.log("Mocking update...");
const mockUpdate = {
  update_id: 10000,
  message: {
    message_id: 1,
    from: { id: 12345, is_bot: false, first_name: 'Test' },
    chat: { id: 12345, type: 'private' },
    date: Date.now(),
    text: '/test'
  }
};

bot.handleUpdate(mockUpdate).then(() => {
  console.log("Mock update processed.");
}).catch(console.error);
