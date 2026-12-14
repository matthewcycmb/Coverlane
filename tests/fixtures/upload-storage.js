// Browser fixture only; production uses expo-sqlite on the phone.
export default {
  getItemSync: key => window.localStorage.getItem(key),
  setItemSync: (key, value) => window.localStorage.setItem(key, value),
};
