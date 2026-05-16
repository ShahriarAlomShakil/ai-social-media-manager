const TOKEN_KEY = 'access_token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export async function login(email: string, password: string): Promise<void> {
  const { api } = await import('./api');
  const { data } = await api.post<{ accessToken: string }>('/auth/login', { email, password });
  setToken(data.accessToken);
}

export function logout(): void {
  removeToken();
  window.location.href = '/login';
}
