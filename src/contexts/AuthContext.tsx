import { createContext, useContext, useState, ReactNode } from "react";

export type UserRole = "student" | "law_enforcement" | "digital_forensic";
export type UserLevel = 1 | 2 | 3;
export type UserStatus = "pending" | "active" | "blocked";

export interface MockUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  level: UserLevel;
  status: UserStatus;
  isAdmin: boolean;
  credits: number;
  macAddress: string;
  createdAt: string;
}

interface AuthContextType {
  user: MockUser | null;
  login: (email: string, password: string) => void;
  logout: () => void;
  setMockLevel: (level: UserLevel) => void;
  setIsAdmin: (isAdmin: boolean) => void;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

const defaultUser: MockUser = {
  id: "usr_001",
  name: "Agent K",
  email: "agent.k@cybershastra.in",
  phone: "+91 98765xxxxx",
  role: "law_enforcement",
  level: 3,
  status: "active",
  isAdmin: false,
  credits: 4230,
  macAddress: "A4:83:E7:2B:1F:00",
  createdAt: "2025-01-15",
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<MockUser | null>(defaultUser);

  const login = () => setUser(defaultUser);
  const logout = () => setUser(null);
  const setMockLevel = (level: UserLevel) => setUser((u) => u ? { ...u, level } : null);
  const setIsAdmin = (isAdmin: boolean) => setUser((u) => u ? { ...u, isAdmin } : null);

  return (
    <AuthContext.Provider value={{ user, login, logout, setMockLevel, setIsAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
