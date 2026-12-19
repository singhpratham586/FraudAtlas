import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { api } from "../services/api";
import type { UserAccount } from "../types";
type Mode = "login" | "register" | "demo";
type Auth = {
  user: UserAccount | null;
  checking: boolean;
  signIn: (mode: Mode, data?: object) => Promise<void>;
  logout: () => Promise<void>;
};
const AuthContext = createContext<Auth>(null!);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, set] = useState<UserAccount | null>(null),
    [checking, check] = useState(true);
  useEffect(() => {
    let current = true;
    const expire = () => set(null);
    window.addEventListener("expired", expire);
    api
      .profile()
      .then((u) => {
        if (current) set(u);
      })
      .catch(expire)
      .finally(() => {
        if (current) check(false);
      });
    return () => {
      current = false;
      window.removeEventListener("expired", expire);
    };
  }, []);
  return (
    <AuthContext.Provider
      value={{
        user,
        checking,
        signIn: async (mode, data) => set(await api.signIn(mode, data)),
        logout: async () => {
          await api.logout();
          window.location.replace("/");
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
export const useAuth = () => useContext(AuthContext);
