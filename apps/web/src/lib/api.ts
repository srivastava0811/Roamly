import { RoamlyApiClient } from '@roamly/api-client';
import { supabase } from './supabase';

export const apiClient = new RoamlyApiClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000',
  getAuthToken: async (): Promise<string | null> => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  },
});
