import Storage from 'expo-sqlite/kv-store';
export const localStorage = {
  get: (key: string) => Storage.getItemSync(key),
  set: (key: string, value: string) => Storage.setItemSync(key, value),
};
