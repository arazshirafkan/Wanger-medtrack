import { supabase } from '../lib/supabase';

function client() {
  if (!supabase) throw new Error('اتصال امن حساب هنوز پیکربندی نشده است.');
  return supabase;
}

export async function getAiEnabled(userId: string): Promise<boolean> {
  const { data, error } = await client().from('user_preferences')
    .select('ai_enabled')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data?.ai_enabled);
}

export async function setAiEnabled(userId: string, enabled: boolean): Promise<void> {
  const { error } = await client().from('user_preferences').upsert({
    user_id: userId,
    ai_enabled: enabled,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' });
  if (error) throw error;
}

export interface AiRequest {
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  task: 'explain_term' | 'summarize_selected_context' | 'prepare_clinician_questions' | 'analyze_selected_context';
  message: string;
  selectedContext?: string;
}

export interface AiReply {
  text: string;
  blocked?: boolean;
  provider?: string;
  model?: string;
}

export async function askAiAssistant(request: AiRequest): Promise<AiReply> {
  const { data, error } = await client().functions.invoke('ai-assistant', { body: request });
  if (error) {
    const context = 'context' in error ? error.context : null;
    if (context instanceof Response && context.status === 429) {
      throw new Error('سقف مصرف دستیار هوشمند برای این بازه پر شده است. کمی بعد دوباره تلاش کن.');
    }
    throw error;
  }
  if (!data || typeof data.text !== 'string') throw new Error(data?.error ?? 'پاسخ دستیار دریافت نشد.');
  return data as AiReply;
}
