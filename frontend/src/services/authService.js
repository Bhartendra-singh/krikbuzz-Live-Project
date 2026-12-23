import api from "./api";
import { STORAGE_KEYS } from "@/constants/config";

// Save token after successful login or signup
const saveToken = (token) => {
  if (!token) {
    throw new Error("Authentication token is missing");
  }

  localStorage.setItem(STORAGE_KEYS.TOKEN, token);
};

// Register a new user
export const signup = async (name, email, password) => {
  const response = await api.post(
    "/auth/signup",
    { name, email, password },
    { skipAuth: true }
  );

  saveToken(response.data.token);

  return response.data;
};

// Login existing user
export const login = async (email, password) => {
  const response = await api.post(
    "/auth/login",
    { email, password },
    { skipAuth: true }
  );

  saveToken(response.data.token);

  return response.data;
};

// Get logged-in user's profile
export const getProfile = async () => {
  const response = await api.get("/auth/me");

  return response.data;
};

// Get saved token
export const getToken = () => {
  return localStorage.getItem(STORAGE_KEYS.TOKEN);
};

// Check if a token is available
export const hasToken = () => {
  return Boolean(getToken());
};

// Logout user
export const logout = () => {
  localStorage.removeItem(STORAGE_KEYS.TOKEN);
  localStorage.removeItem(STORAGE_KEYS.USER);
};