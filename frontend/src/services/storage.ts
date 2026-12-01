// LocalStorage service for CRUD operations
export function getData<T>(key: string): T[] {
  const raw = localStorage.getItem(key);
  return raw ? (JSON.parse(raw) as T[]) : [];
}

export function setData<T>(key: string, data: T[]): void {
  localStorage.setItem(key, JSON.stringify(data));
}

export function addItem<T>(key: string, item: T): void {
  const data = getData<T>(key);
  data.push(item);
  setData(key, data);
}

export function updateItem<T extends { id: string }>(key: string, item: T): void {
  const data = getData<T>(key);
  const idx = data.findIndex(i => i.id === item.id);
  if (idx !== -1) {
    data[idx] = item;
    setData(key, data);
  }
}

export function deleteItem<T extends { id: string }>(key: string, id: string): void {
  const data = getData<T>(key);
  const filtered = data.filter(i => i.id !== id);
  setData(key, filtered);
}

export function generateId(): string {
  // simple unique id based on timestamp and random
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}
