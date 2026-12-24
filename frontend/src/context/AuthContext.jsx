import { useEffect, useState } from "react";

import { AuthContext } from "./auth";

import {
  login as loginUser,
  signup as signupUser,
  logout as logoutUser,
  getProfile,
  getToken,
} from "@/services/authService";

import { USER_ROLES } from "@/constants/config";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState("");

  // Restore user session after page refresh
  useEffect(() => {
    let active = true;

    const restoreSession = async () => {
      const token = getToken();

      try {
        if (!token) return;

        const data = await getProfile();

        if (active && getToken() === token) {
          setUser(data.user);
        }
      } catch (error) {
        if (active && error.response?.status !== 401) {
          setSessionError("Unable to restore your session.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    restoreSession();

    return () => {
      active = false;
    };
  }, []);

  // Handle expired or invalid JWT
  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setSessionError("");
    };

    window.addEventListener(
      "auth:unauthorized",
      handleUnauthorized
    );

    return () => {
      window.removeEventListener(
        "auth:unauthorized",
        handleUnauthorized
      );
    };
  }, []);

  // Fetch authenticated user's details
  const fetchUser = async () => {
    const token = getToken();

    const data = await getProfile();

    if (!token || getToken() !== token) {
      throw new Error("Session has changed.");
    }

    setUser(data.user);
    setSessionError("");

    return data.user;
  };

  // Login existing user
  const login = async (email, password) => {
    await loginUser(email, password);

    const currentUser = await fetchUser();

    return currentUser;
  };

  // Register a new user
  const signup = async (name, email, password) => {
    await signupUser(name, email, password);

    const newUser = await fetchUser();

    return newUser;
  };

  // Logout current user
  const logout = () => {
    logoutUser();

    setUser(null);
    setSessionError("");
  };

  // Check authentication and user role
  const isAuthenticated = Boolean(user);

  const isAdmin = user?.role === USER_ROLES.ADMIN;

  const value = {
    user,
    loading,
    sessionError,
    isAuthenticated,
    isAdmin,
    login,
    signup,
    logout,
    fetchUser,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}