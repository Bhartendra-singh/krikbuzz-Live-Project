import axios from "axios";

import {
  API_BASE_URL,
  API_TIMEOUT,
  STORAGE_KEYS,
} from "@/constants/config";

// Create centralized Axios instance
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT,

  headers: {
    Accept: "application/json",
  },
});

// Retrieve authentication token
const getAuthToken = () => {
  try {
    return localStorage.getItem(STORAGE_KEYS.TOKEN);
  } catch {
    return null;
  }
};

// Clear authentication data
const clearAuthData = () => {
  try {
    localStorage.removeItem(STORAGE_KEYS.TOKEN);
    localStorage.removeItem(STORAGE_KEYS.USER);
  } catch {
    // Storage may be unavailable
  }
};

// Request interceptor
api.interceptors.request.use(
  (config) => {
    const token = getAuthToken();

    if (token && !config.skipAuth) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },

  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor
api.interceptors.response.use(
  (response) => {
    return response;
  },

  (error) => {
    if (axios.isCancel(error)) {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    const requestConfig = error.config;

    const currentToken = getAuthToken();

    const requestToken =
      requestConfig?.headers?.Authorization;

    // Handle expired or invalid authentication
    if (
      status === 401 &&
      currentToken &&
      !requestConfig?.skipAuth &&
      requestToken === `Bearer ${currentToken}`
    ) {
      clearAuthData();

      window.dispatchEvent(
        new CustomEvent("auth:unauthorized")
      );
    }

    return Promise.reject(error);
  }
);

// Extract a user-friendly error message
export const getApiErrorMessage = (
  error,
  fallback = "Something went wrong. Please try again."
) => {
  if (axios.isCancel(error)) {
    return "Request cancelled.";
  }

  if (
    error?.code === "ECONNABORTED" ||
    error?.code === "ETIMEDOUT"
  ) {
    return "Request timed out. Please try again.";
  }

  if (axios.isAxiosError(error) && !error.response) {
    if (!navigator.onLine) {
      return "You are offline. Check your internet connection.";
    }

    return "Unable to connect to the server. Please try again.";
  }

  const status = error?.response?.status;
  const data = error?.response?.data;

  // Use backend validation messages
  if (status >= 400 && status < 500) {
    if (typeof data?.message === "string" && data.message.trim()) {
      return data.message;
    }

    if (typeof data?.error === "string" && data.error.trim()) {
      return data.error;
    }
  }

  switch (status) {
    case 400:
      return "Invalid request. Please check your details.";

    case 401:
      return "Please sign in to continue.";

    case 403:
      return "You do not have permission to perform this action.";

    case 404:
      return "The requested resource was not found.";

    case 409:
      return "This action has already been performed.";

    case 422:
      return "Unable to process your request.";

    case 429:
      return "Too many requests. Please try again later.";

    case 500:
      return "Internal server error. Please try again later.";

    case 502:
    case 503:
    case 504:
      return "Service temporarily unavailable. Please try again.";

    default:
      return fallback;
  }
};

// Check whether a request was cancelled
export const isRequestCancelled = (error) => {
  return axios.isCancel(error);
};

// Health check
export const checkServerHealth = async () => {
  const response = await api.get("/health", {
    skipAuth: true,
  });

  return response.data;
};

export default api;