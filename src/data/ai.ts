import { supabase } from '../lib/supabase';

function client() {
  if (!supabase) throw new Error('اتصال امن حساب فعال نیست.');
  return supabase;
}

export async function getAiConsent(userId: string): Promise<boolean> {
  const { data, error } = await client().from('user_preferences')
    .select('ai_enabled').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data?.ai_enabled === true;
}

export async function setAiConsent(userId: string, enabled: boolean): Promise<void> {
  const { error } = await client().from('user_preferences').upsert({
    user_id: userId,
    ai_enabled: enabled,
  }, { onConflict: 'user_id' });
  if (error) throw error;
}

export async function askAssistant(task: string, prompt: string, context: string): Promise<{ answer: string; notice: string }> {
  const { data, error } = await client().functions.invoke('ai-assistant', {
    body: { task, prompt, context },
  });
  if (error) throw error;
  if (!data?.answer) throw new Error(data?.error ?? 'پاسخی از دستیار دریافت نشد.');
  return data as { answer: string; notice: string };
}
