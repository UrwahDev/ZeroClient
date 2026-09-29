import { createClient } from "@supabase/supabase-js";

export type SupabaseSession = {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  expires_in?: number;
  token_type?: string;
  user?: { id: string; email?: string };
};

export type SocialProfile = {
  id: string;
  username: string;
  username_normalized: string;
  display_name: string | null;
  avatar_url: string | null;
  minecraft_uuid: string | null;
  minecraft_username: string | null;
  status_message: string | null;
  created_at?: string;
  updated_at?: string;
  last_seen?: string | null;
  friend_request_policy?: "everyone" | "friends_of_friends" | "nobody";
  call_policy?: "friends" | "nobody";
};

export type SocialSkinUpload = {
  id: string;
  textureUrl?: string;
};

export type SocialFriend = {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  minecraft_username: string | null;
  friendship_created_at: string;
  status_message?: string | null;
  last_seen?: string | null;
  presence_status?: PresenceStatus | null;
  minecraft_version?: string | null;
  minecraft_server?: string | null;
};

export type PresenceStatus = "offline" | "online" | "launcher" | "playing";

export type PresencePayload = {
  user_id: string;
  session_id: string;
  username?: string;
  status: PresenceStatus;
  status_message: string;
  minecraft_version?: string | null;
  minecraft_server?: string | null;
  last_seen: string;
};

export type FriendRequest = {
  request_id: string;
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  direction: "incoming" | "outgoing";
  created_at: string;
};

export type SearchUserResult = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  minecraft_username: string | null;
  relation_status: "friend" | "pending_incoming" | "pending_outgoing" | "none";
};

export type BlockedUser = {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  blocked_at: string;
};

export type ChatConversation = {
  conversation_id: string;
  friend_user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
  can_message: boolean;
};

export type ChatMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  read_at: string | null;
  message_type?: "text" | "image";
  media_path?: string | null;
  media_mime?: string | null;
  media_size?: number | null;
};

export type SocialRealtimeEvent = {
  table: "friend_requests" | "friendships" | "blocks" | "messages" | "conversation_reads" | "typing_indicators" | "presence_sessions" | "calls" | "call_signals";
  eventType: "INSERT" | "UPDATE" | "DELETE";
  new: Record<string, unknown>;
  old: Record<string, unknown>;
};

export type VoiceCall = {
  id: string;
  caller_id: string;
  receiver_id: string;
  status: "ringing" | "connecting" | "connected" | "declined" | "ended" | "missed" | "busy" | "failed";
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
  call_type: "audio" | "video";
};

export type VoiceSignal = {
  id: string;
  call_id: string;
  sender_id: string;
  signal_type: "offer" | "answer" | "ice" | "screen_state";
  payload: Record<string, unknown>;
  created_at: string;
};

type SupabaseError = { error?: string; error_description?: string; msg?: string; message?: string };

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") || "";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
let realtimeClient: ReturnType<typeof createClient> | null = null;

export function hasSupabaseConfig() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function usernameNormalized(username: string) {
  return username.trim().toLowerCase();
}

async function readJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  const body = text ? JSON.parse(text) as T & SupabaseError : {} as T & SupabaseError;
  if (!response.ok) {
    throw new Error(body.error_description || body.message || body.msg || body.error || `Supabase request failed (${response.status})`);
  }
  return body as T;
}

function authHeaders(accessToken?: string) {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${accessToken || SUPABASE_ANON_KEY}`,
    "Content-Type": "application/json",
  };
}

function storageHeaders(accessToken: string, contentType?: string) {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${accessToken}`,
    ...(contentType ? { "Content-Type": contentType } : {}),
  };
}

function getRealtimeClient() {
  if (!hasSupabaseConfig()) return null;
  realtimeClient ??= createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { params: { eventsPerSecond: 10 } },
  });
  return realtimeClient;
}

