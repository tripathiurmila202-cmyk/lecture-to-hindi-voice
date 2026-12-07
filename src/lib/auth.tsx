import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export interface Profile {
  name: string;
  /** Where the photo is kept: a web address, or a path in the private photo storage. */
  photoPath: string | null;
  /** A link the browser can show. */
  photoUrl: string | null;
}

interface AuthValue {
  user: User | null;
  /** True until the saved session has been read on this device. */
  loading: boolean;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

async function readProfile(userId: string): Promise<Profile | null> {
  const { data } = await supabase.from("profiles").select("display_name, avatar_url").eq("id", userId).maybeSingle();
  if (!data) return null;
  const path = data.avatar_url;
  let photoUrl: string | null = null;
  if (path?.startsWith("http")) photoUrl = path;
  else if (path) photoUrl = (await supabase.storage.from("avatars").createSignedUrl(path, 3600)).data?.signedUrl ?? null;
  return { name: data.display_name, photoPath: path, photoUrl };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const userId = user?.id;

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });
    void supabase.auth.getSession().then(({ data: s }) => {
      setUser(s.session?.user ?? null);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const refreshProfile = useCallback(async () => {
    setProfile(userId ? await readProfile(userId).catch(() => null) : null);
  }, [userId]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  return <AuthContext.Provider value={{ user, loading, profile, refreshProfile, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
