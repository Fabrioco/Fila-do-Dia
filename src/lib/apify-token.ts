import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'apify_token';

/**
 * Token do Apify fica no armazenamento seguro do aparelho (Keychain/Keystore no
 * nativo, AsyncStorage na web) — nunca no bundle nem no .env do app.
 */
const storage =
  Platform.OS === 'web'
    ? {
        get: (key: string) => AsyncStorage.getItem(key),
        set: (key: string, value: string) => AsyncStorage.setItem(key, value),
        remove: (key: string) => AsyncStorage.removeItem(key),
      }
    : {
        get: (key: string) => SecureStore.getItemAsync(key),
        set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
        remove: (key: string) => SecureStore.deleteItemAsync(key),
      };

export async function getApifyToken(): Promise<string | null> {
  try {
    const value = await storage.get(TOKEN_KEY);
    return value && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

export async function saveApifyToken(token: string): Promise<void> {
  const value = token.trim();
  if (!value) throw new Error('Cole o token do Apify antes de salvar.');
  await storage.set(TOKEN_KEY, value);
}

export async function clearApifyToken(): Promise<void> {
  await storage.remove(TOKEN_KEY);
}
