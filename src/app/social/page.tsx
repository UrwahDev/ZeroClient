"use client";

import { Ban, Camera, Check, ImageIcon, MessageCircle, Mic, MicOff, MonitorUp, Phone, PhoneOff, RotateCcw, Search, Send, UserMinus, UserPlus, Video, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SocialAvatar } from "@/components/social-avatar";
import { ConfirmDialog, Modal } from "@/components/ui";
import { useApp } from "@/lib/store";
import { supabaseClient, type BlockedUser, type ChatConversation, type ChatMessage, type FriendRequest, type SearchUserResult, type SocialRealtimeEvent } from "@/lib/supabase-client";
import { cn } from "@/lib/utils";
import { useVoiceCall } from "@/lib/voice-call";

type Tab = "friends" | "chat" | "requests" | "add";
type UiChatMessage = ChatMessage & { delivery_status?: "sending" | "sent" | "failed"; error?: string };

const TABS: { id: Tab; label: string }[] = [
  { id: "friends", label: "Friends" },
  { id: "chat", label: "Chat" },
  { id: "requests", label: "Requests" },
  { id: "add", label: "Add Friend" },
];

const SOCIAL_CALLS_ENABLED = false;

function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="grid min-h-[210px] place-items-center rounded-lg border border-dashed border-white/[0.09] bg-black/20 px-5 text-center">
      <div>
        <p className="text-[15px] font-black text-mist-200">{title}</p>
        <p className="mt-1 max-w-md text-[12.5px] font-semibold leading-5 text-mist-500">{text}</p>
      </div>
    </div>
  );
}

function isSocialSetupError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  return /friend_requests|friendships|conversations|messages|blocks|typing_indicators|presence_sessions|schema cache|send_friend_request|get_friends|get_pending_friend_requests|get_blocked_users|get_conversations|open_conversation|get_messages|send_message|set_typing|block_user/i.test(message);
}

function mergeMessages(current: UiChatMessage[], incoming: UiChatMessage[]) {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) {
    const previous = byId.get(message.id);
    byId.set(message.id, {
      ...previous,
      ...message,
      delivery_status: message.delivery_status ?? (previous?.delivery_status === "failed" ? "failed" : "sent"),
    });
  }
  return [...byId.values()].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
}

function ChatImage({ token, path, alt }: { token?: string; path: string; alt: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let cancelled = false;
    if (token) void supabaseClient.signChatMedia(token, path).then((signed) => { if (!cancelled) setUrl(signed); }).catch(() => {});
    return () => { cancelled = true; };
  }, [path, token]);
  return url ? <button type="button" onClick={() => window.open(url, "_blank")} className="block overflow-hidden rounded-xl"><img src={url} alt={alt} className="max-h-72 max-w-full object-contain" /></button> : <div className="grid h-32 w-48 place-items-center rounded-xl bg-black/30 text-xs text-mist-500">Loading image…</div>;
}

function StreamVideo({ stream, muted = false, className = "" }: { stream: MediaStream | null; muted?: boolean; className?: string }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => { if (ref.current) ref.current.srcObject = stream; }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} className={className} />;
}

function friendStatus(friend: { presence_status?: string | null; status_message?: string | null; last_seen?: string | null }) {
  const stale = friend.last_seen ? Date.now() - Date.parse(friend.last_seen) > 90_000 : true;
  const status = stale && friend.presence_status !== "playing" ? "offline" : friend.presence_status || "offline";
  if (status === "playing") return { label: friend.status_message || "Playing Minecraft", dot: "bg-success-400", text: "text-success-400" };
  if (status === "launcher") return { label: "In Launcher", dot: "bg-accent-400", text: "text-accent-300" };
  if (status === "online") return { label: "Online", dot: "bg-sky-400", text: "text-sky-300" };
  if (friend.last_seen) return { label: `Last seen ${new Date(friend.last_seen).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`, dot: "bg-mist-600", text: "text-mist-500" };
  return { label: "Offline", dot: "bg-mist-600", text: "text-mist-500" };
}

