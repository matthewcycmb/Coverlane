import { supabase } from './auth-client';
import config from './auth-config.json';

export async function creatorConsoleRequest<T>(userId: string, route: string, body?: object): Promise<T> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session || data.session.user.id !== userId) throw new Error('Your account changed. Sign in again.');
  const response = await fetch(`${config.supabaseUrl}/functions/v1/creator-console/${route}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { apikey: config.supabaseKey, Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30000),
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || 'Creator access is unavailable. Please try again.'), { status: response.status });
  return result as T;
}
