import api from './apiClient';
import { AuthResponse, LoginRequest, SignupRequest, User } from '../types';

export const authService = {
  async login(data: LoginRequest): Promise<AuthResponse> {
    const response = await api.post('/auth/login', data);
    const resp = response.data;
    // Backend returns { access_token, data: { token: { access_token, user } } }
    const token = resp.access_token || resp.data?.token?.access_token;
    const user = resp.data?.token?.user || resp.user;
    if (token) {
      localStorage.setItem('access_token', token);
    }
    return { access_token: token, token_type: resp.token_type, user };
  },

  async signup(data: SignupRequest): Promise<AuthResponse> {
    const response = await api.post('/auth/signup', data);
    const resp = response.data;
    // Backend returns { data: { token: { access_token, user } } }
    const token = resp.data?.token?.access_token || resp.access_token;
    const user = resp.data?.token?.user || resp.user;
    if (token) {
      localStorage.setItem('access_token', token);
    }
    return { access_token: token, token_type: 'bearer', user };
  },

  async logout(): Promise<void> {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network errors on logout
    } finally {
      localStorage.removeItem('access_token');
    }
  },

  async getMe(): Promise<User> {
    const response = await api.get('/auth/me');
    // Backend returns { data: UserResponse }
    return response.data?.data || response.data;
  },
};