function dataUrlToBlob(dataUrl: string) {
  const [metadata, payload] = dataUrl.split(",");
  const match = metadata?.match(/^data:([^;]+);base64$/);
  if (!match || !payload) throw new Error("Only base64 skin data URLs can be synced.");
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: match[1] });
}

export class PeraSupabaseClient {
  ensureConfigured() {
    if (!hasSupabaseConfig()) {
      throw new Error("Supabase URL and anon key are not configured.");
    }
  }

  async signUp(email: string, password: string, username: string) {
    this.ensureConfigured();
    return readJson<{ access_token?: string; refresh_token?: string; expires_in?: number; user?: { id: string; email?: string } }>(
      await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          email,
          password,
          data: {
            username,
            username_normalized: usernameNormalized(username),
            display_name: username,
          },
        }),
      })
    );
  }

  async signIn(email: string, password: string) {
    this.ensureConfigured();
    return readJson<SupabaseSession>(
      await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ email, password }),
      })
    );
  }

  async sendPasswordResetEmail(email: string, redirectTo?: string) {
    this.ensureConfigured();
    const params = redirectTo ? `?${new URLSearchParams({ redirect_to: redirectTo }).toString()}` : "";
    await readJson<Record<string, never>>(
      await fetch(`${SUPABASE_URL}/auth/v1/recover${params}`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ email }),
      })
    );
  }

  async updateRecoveryPassword(accessToken: string, password: string) {
    this.ensureConfigured();
    await readJson<Record<string, never>>(
      await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        method: "PUT",
        headers: authHeaders(accessToken),
        body: JSON.stringify({ password }),
      })
    );
  }

  async refresh(refreshToken: string) {
    this.ensureConfigured();
    return readJson<SupabaseSession>(
      await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ refresh_token: refreshToken }),
      })
    );
  }

  async signOut(accessToken: string) {
    this.ensureConfigured();
    await readJson<Record<string, never>>(
      await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: "POST",
        headers: authHeaders(accessToken),
        body: "{}",
      })
    );
  }

  async getProfile(accessToken: string, userId: string) {
    this.ensureConfigured();
    const query = new URLSearchParams({ id: `eq.${userId}`, select: "*" });
    const rows = await readJson<SocialProfile[]>(
      await fetch(`${SUPABASE_URL}/rest/v1/profiles?${query.toString()}`, {
        headers: authHeaders(accessToken),
      })
    );
    return rows[0] ?? null;
  }

  async createProfile(accessToken: string, userId: string, username: string) {
    this.ensureConfigured();
    const profile = {
      id: userId,
      username,
      username_normalized: usernameNormalized(username),
      display_name: username,
      status_message: "Playing PeraClient",
    };
    const rows = await readJson<SocialProfile[]>(
      await fetch(`${SUPABASE_URL}/rest/v1/profiles`, {
        method: "POST",
        headers: {
          ...authHeaders(accessToken),
          Prefer: "return=representation,resolution=merge-duplicates",
        },
        body: JSON.stringify(profile),
      })
    );
    return rows[0] ?? profile as SocialProfile;
  }

  async updateProfileAvatar(accessToken: string, userId: string, avatarUrl: string | null) {
    this.ensureConfigured();
    const rows = await readJson<SocialProfile[]>(
      await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
        method: "PATCH",
        headers: {
          ...authHeaders(accessToken),
          Prefer: "return=representation",
        },
        body: JSON.stringify({ avatar_url: avatarUrl }),
      })
    );
    return rows[0] ?? null;
  }

  async updateProfile(accessToken: string, userId: string, patch: Pick<SocialProfile, "display_name" | "status_message">) {
    const rows = await readJson<SocialProfile[]>(
      await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
        method: "PATCH",
        headers: { ...authHeaders(accessToken), Prefer: "return=representation" },
        body: JSON.stringify(patch),
      }),
    );
    return rows[0] ?? null;
  }

  async updateAuthAccount(accessToken: string, patch: { email?: string; password?: string }) {
    return readJson<{ user?: { id: string; email?: string } }>(
      await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        method: "PUT",
        headers: authHeaders(accessToken),
        body: JSON.stringify(patch),
      }),
    );
  }

  async deleteAccount(accessToken: string) {
    return readJson<Record<string, unknown>>(
      await fetch(`${SUPABASE_URL}/functions/v1/delete-account`, {
        method: "POST",
        headers: authHeaders(accessToken),
        body: "{}",
      }),
    );
  }

  async updatePrivacySettings(accessToken: string, friendRequestPolicy: string, callPolicy: string) {
    await this.rpc<Record<string, never>>(accessToken, "update_privacy_settings", {
      p_friend_request_policy: friendRequestPolicy,
      p_call_policy: callPolicy,
    });
  }

  async uploadActiveSocialSkin(accessToken: string, userId: string, skin: SocialSkinUpload) {
    this.ensureConfigured();
    if (!skin.textureUrl) return null;
    if (/^https?:\/\//i.test(skin.textureUrl)) {
      await this.updateProfileAvatar(accessToken, userId, skin.textureUrl);
      return skin.textureUrl;
    }
    const blob = dataUrlToBlob(skin.textureUrl);
    if (!/^image\/(png|jpeg)$/.test(blob.type)) throw new Error("Only PNG or JPG skins can be synced.");
    if (blob.size > 512 * 1024) throw new Error("Skin file is too large to sync.");
    const extension = blob.type === "image/jpeg" ? "jpg" : "png";
    const objectPath = `${userId}/${skin.id}.${extension}`;
    await readJson<Record<string, unknown>>(
      await fetch(`${SUPABASE_URL}/storage/v1/object/social-skins/${objectPath}`, {
        method: "PUT",
        headers: {
          ...storageHeaders(accessToken, blob.type),
          "x-upsert": "true",
        },
        body: blob,
      })
    );
    const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/social-skins/${objectPath}`;
    await this.updateProfileAvatar(accessToken, userId, publicUrl);
    return publicUrl;
  }

  private async rpc<T>(accessToken: string, functionName: string, args: Record<string, unknown> = {}) {
    this.ensureConfigured();
    return readJson<T>(
      await fetch(`${SUPABASE_URL}/rest/v1/rpc/${functionName}`, {
        method: "POST",
        headers: authHeaders(accessToken),
        body: JSON.stringify(args),
      })
    );
  }

  async searchUsers(accessToken: string, query: string) {
    const search = query.trim();
    if (search.length < 2) return [];
    return this.rpc<SearchUserResult[]>(accessToken, "search_profiles", { search_query: search });
  }

  async getFriends(accessToken: string) {
    return this.rpc<SocialFriend[]>(accessToken, "get_friends");
  }

  async updatePresenceSession(accessToken: string, payload: PresencePayload) {
    await this.rpc<Record<string, never>>(accessToken, "update_presence_session", {
      p_session_id: payload.session_id,
      p_status: payload.status === "offline" ? "online" : payload.status,
      p_status_message: payload.status_message,
      p_minecraft_version: payload.minecraft_version ?? null,
      p_minecraft_server: payload.minecraft_server ?? null,
    });
  }

  async removePresenceSession(accessToken: string, sessionId: string) {
    await this.rpc<Record<string, never>>(accessToken, "remove_presence_session", { p_session_id: sessionId });
  }

  async getLauncherOnlineCount(accessToken: string) {
    const result = await this.rpc<number>(accessToken, "get_launcher_online_count");
    return Math.max(0, Number(result) || 0);
  }

  async getFriendRequests(accessToken: string) {
    return this.rpc<FriendRequest[]>(accessToken, "get_pending_friend_requests");
  }

  async sendFriendRequest(accessToken: string, targetUserId: string) {
    return this.rpc<{ status: "pending" | "accepted" }>(accessToken, "send_friend_request", { target_user_id: targetUserId });
  }

  async acceptFriendRequest(accessToken: string, requestId: string) {
    await this.rpc<Record<string, never>>(accessToken, "accept_friend_request", { request_id: requestId });
  }

  async declineFriendRequest(accessToken: string, requestId: string) {
    await this.rpc<Record<string, never>>(accessToken, "decline_friend_request", { request_id: requestId });
  }

  async cancelFriendRequest(accessToken: string, requestId: string) {
    await this.rpc<Record<string, never>>(accessToken, "cancel_friend_request", { request_id: requestId });
  }

  async removeFriend(accessToken: string, friendUserId: string) {
    await this.rpc<Record<string, never>>(accessToken, "remove_friend", { friend_user_id: friendUserId });
  }

  async blockUser(accessToken: string, userId: string) {
    await this.rpc<Record<string, never>>(accessToken, "block_user", { target_user_id: userId });
  }

  async unblockUser(accessToken: string, userId: string) {
    await this.rpc<Record<string, never>>(accessToken, "unblock_user", { target_user_id: userId });
  }

  async getBlockedUsers(accessToken: string) {
    return this.rpc<BlockedUser[]>(accessToken, "get_blocked_users");
  }

  async getConversations(accessToken: string) {
    return this.rpc<ChatConversation[]>(accessToken, "get_conversations");
  }

  async getMessages(accessToken: string, conversationId: string, before?: string) {
    return this.rpc<ChatMessage[]>(accessToken, "get_messages", { p_conversation_id: conversationId, p_before_message_at: before ?? null });
  }

  async openConversation(accessToken: string, friendUserId: string) {
    return this.rpc<{ conversation_id: string }>(accessToken, "open_conversation", { friend_user_id: friendUserId });
  }

  async sendMessage(accessToken: string, conversationId: string, body: string, messageId: string) {
    return this.rpc<ChatMessage>(accessToken, "send_message", {
      p_conversation_id: conversationId,
      p_message_body: body,
      p_message_id: messageId,
    });
  }

  uploadChatImage(accessToken: string, conversationId: string, userId: string, messageId: string, file: File, onProgress?: (value: number) => void) {
    const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    const mediaPath = `${conversationId}/${userId}/${messageId}.${extension}`;
    return new Promise<string>((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("POST", `${SUPABASE_URL}/storage/v1/object/chat-media/${mediaPath}`);
      request.setRequestHeader("apikey", SUPABASE_ANON_KEY);
      request.setRequestHeader("Authorization", `Bearer ${accessToken}`);
      request.setRequestHeader("Content-Type", file.type);
      request.setRequestHeader("x-upsert", "false");
      request.upload.onprogress = (event) => { if (event.lengthComputable) onProgress?.(Math.round(event.loaded / event.total * 100)); };
      request.onerror = () => reject(new Error("Image upload failed"));
      request.onload = () => request.status >= 200 && request.status < 300 ? resolve(mediaPath) : reject(new Error(`Image upload failed (${request.status})`));
      request.send(file);
    });
  }

  async sendImageMessage(accessToken: string, conversationId: string, messageId: string, mediaPath: string, file: File, caption = "") {
    return this.rpc<ChatMessage>(accessToken, "send_image_message", {
      p_conversation_id: conversationId, p_message_id: messageId, p_media_path: mediaPath,
      p_media_mime: file.type, p_media_size: file.size, p_caption: caption,
    });
  }

  async signChatMedia(accessToken: string, mediaPath: string) {
    const result = await readJson<{ signedURL?: string; signedUrl?: string }>(
      await fetch(`${SUPABASE_URL}/storage/v1/object/sign/chat-media/${mediaPath}`, {
        method: "POST", headers: authHeaders(accessToken), body: JSON.stringify({ expiresIn: 3600 }),
      }),
    );
    const signed = result.signedURL || result.signedUrl;
    return signed ? `${SUPABASE_URL}/storage/v1${signed}` : "";
  }

  async markConversationRead(accessToken: string, conversationId: string) {
    await this.rpc<Record<string, never>>(accessToken, "mark_conversation_read", { p_conversation_id: conversationId });
  }

  async setTyping(accessToken: string, conversationId: string, isTyping: boolean) {
    await this.rpc<Record<string, never>>(accessToken, "set_typing", {
      p_conversation_id: conversationId,
      p_is_typing: isTyping,
    });
  }

  createSocialRealtimeChannel(
    accessToken: string,
    userId: string,
    onEvent: (event: SocialRealtimeEvent) => void,
    onStatus?: (status: string) => void,
  ) {
    const client = getRealtimeClient();
    if (!client) return null;
    client.realtime.setAuth(accessToken);
    const channel = client.channel(`social:${userId}:${crypto.randomUUID()}`);
    const tables: SocialRealtimeEvent["table"][] = [
      "friend_requests",
      "friendships",
      "blocks",
      "messages",
      "conversation_reads",
      "typing_indicators",
      "presence_sessions",
      "calls",
      "call_signals",
    ];
    for (const table of tables) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        (payload) => onEvent({
          table,
          eventType: payload.eventType as SocialRealtimeEvent["eventType"],
          new: (payload.new || {}) as Record<string, unknown>,
          old: (payload.old || {}) as Record<string, unknown>,
        }),
      );
    }
    void channel.subscribe((status) => onStatus?.(status));
    return {
      cleanup: async () => {
        await client.removeChannel(channel).catch(() => {});
      },
    };
  }

  async startCall(accessToken: string, receiverId: string, callType: "audio" | "video" = "audio") {
    await this.cleanupStaleCalls(accessToken, receiverId).catch((error) => {
      if (!String(error?.message || error).toLowerCase().includes("cleanup_stale_calls")) throw error;
    });
    return this.rpc<VoiceCall>(accessToken, "start_call", { p_receiver_id: receiverId, p_call_type: callType });
  }

  async cleanupStaleCalls(accessToken: string, participantId?: string) {
    await this.rpc<Record<string, never>>(accessToken, "cleanup_stale_calls", { p_participant_id: participantId ?? null });
  }

  async answerCall(accessToken: string, callId: string) {
    return this.rpc<VoiceCall>(accessToken, "answer_call", { p_call_id: callId });
  }

  async setCallConnected(accessToken: string, callId: string) {
    await this.rpc<Record<string, never>>(accessToken, "set_call_connected", { p_call_id: callId });
  }

  async endCall(accessToken: string, callId: string, status: "declined" | "ended" | "missed" | "failed" = "ended") {
    await this.rpc<Record<string, never>>(accessToken, "end_call", { p_call_id: callId, p_status: status });
  }

  async sendCallSignal(accessToken: string, callId: string, signalType: VoiceSignal["signal_type"], payload: Record<string, unknown>) {
    await this.rpc<Record<string, never>>(accessToken, "send_call_signal", {
      p_call_id: callId,
      p_signal_type: signalType,
      p_payload: payload,
    });
  }

  async getCallSignals(accessToken: string, callId: string) {
    return this.rpc<VoiceSignal[]>(accessToken, "get_call_signals", { p_call_id: callId });
  }

  async getIceServers(accessToken: string) {
    return readJson<{ iceServers: RTCIceServer[] }>(
      await fetch(`${SUPABASE_URL}/functions/v1/turn-credentials`, {
        method: "POST",
        headers: authHeaders(accessToken),
        body: "{}",
      }),
    );
  }
}

export const supabaseClient = new PeraSupabaseClient();

export function withExpiry(session: SupabaseSession): SupabaseSession {
  if (session.expires_at) return session;
  return {
    ...session,
    expires_at: Math.floor(Date.now() / 1000) + Number(session.expires_in || 3600),
  };
}
