import { Context } from 'telegraf';

export interface Profile {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  role: string;
  level: number;
  credits: number;
  status: string;
  telegram_id: number | null;
  telegram_username: string | null;
  telegram_verified: boolean;
  telegram_linked_at: string | null;
  is_admin: boolean;
  department: string | null;
  created_at?: string | null;
}

export interface Module {
  id: string;
  label: string;
  min_level: number;
  sort_order: number;
}

export interface SubModule {
  id: string;
  module_id: string;
  name: string;
  cost: number;
  input_type: string;
  avg_time: string | null;
}

export interface ApiNode {
  id: string;
  name: string;
  module: string;
  action: string;
  url: string;
  method: string;
  headers: any;
  body_template: string | null;
  auth_type: string | null;
  key: string | null;
  base_url: string | null;
  key_param: string | null;
  input_param: string | null;
  backup_url: string | null;
  backup_key: string | null;
  backup_base_url: string | null;
  no_data_keywords: string[] | null;
  node_type?: string | null;
  status?: string | null;
}

export interface BotSession {
  currentModuleId: string | null;
  currentSubModuleId: string | null;
  searchState: 'idle' | 'awaiting_input';
  historyPage: number;
}

export interface BotContext extends Context {
  session?: BotSession;
  profile?: Profile;
}