export default function SocialPage() {
  const { authSession, socialFriends, refreshSocialFriends, pushToast, settings } = useApp();
  const [tab, setTab] = useState<Tab>(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("tab") === "chat" ? "chat" : "friends");
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchUserResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [setupMissing, setSetupMissing] = useState(false);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<UiChatMessage[]>([]);
  const [messageBody, setMessageBody] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [remoteTyping, setRemoteTyping] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState("CONNECTING");
  const [profilePopup, setProfilePopup] = useState<(typeof socialFriends)[number] | null>(null);
  const [contextFriend, setContextFriend] = useState<(typeof socialFriends)[number] | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ type: "remove" | "block"; user: (typeof socialFriends)[number] } | null>(null);
  const typingStopTimer = useRef<number | null>(null);
  const imageInput = useRef<HTMLInputElement | null>(null);
  const [imageUploadProgress, setImageUploadProgress] = useState<number | null>(null);
  const remoteTypingTimer = useRef<number | null>(null);
  const lastTypingSentAt = useRef(0);
  const token = authSession?.access_token;
  const [requestedConversationId] = useState(() => typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("conversation") ?? "" : "");

  const incoming = useMemo(() => requests.filter((request) => request.direction === "incoming"), [requests]);
  const outgoing = useMemo(() => requests.filter((request) => request.direction === "outgoing"), [requests]);
  const myUserId = authSession?.user?.id;
  const voiceOptions = useMemo(() => ({
    token,
    userId: myUserId,
    inputDeviceId: settings.microphoneDeviceId,
    outputDeviceId: settings.outputDeviceId,
    cameraDeviceId: settings.cameraDeviceId,
    microphoneVolume: settings.microphoneVolume,
    speakerVolume: settings.speakerVolume,
  }), [myUserId, settings.cameraDeviceId, settings.microphoneDeviceId, settings.microphoneVolume, settings.outputDeviceId, settings.speakerVolume, token]);
  const voice = useVoiceCall(voiceOptions);

  useEffect(() => {
    if (!voice.incoming || !settings.desktopNotifications || !settings.notifyCalls) return;
    void window.peraDesktop?.showDesktopNotification?.({ title: "Incoming ZeroClient call", body: "A friend is calling you.", silent: !settings.notificationSounds });
  }, [settings.desktopNotifications, settings.notificationSounds, settings.notifyCalls, voice.incoming]);

  const loadRequests = useCallback(async () => {
    if (!token) return;
    setRequests(await supabaseClient.getFriendRequests(token));
  }, [token]);

  const loadBlockedUsers = useCallback(async () => {
    if (!token) return;
    setBlockedUsers(await supabaseClient.getBlockedUsers(token));
  }, [token]);

  const reloadSocial = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      await Promise.all([refreshSocialFriends(), loadRequests(), loadBlockedUsers()]);
    } catch (error) {
      if (isSocialSetupError(error)) {
        setSetupMissing(true);
        return;
      }
      pushToast({ kind: "error", title: "Social sync failed", description: error instanceof Error ? error.message : "Could not load friends." });
    } finally {
      setLoading(false);
    }
  }, [loadBlockedUsers, loadRequests, pushToast, refreshSocialFriends, token]);

  const loadConversations = useCallback(async () => {
    if (!token) return;
    try {
      const rows = await supabaseClient.getConversations(token);
      setConversations(rows);
      setActiveConversation((current) => {
        if (requestedConversationId) return rows.find((row) => row.conversation_id === requestedConversationId) ?? current ?? rows[0] ?? null;
        return current ? rows.find((row) => row.conversation_id === current.conversation_id) ?? current : rows[0] ?? null;
      });
    } catch (error) {
      if (isSocialSetupError(error)) {
        setSetupMissing(true);
        return;
      }
      pushToast({ kind: "error", title: "Chat sync failed", description: error instanceof Error ? error.message : "Could not load chats." });
    }
  }, [pushToast, requestedConversationId, token]);

  const loadMessages = useCallback(async (conversation: ChatConversation | null) => {
    if (!token || !conversation) {
      setMessages([]);
      return;
    }
    setChatLoading(true);
    try {
      const rows = await supabaseClient.getMessages(token, conversation.conversation_id);
      setMessages((current) => {
        const pending = current.filter((message) => message.delivery_status === "sending" || message.delivery_status === "failed");
        return mergeMessages(pending, [...rows].reverse());
      });
      await supabaseClient.markConversationRead(token, conversation.conversation_id).catch(() => {});
    } catch (error) {
      if (isSocialSetupError(error)) {
        setSetupMissing(true);
        return;
      }
      pushToast({ kind: "error", title: "Messages failed", description: error instanceof Error ? error.message : "Could not load messages." });
    } finally {
      setChatLoading(false);
    }
  }, [pushToast, token]);

  useEffect(() => {
    const timer = window.setTimeout(() => void reloadSocial(), 0);
    return () => window.clearTimeout(timer);
  }, [reloadSocial]);

  useEffect(() => {
    if (tab !== "chat") return;
    const timer = window.setTimeout(() => void loadConversations(), 0);
    const safetySync = window.setInterval(() => void loadConversations(), 60_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(safetySync);
    };
  }, [loadConversations, tab]);

  useEffect(() => {
    if (tab !== "chat") return;
    const timer = window.setTimeout(() => void loadMessages(activeConversation), 0);
    return () => window.clearTimeout(timer);
  }, [activeConversation, loadMessages, tab]);

  useEffect(() => {
    if (!token) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      supabaseClient.searchUsers(token, trimmed)
        .then((rows) => { if (!cancelled) setResults(rows); })
        .catch((error) => {
          if (!cancelled) pushToast({ kind: "error", title: "Search failed", description: error instanceof Error ? error.message : "Try again." });
        });
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pushToast, query, token]);

  useEffect(() => {
    if (!token || !myUserId) return;
    const handleRealtimeEvent = (event: SocialRealtimeEvent) => {
      if (event.table === "friend_requests" || event.table === "friendships" || event.table === "blocks") {
        void reloadSocial();
        void loadConversations();
        return;
      }
      if (event.table === "messages") {
        const row = (event.eventType === "DELETE" ? event.old : event.new) as Partial<ChatMessage>;
        const activeConversationId = activeConversation?.conversation_id;
        if (row.conversation_id === activeConversationId && event.eventType === "INSERT" && row.id && activeConversationId) {
          setMessages((current) => mergeMessages(current, [{ ...row, read_at: null, delivery_status: "sent" } as UiChatMessage]));
          void supabaseClient.markConversationRead(token, activeConversationId).catch(() => {});
        } else if (row.conversation_id === activeConversation?.conversation_id) {
          void loadMessages(activeConversation);
        }
        void loadConversations();
        return;
      }
      if (event.table === "conversation_reads") {
        const row = event.new as { conversation_id?: string };
        if (row.conversation_id === activeConversation?.conversation_id) void loadMessages(activeConversation);
        void loadConversations();
        return;
      }
      if (event.table === "typing_indicators") {
        const row = event.new as { conversation_id?: string; user_id?: string; is_typing?: boolean; updated_at?: string };
        if (row.conversation_id === activeConversation?.conversation_id && row.user_id !== myUserId) {
          const fresh = row.updated_at ? Date.now() - Date.parse(row.updated_at) < 5_000 : false;
          const isTyping = Boolean(row.is_typing && fresh);
          setRemoteTyping(isTyping);
          if (remoteTypingTimer.current) window.clearTimeout(remoteTypingTimer.current);
          remoteTypingTimer.current = isTyping ? window.setTimeout(() => setRemoteTyping(false), 5_000) : null;
        }
        return;
      }
      if (event.table === "presence_sessions") void refreshSocialFriends();
    };
    const channel = supabaseClient.createSocialRealtimeChannel(token, myUserId, handleRealtimeEvent, setRealtimeStatus);
    return () => { void channel?.cleanup(); };
  }, [activeConversation, loadConversations, loadMessages, myUserId, refreshSocialFriends, reloadSocial, token]);

  const runAction = async (id: string, action: () => Promise<void>, success: string) => {
    setBusyId(id);
    try {
      await action();
      pushToast({ kind: "success", title: success });
      await reloadSocial();
      if (query.trim().length >= 2 && token) setResults(await supabaseClient.searchUsers(token, query.trim()));
    } catch (error) {
      if (isSocialSetupError(error)) {
        setSetupMissing(true);
        pushToast({ kind: "warning", title: "Social database not ready", description: "Run the Phase 2 Supabase SQL once, then reload ZeroClient." });
        return;
      }
      pushToast({ kind: "error", title: "Action failed", description: error instanceof Error ? error.message : "Try again." });
    } finally {
      setBusyId("");
    }
  };

  const openFriendChat = async (friendUserId: string) => {
    if (!token) return;
    setBusyId(`chat-${friendUserId}`);
    try {
      const result = await supabaseClient.openConversation(token, friendUserId);
      await loadConversations();
      const rows = await supabaseClient.getConversations(token);
      const conversation = rows.find((row) => row.conversation_id === result.conversation_id) ?? rows.find((row) => row.friend_user_id === friendUserId) ?? null;
      setConversations(rows);
      setActiveConversation(conversation);
      setTab("chat");
    } catch (error) {
      if (isSocialSetupError(error)) {
        setSetupMissing(true);
        pushToast({ kind: "warning", title: "Chat database not ready", description: "Run the Phase 3 Supabase SQL once, then reload ZeroClient." });
        return;
      }
      pushToast({ kind: "error", title: "Chat failed", description: error instanceof Error ? error.message : "Could not open chat." });
    } finally {
      setBusyId("");
    }
  };

  const stopTyping = useCallback(() => {
    if (typingStopTimer.current) window.clearTimeout(typingStopTimer.current);
    typingStopTimer.current = null;
    if (token && activeConversation) {
      void supabaseClient.setTyping(token, activeConversation.conversation_id, false).catch(() => {});
    }
  }, [activeConversation, token]);

  const signalTyping = useCallback(() => {
    if (!token || !activeConversation?.can_message) return;
    const now = Date.now();
    if (now - lastTypingSentAt.current > 1_500) {
      lastTypingSentAt.current = now;
      void supabaseClient.setTyping(token, activeConversation.conversation_id, true).catch(() => {});
    }
    if (typingStopTimer.current) window.clearTimeout(typingStopTimer.current);
    typingStopTimer.current = window.setTimeout(stopTyping, 2_000);
  }, [activeConversation, stopTyping, token]);

  useEffect(() => {
    return () => {
      stopTyping();
      if (remoteTypingTimer.current) window.clearTimeout(remoteTypingTimer.current);
    };
  }, [activeConversation?.conversation_id, stopTyping]);

  const deliverMessage = async (message: UiChatMessage) => {
    if (!token || !activeConversation) return;
    setMessages((current) => mergeMessages(current, [{ ...message, delivery_status: "sending", error: undefined }]));
    try {
      const delivered = await supabaseClient.sendMessage(token, activeConversation.conversation_id, message.body, message.id);
      setMessages((current) => mergeMessages(current, [{ ...delivered, delivery_status: "sent" }]));
      await loadConversations();
    } catch (error) {
      if (isSocialSetupError(error)) {
        setSetupMissing(true);
        pushToast({ kind: "warning", title: "Chat database not ready", description: "Run the Phase 3 Supabase SQL once, then reload ZeroClient." });
        return;
      }
      const description = error instanceof Error ? error.message : "Could not send message.";
      setMessages((current) => current.map((item) => item.id === message.id ? { ...item, delivery_status: "failed", error: description } : item));
      pushToast({ kind: "error", title: "Message failed", description });
    }
  };

  const sendChatMessage = async () => {
    const body = messageBody.trim();
    if (!token || !activeConversation?.can_message || !body) return;
    const message: UiChatMessage = {
      id: crypto.randomUUID(),
      conversation_id: activeConversation.conversation_id,
      sender_id: myUserId || "",
      body,
      created_at: new Date().toISOString(),
      edited_at: null,
      deleted_at: null,
      read_at: null,
      delivery_status: "sending",
    };
    setMessageBody("");
    stopTyping();
    await deliverMessage(message);
  };

  const sendImage = async (file: File) => {
    if (!token || !myUserId || !activeConversation?.can_message) return;
    if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      pushToast({ kind: "error", title: "Invalid image", description: "Use PNG, JPG, WebP, or GIF up to 10 MB." });
      return;
    }
    const id = crypto.randomUUID();
    const preview = URL.createObjectURL(file);
    const optimistic: UiChatMessage = { id, conversation_id: activeConversation.conversation_id, sender_id: myUserId, body: "", created_at: new Date().toISOString(), edited_at: null, deleted_at: null, read_at: null, message_type: "image", media_path: preview, media_mime: file.type, media_size: file.size, delivery_status: "sending" };
    setMessages((current) => mergeMessages(current, [optimistic]));
    setImageUploadProgress(0);
    try {
      const path = await supabaseClient.uploadChatImage(token, activeConversation.conversation_id, myUserId, id, file, setImageUploadProgress);
      const delivered = await supabaseClient.sendImageMessage(token, activeConversation.conversation_id, id, path, file);
      setMessages((current) => mergeMessages(current, [{ ...delivered, delivery_status: "sent" }]));
    } catch (error) {
      setMessages((current) => current.map((item) => item.id === id ? { ...item, delivery_status: "failed", error: error instanceof Error ? error.message : "Upload failed" } : item));
    } finally {
      setImageUploadProgress(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-black tracking-tight text-white">Social</h1>
          <p className="mt-1 text-[12.5px] font-semibold text-mist-500">
            Find ZeroClient players and manage your friend list.
            <span className={cn("ml-2 text-[10px] font-black uppercase", realtimeStatus === "SUBSCRIBED" ? "text-success-400" : "text-warning-400")}>
              • {realtimeStatus === "SUBSCRIBED" ? "Live" : "Connecting"}
            </span>
          </p>
        </div>
        <button
          onClick={() => void reloadSocial()}
          disabled={loading}
          className="rounded-lg border border-white/10 bg-white/[0.04] px-4 py-2 text-[12px] font-black text-mist-200 transition-colors hover:border-accent-500/45 hover:text-white disabled:opacity-60"
        >
          {loading ? "SYNCING..." : "SYNC"}
        </button>
      </header>

      <div className="flex flex-wrap gap-2 rounded-lg border border-white/[0.07] bg-[#0b0d10] p-1.5">
        {TABS.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={cn("rounded-md px-4 py-2 text-[12px] font-black transition-colors", tab === item.id ? "bg-accent-500 text-white" : "text-mist-500 hover:bg-white/[0.05] hover:text-white")}
          >
            {item.label}
          </button>
        ))}
      </div>

      {setupMissing && (
        <div className="rounded-lg border border-accent-500/35 bg-accent-500/[0.08] px-4 py-3 text-[12.5px] font-semibold text-mist-200">
          Social database setup is incomplete. Run migrations through <span className="font-mono text-accent-300">supabase/phase5_security_realtime.sql</span>, wait a minute, then reload.
        </div>
      )}

      {tab === "friends" && (
        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {socialFriends.map((friend) => (
            <article key={friend.user_id} onContextMenu={(event) => { event.preventDefault(); setContextFriend(friend); }} className="rounded-lg border border-white/[0.07] bg-[#080a0d] p-4">
              <div className="flex items-center gap-3">
                <button onClick={() => setProfilePopup(friend)} aria-label={`View ${friend.username} profile`}><SocialAvatar user={friend} size={44} /></button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-black text-mist-100">{friend.display_name || friend.username}</p>
                  <p className="truncate text-[12px] font-semibold text-mist-500">@{friend.username}</p>
                  {(() => {
                    const status = friendStatus(friend);
                    return <p className={cn("mt-1 inline-flex items-center gap-1.5 text-[11.5px] font-black", status.text)}><span className={cn("size-1.5 rounded-full", status.dot)} />{status.label}</p>;
                  })()}
                </div>
              </div>
              <button
                onClick={() => void openFriendChat(friend.user_id)}
                disabled={!token || setupMissing || busyId === `chat-${friend.user_id}`}
                className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-accent-500 text-[12px] font-black text-white transition-colors hover:bg-accent-400 disabled:opacity-60"
              >
                <MessageCircle className="size-4" /> Chat
              </button>
              <button
                onClick={() => setConfirmAction({ type: "remove", user: friend })}
                disabled={!token || busyId === `remove-${friend.user_id}`}
                className="mt-2 inline-flex h-9 w-full items-center justify-center gap-2 rounded-md border border-danger-500/30 bg-danger-500/10 text-[12px] font-black text-danger-300 transition-colors hover:bg-danger-500/18 hover:text-white disabled:opacity-60"
              >
                <UserMinus className="size-4" /> Remove
              </button>
              <button
                onClick={() => setConfirmAction({ type: "block", user: friend })}
                disabled={!token || busyId === `block-${friend.user_id}`}
                className="mt-2 inline-flex h-9 w-full items-center justify-center gap-2 rounded-md border border-white/10 bg-black/25 text-[12px] font-black text-mist-400 transition-colors hover:border-danger-500/45 hover:text-danger-300 disabled:opacity-60"
              >
                <Ban className="size-4" /> Block
              </button>
            </article>
          ))}
          {socialFriends.length === 0 && <div className="md:col-span-2 xl:col-span-3"><EmptyState title="No friends yet" text="Search for a username and send a request. Accepted players will appear here." /></div>}
        </section>
      )}

      {tab === "chat" && (
        <section className="grid min-h-[560px] overflow-hidden rounded-lg border border-white/[0.07] bg-[#080a0d] lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="border-b border-white/[0.07] p-3 lg:border-b-0 lg:border-r">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[12px] font-black uppercase tracking-[0.14em] text-mist-500">Conversations</h2>
              <button onClick={() => void loadConversations()} className="text-[11px] font-black text-mist-500 hover:text-white">Refresh</button>
            </div>
            <div className="space-y-2">
              {conversations.map((conversation) => (
                <button
                  key={conversation.conversation_id}
                  onClick={() => {
                    setRemoteTyping(false);
                    setActiveConversation(conversation);
                  }}
                  className={cn("flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors", activeConversation?.conversation_id === conversation.conversation_id ? "border-accent-500/45 bg-accent-500/[0.08]" : "border-white/[0.07] bg-black/20 hover:border-white/15")}
                >
                  <SocialAvatar user={{ username: conversation.username, avatar_url: conversation.avatar_url }} size={42} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-black text-mist-100">{conversation.display_name || conversation.username}</span>
                    <span className="block truncate text-[11.5px] font-semibold text-mist-500">{conversation.last_message || "No messages yet"}</span>
                  </span>
                  {conversation.unread_count > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-accent-500 px-1.5 text-[10px] font-black text-white">{conversation.unread_count}</span>}
                </button>
              ))}
              {conversations.length === 0 && <EmptyState title="No chats yet" text="Open a chat from your friends list." />}
            </div>
          </aside>

          <div className="flex min-h-0 flex-col">
            {activeConversation ? (
              <>
                <header className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3">
                  <SocialAvatar user={{ username: activeConversation.username, avatar_url: activeConversation.avatar_url }} size={42} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-black text-mist-100">{activeConversation.display_name || activeConversation.username}</span>
                    <span className="block truncate text-[11.5px] font-semibold text-mist-500">@{activeConversation.username}</span>
                  </span>
                  {SOCIAL_CALLS_ENABLED && (
                    <>
                      <button onClick={() => void voice.startCall(activeConversation.friend_user_id)} disabled={!activeConversation.can_message || Boolean(voice.call)} className="grid size-9 place-items-center rounded-lg border border-white/10 text-mist-300 hover:border-accent-500/50 hover:text-white disabled:opacity-40" aria-label="Start voice call"><Phone className="size-4" /></button>
                      <button onClick={() => void voice.startCall(activeConversation.friend_user_id, "video")} disabled={!activeConversation.can_message || Boolean(voice.call)} className="grid size-9 place-items-center rounded-lg border border-white/10 text-mist-300 hover:border-accent-500/50 hover:text-white disabled:opacity-40" aria-label="Start video call"><Video className="size-4" /></button>
                    </>
                  )}
                </header>
                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
                  {chatLoading && messages.length === 0 && <p className="text-center text-[12px] font-semibold text-mist-500">Loading messages...</p>}
                  {messages.map((message) => {
                    const mine = message.sender_id === myUserId;
                    return (
                      <div key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                        <div className={cn("max-w-[78%] rounded-2xl px-3 py-2 text-[13px] font-semibold leading-5", mine ? "rounded-br-md bg-accent-500 text-white" : "rounded-bl-md border border-white/[0.08] bg-white/[0.04] text-mist-100")}>
                          {message.message_type === "image" && message.media_path
                            ? message.media_path.startsWith("blob:") ? <img src={message.media_path} alt="Uploading image" className="max-h-72 rounded-xl object-contain" /> : <ChatImage token={token} path={message.media_path} alt={message.body || "Chat image"} />
                            : <p className="whitespace-pre-wrap break-words">{message.body}</p>}
                          <p className={cn("mt-1 flex items-center justify-end gap-2 text-[10px] font-bold", mine ? "text-white/60" : "text-mist-600")}>
                            <span>{new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                            {mine && message.delivery_status === "sending" && <span>Sending…</span>}
                            {mine && message.delivery_status === "failed" && message.message_type !== "image" && (
                              <button type="button" onClick={() => void deliverMessage(message)} className="inline-flex items-center gap-1 text-white hover:underline" title={message.error}>
                                <RotateCcw className="size-3" /> Retry
                              </button>
                            )}
                            {mine && message.delivery_status === "failed" && message.message_type === "image" && <span className="text-white">Upload failed</span>}
                            {mine && message.delivery_status !== "sending" && message.delivery_status !== "failed" && <span>{message.read_at ? "Read" : "Sent"}</span>}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  {messages.length === 0 && !chatLoading && <EmptyState title="Say hello" text="This conversation is empty." />}
                </div>
                {remoteTyping && <p className="px-4 pb-2 text-[11px] font-bold text-accent-300">{activeConversation.display_name || activeConversation.username} is typing…</p>}
                {!activeConversation.can_message && <p className="border-t border-warning-500/20 bg-warning-500/[0.06] px-4 py-2 text-[11.5px] font-bold text-warning-300">Messaging is disabled because you are no longer unblocked friends.</p>}
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void sendChatMessage();
                  }}
                  className="flex gap-2 border-t border-white/[0.07] p-3"
                >
                  <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void sendImage(file); event.currentTarget.value = ""; }} />
                  <button type="button" onClick={() => imageInput.current?.click()} disabled={!activeConversation.can_message || imageUploadProgress !== null} className="grid h-11 w-11 place-items-center rounded-lg border border-white/10 text-mist-400 hover:border-accent-500/45 hover:text-white disabled:opacity-40" aria-label="Send image">
                    {imageUploadProgress !== null ? <span className="text-[10px] font-black">{imageUploadProgress}%</span> : <ImageIcon className="size-4" />}
                  </button>
                  <input
                    value={messageBody}
                    onChange={(event) => {
                      setMessageBody(event.target.value);
                      if (event.target.value.trim()) signalTyping();
                      else stopTyping();
                    }}
                    disabled={!activeConversation.can_message}
                    maxLength={2000}
                    placeholder="Message..."
                    className="min-h-11 flex-1 rounded-lg border border-white/[0.08] bg-[#11131a] px-3 text-[13px] font-semibold text-mist-100 outline-none placeholder:text-mist-600 focus:border-accent-500/55"
                  />
                  <button disabled={!activeConversation.can_message || !messageBody.trim()} className="grid h-11 w-12 place-items-center rounded-lg bg-accent-500 text-white hover:bg-accent-400 disabled:opacity-50" aria-label="Send message">
                    <Send className="size-4" />
                  </button>
                </form>
              </>
            ) : (
              <div className="grid flex-1 place-items-center p-6">
                <EmptyState title="Pick a conversation" text="Open a chat from your friends list, then messages will appear here." />
              </div>
            )}
          </div>
        </section>
      )}

      {tab === "requests" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section>
            <h2 className="mb-2 text-[11px] font-black uppercase tracking-[0.14em] text-mist-500">Incoming</h2>
            <div className="space-y-2">
              {incoming.map((request) => (
                <article key={request.request_id} className="flex items-center gap-3 rounded-lg border border-white/[0.07] bg-[#080a0d] p-3">
                  <SocialAvatar user={request} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-black text-mist-100">{request.display_name || request.username}</span>
                    <span className="block text-[11.5px] font-semibold text-mist-500">wants to be friends</span>
                  </span>
                  <button onClick={() => void runAction(`accept-${request.request_id}`, () => supabaseClient.acceptFriendRequest(token || "", request.request_id), "Friend request accepted")} className="grid size-9 place-items-center rounded-md bg-success-500/15 text-success-300 hover:bg-success-500/25 hover:text-white" aria-label="Accept request"><Check className="size-4" /></button>
                  <button onClick={() => void runAction(`decline-${request.request_id}`, () => supabaseClient.declineFriendRequest(token || "", request.request_id), "Friend request declined")} className="grid size-9 place-items-center rounded-md bg-danger-500/12 text-danger-300 hover:bg-danger-500/22 hover:text-white" aria-label="Decline request"><X className="size-4" /></button>
                </article>
              ))}
              {incoming.length === 0 && <EmptyState title="No incoming requests" text="Friend requests sent to you will show up here." />}
            </div>
          </section>
          <section>
            <h2 className="mb-2 text-[11px] font-black uppercase tracking-[0.14em] text-mist-500">Sent</h2>
            <div className="space-y-2">
              {outgoing.map((request) => (
                <article key={request.request_id} className="flex items-center gap-3 rounded-lg border border-white/[0.07] bg-[#080a0d] p-3">
                  <SocialAvatar user={request} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-black text-mist-100">{request.display_name || request.username}</span>
                    <span className="block text-[11.5px] font-semibold text-mist-500">request pending</span>
                  </span>
                  <button onClick={() => void runAction(`cancel-${request.request_id}`, () => supabaseClient.cancelFriendRequest(token || "", request.request_id), "Friend request cancelled")} className="rounded-md border border-white/10 px-3 py-2 text-[11px] font-black text-mist-400 hover:border-danger-500/40 hover:text-white">Cancel</button>
                </article>
              ))}
              {outgoing.length === 0 && <EmptyState title="No sent requests" text="Requests you send will stay here until accepted or cancelled." />}
            </div>
          </section>
          <section className="lg:col-span-2">
            <h2 className="mb-2 text-[11px] font-black uppercase tracking-[0.14em] text-mist-500">Blocked users</h2>
            <div className="grid gap-2 md:grid-cols-2">
              {blockedUsers.map((user) => (
                <article key={user.user_id} className="flex items-center gap-3 rounded-lg border border-white/[0.07] bg-[#080a0d] p-3">
                  <SocialAvatar user={user} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-black text-mist-100">{user.display_name || user.username}</span>
                    <span className="block text-[11.5px] font-semibold text-mist-500">@{user.username}</span>
                  </span>
                  <button onClick={() => void runAction(`unblock-${user.user_id}`, () => supabaseClient.unblockUser(token || "", user.user_id), "User unblocked")} className="rounded-md border border-white/10 px-3 py-2 text-[11px] font-black text-mist-300 hover:border-accent-500/45 hover:text-white">Unblock</button>
                </article>
              ))}
              {blockedUsers.length === 0 && <div className="md:col-span-2"><EmptyState title="No blocked users" text="Players you block will appear here." /></div>}
            </div>
          </section>
        </div>
      )}

      {tab === "add" && (
        <section className="space-y-3">
          <div className="group flex min-h-12 items-center gap-3 rounded-xl border border-white/[0.08] bg-[#11131a] px-4 transition-[border-color,box-shadow,background-color] duration-150 hover:border-white/[0.14] focus-within:border-white/[0.24] focus-within:bg-[#12151b] focus-within:shadow-[0_0_0_2px_rgba(255,255,255,0.035)]">
            <Search className="size-4 shrink-0 text-mist-500 transition-colors group-focus-within:text-mist-300" />
            <input
              value={query}
              onChange={(event) => {
                const next = event.target.value;
                setQuery(next);
                if (next.trim().length < 2) setResults([]);
              }}
              placeholder="Search username..."
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              aria-label="Search players by username"
              className="social-search-input h-full min-h-12 flex-1 border-0 bg-transparent text-[13px] font-bold text-mist-100 outline-none ring-0 placeholder:text-mist-600 focus:outline-none focus:ring-0 focus-visible:outline-none"
            />
          </div>
          <div className="space-y-2">
            {results.filter((user) => user.id !== authSession?.user?.id).map((user) => (
              <article key={user.id} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-[#080a0d] p-3 transition-[border-color,background-color] duration-150 hover:border-white/[0.14] hover:bg-white/[0.025]">
                <SocialAvatar user={user} size={42} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-black text-mist-100">{user.display_name || user.username}</span>
                  <span className="block truncate text-[11.5px] font-semibold text-mist-500">@{user.username}</span>
                </span>
                {user.relation_status === "none" ? (
                  <button
                    onClick={() => void runAction(`add-${user.id}`, async () => {
                      const result = await supabaseClient.sendFriendRequest(token || "", user.id);
                      if (result.status === "accepted") pushToast({ kind: "success", title: "Friend request accepted automatically" });
                    }, "Friend request sent")}
                    disabled={!token || setupMissing || busyId === `add-${user.id}`}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#b81725] px-3.5 text-[11px] font-black text-white shadow-[0_6px_18px_rgba(184,23,37,.18)] transition-[background-color,box-shadow] duration-150 hover:bg-accent-500 hover:shadow-[0_8px_22px_rgba(199,24,37,.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400/60 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <UserPlus className="size-4" /> Add
                  </button>
                ) : (
                  <span className="rounded-md border border-white/10 px-3 py-2 text-[11px] font-black uppercase text-mist-500">{user.relation_status.replace("_", " ")}</span>
                )}
              </article>
            ))}
            {results.filter((user) => user.id !== authSession?.user?.id).length === 0 && <EmptyState title={query.trim().length === 1 ? "Keep typing" : query.trim().length >= 2 ? "No players found" : "Search for a player"} text={query.trim().length === 1 ? "Enter at least 2 characters." : query.trim().length >= 2 ? `No registered player matched “${query.trim()}”.` : "Enter at least 2 characters of their username."} />}
          </div>
        </section>
      )}

      {contextFriend && (
        <div className="fixed inset-0 z-40" onClick={() => setContextFriend(null)}>
          <div className="absolute right-6 top-24 w-48 rounded-xl border border-white/10 bg-[#0b0d10] p-1.5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <button onClick={() => { void openFriendChat(contextFriend.user_id); setContextFriend(null); }} className="w-full rounded-lg px-3 py-2 text-left text-xs font-bold text-mist-200 hover:bg-white/5">Message</button>
            {SOCIAL_CALLS_ENABLED && <button onClick={() => { void voice.startCall(contextFriend.user_id); setContextFriend(null); }} className="w-full rounded-lg px-3 py-2 text-left text-xs font-bold text-mist-200 hover:bg-white/5">Voice call</button>}
            <button onClick={() => { setProfilePopup(contextFriend); setContextFriend(null); }} className="w-full rounded-lg px-3 py-2 text-left text-xs font-bold text-mist-200 hover:bg-white/5">View profile</button>
            <button onClick={() => { setConfirmAction({ type: "remove", user: contextFriend }); setContextFriend(null); }} className="w-full rounded-lg px-3 py-2 text-left text-xs font-bold text-danger-300 hover:bg-danger-500/10">Remove friend</button>
            <button onClick={() => { setConfirmAction({ type: "block", user: contextFriend }); setContextFriend(null); }} className="w-full rounded-lg px-3 py-2 text-left text-xs font-bold text-danger-300 hover:bg-danger-500/10">Block</button>
          </div>
        </div>
      )}

      <Modal open={Boolean(profilePopup)} onClose={() => setProfilePopup(null)} title={profilePopup?.display_name || profilePopup?.username || "Player profile"} description={profilePopup ? `@${profilePopup.username}` : undefined}>
        {profilePopup && <div className="text-center">
          <div className="mx-auto w-fit"><SocialAvatar user={profilePopup} size={72} /></div>
          <p className="mt-3 text-sm font-bold text-mist-300">{friendStatus(profilePopup).label}</p>
          {profilePopup.minecraft_username && <p className="mt-1 text-xs text-mist-500">Minecraft: {profilePopup.minecraft_username}</p>}
          <div className="mt-5 flex justify-center gap-2"><button onClick={() => { void openFriendChat(profilePopup.user_id); setProfilePopup(null); }} className="rounded-lg bg-accent-500 px-4 py-2 text-xs font-black text-white">Message</button>{SOCIAL_CALLS_ENABLED && <button onClick={() => { void voice.startCall(profilePopup.user_id); setProfilePopup(null); }} className="rounded-lg border border-white/10 px-4 py-2 text-xs font-black text-white">Call</button>}</div>
        </div>}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => {
          if (!confirmAction) return;
          const action = confirmAction.type === "block"
            ? () => supabaseClient.blockUser(token || "", confirmAction.user.user_id)
            : () => supabaseClient.removeFriend(token || "", confirmAction.user.user_id);
          void runAction(`${confirmAction.type}-${confirmAction.user.user_id}`, action, confirmAction.type === "block" ? "User blocked" : "Friend removed");
        }}
        title={confirmAction?.type === "block" ? `Block ${confirmAction.user.username}?` : `Remove ${confirmAction?.user.username || "friend"}?`}
        description={confirmAction?.type === "block" ? "They will no longer be able to find, message, call, or see your presence." : "Message history is kept, but new messages and calls will be disabled."}
        confirmLabel={confirmAction?.type === "block" ? "Block" : "Remove"}
        danger
      />

      {voice.incoming && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0b0d10] p-6 text-center shadow-2xl">
            {voice.incoming.call_type === "video" ? <Video className="mx-auto size-10 text-accent-400" /> : <Phone className="mx-auto size-10 text-accent-400" />}<h2 className="mt-3 text-xl font-black text-white">Incoming {voice.incoming.call_type} call</h2>
            <p className="mt-1 text-sm text-mist-500">A ZeroClient friend is calling</p>
            <div className="mt-6 flex justify-center gap-3"><button onClick={() => void voice.declineCall()} className="rounded-xl bg-danger-500 px-5 py-3 text-sm font-black text-white">Decline</button><button onClick={() => void voice.acceptCall()} className="rounded-xl bg-success-500 px-5 py-3 text-sm font-black text-white">Accept</button></div>
          </div>
        </div>
      )}

      {voice.call && (
        <div className="fixed inset-0 z-[65] grid place-items-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[calc(100vh-2rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0b0d10] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <p className="text-base font-black text-white">{voice.call.call_type === "video" ? "Video call" : "Voice call"}</p>
                <p className="mt-0.5 text-xs font-semibold text-mist-500">
                  {voice.call.status === "connected" ? "Connected" : voice.call.status === "ringing" ? "Calling…" : "Connecting…"}
                </p>
              </div>
              <span className={cn("rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wider", voice.call.status === "connected" ? "bg-success-500/15 text-success-300" : "bg-accent-500/15 text-accent-300")}>{voice.call.status}</span>
            </div>

            <div className="relative grid min-h-[320px] flex-1 place-items-center overflow-hidden bg-black">
              {voice.remoteVideoStream ? (
                <StreamVideo stream={voice.remoteVideoStream} className="max-h-[calc(100vh-13rem)] w-full object-contain" />
              ) : (
                <div className="text-center">
                  {voice.call.call_type === "video" ? <Video className="mx-auto size-14 text-mist-700" /> : <Phone className="mx-auto size-14 text-mist-700" />}
                  <p className="mt-4 text-sm font-black text-mist-300">{voice.call.status === "connected" ? "Audio connected" : "Waiting for the other user…"}</p>
                  <p className="mt-1 text-xs text-mist-600">{voice.call.call_type === "video" ? "Remote video will appear here" : "This is an audio-only call"}</p>
                </div>
              )}
              {voice.remoteSharing && <span className="absolute left-3 top-3 rounded-lg bg-black/70 px-3 py-1.5 text-[10px] font-black text-white">Screen share</span>}
              {voice.localVideoStream && <StreamVideo stream={voice.localVideoStream} muted className="absolute bottom-3 right-3 aspect-video w-40 rounded-xl border border-white/20 bg-black object-cover shadow-xl" />}
            </div>

            {voice.error && <p className="border-t border-danger-500/20 bg-danger-500/10 px-5 py-2 text-center text-xs font-bold text-danger-300">{voice.error}</p>}
            <div className="flex flex-wrap justify-center gap-3 border-t border-white/10 px-5 py-4">
              <button onClick={voice.toggleMute} className={cn("grid size-11 place-items-center rounded-xl border text-white", voice.muted ? "border-danger-500/50 bg-danger-500/15" : "border-white/10 bg-white/[0.03]")} aria-label={voice.muted ? "Unmute" : "Mute"}>{voice.muted ? <MicOff className="size-5" /> : <Mic className="size-5" />}</button>
              {voice.call.call_type === "video" && <button onClick={voice.toggleCamera} className={cn("grid size-11 place-items-center rounded-xl border text-white", !voice.cameraEnabled ? "border-danger-500/50 bg-danger-500/15" : "border-white/10 bg-white/[0.03]")} aria-label="Toggle camera"><Camera className="size-5" /></button>}
              <button onClick={() => void (voice.sharingScreen ? voice.stopScreenShare() : voice.startScreenShare())} className={cn("grid size-11 place-items-center rounded-xl border text-white", voice.sharingScreen ? "border-success-500/50 bg-success-500/15" : "border-white/10 bg-white/[0.03]")} aria-label={voice.sharingScreen ? "Stop sharing" : "Share screen"}><MonitorUp className="size-5" /></button>
              <button onClick={() => void voice.endCall()} className="flex h-11 min-w-36 items-center justify-center gap-2 rounded-xl bg-danger-500 px-5 text-sm font-black text-white hover:bg-danger-400"><PhoneOff className="size-5" /> End call</button>
            </div>
          </div>
        </div>
      )}

      {!voice.call && !voice.incoming && voice.error && (
        <div className="fixed bottom-5 right-5 z-[80] flex max-w-md items-start gap-3 rounded-xl border border-danger-500/30 bg-[#151012] p-4 shadow-2xl">
          <div className="min-w-0"><p className="text-sm font-black text-white">Call failed</p><p className="mt-1 break-words text-xs text-danger-300">{voice.error}</p></div>
          <button type="button" onClick={voice.clearError} className="grid size-7 shrink-0 place-items-center rounded-lg text-mist-400 hover:bg-white/5 hover:text-white" aria-label="Dismiss call error"><X className="size-4" /></button>
        </div>
      )}
    </div>
  );
}
