'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import YoutubePlayer from './YoutubePlayer';
import QueueList, { PlaylistItem } from './QueueList';
import ChatBox, { ChatMessage } from './ChatBox';
import UsersList, { RoomUser } from './UsersList';
import SearchUI from './SearchUI';
import { useQueue } from '@/hooks/useQueue';
import { useChatCommands } from '@/hooks/useChatCommands';
import { useRoomSync } from '@/hooks/useRoomSync';
import { useToast } from '@/components/ToastContext';
import { useTheme } from '@/components/ThemeContext';
import { AccentPicker } from '@/components/AccentPicker';
import {
  Disc,
  Share2,
  LogOut,
  MonitorPlay,
  RefreshCw,
  Sun,
  Moon,
  Video,
  VideoOff,
  Lock,
  MoreVertical,
  Headphones,
  Lightbulb,
  Users,
  ListMusic,
  MessageSquare,
} from 'lucide-react';

interface RoomClientProps {
  roomId: string;
}

const AVATAR_COLORS = [
  '#E87A35', '#34D399', '#FBBF24', '#F87171', '#60A5FA',
  '#FB923C', '#2DD4BF', '#A3E635', '#F472B6', '#C084FC',
];

type MobileTab = 'queue' | 'chat' | 'users';
type DockTab = 'chat' | 'users';

export default function RoomClient({ roomId }: RoomClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const { theme, toggleTheme } = useTheme();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  const [dockTab, setDockTab] = useState<DockTab>('chat');
  const [mobileTab, setMobileTab] = useState<MobileTab>('queue');

  // State quản lý kết nối & user
  const [username, setUsername] = useState('');
  const [hasLoadedName, setHasLoadedName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [color, setColor] = useState('#E87A35');
  const [localRefId, setLocalRefId] = useState<string | null>(null);
  const [users, setUsers] = useState<RoomUser[]>([]);
  const [dbHostClientId, _setDbHostClientId] = useState<string | null>(null);
  const dbHostClientIdRef = useRef<string | null>(null);

  const setDbHostClientId = (id: string | null) => {
    dbHostClientIdRef.current = id;
    _setDbHostClientId(id);
  };

  // State xác thực mật khẩu
  const [authStatus, setAuthStatus] = useState<'checking' | 'authenticated' | 'requires_password'>('checking');
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // State quản lý trình phát, queue & chat
  const [playerReloadToken, setPlayerReloadToken] = useState(0);
  const [roomName, setRoomName] = useState(`Phòng ${roomId}`);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTheaterMode, setIsTheaterMode] = useState(false);
  const [isLightsOff, setIsLightsOff] = useState(false);
  const [isVideoHidden, setIsVideoHidden] = useState(false);
  const [reactions, setReactions] = useState<{ id: string; emoji: string; x: number }[]>([]);

  // Refs của client & player
  const playerTimeRef = useRef<number>(0);
  const localRefIdRef = useRef<string | null>(null);
  localRefIdRef.current = localRefId;

  const usersRef = useRef<RoomUser[]>([]);
  usersRef.current = users;

  const generateId = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return Math.random().toString(36).substring(2, 15);
  };

  const clientIdRef = useRef<string | null>(null);
  if (!clientIdRef.current) {
    if (typeof window !== 'undefined') {
      let saved = localStorage.getItem('yt_together_clientId');
      if (!saved) {
        saved = generateId();
        localStorage.setItem('yt_together_clientId', saved);
      }
      clientIdRef.current = saved;
    } else {
      clientIdRef.current = generateId();
    }
  }

  const advancedItemIdRef = useRef<string | null>(null);
  const finishedItemIdRef = useRef<string | null>(null);
  const hasReceivedInitialSyncRef = useRef<boolean>(false);
  const playNextSongRef = useRef<() => void>(() => {});

  // Đóng mobile overflow menu khi click ngoài hoặc Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(event.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [mobileMenuOpen]);

  // Helper hiển thị tin nhắn hệ thống
  const addSystemMessage = (text: string, isError = false) => {
    setMessages((prev) => [
      ...prev,
      {
        id: generateId(),
        username: 'Hệ thống',
        text: text,
        timestamp: new Date(),
        isSystem: !isError,
        isError: isError
      }
    ].slice(-500));
  };

  const getCurrentUser = (activeUsers: RoomUser[]): RoomUser | undefined => {
    let me = activeUsers.find(u => u.clientId === clientIdRef.current);
    if (me) return me;
    me = activeUsers.find(u => u.username === username && u.color === color);
    if (me) return me;
    me = activeUsers.find(u => u.presence_ref === localRefIdRef.current);
    return me;
  };

  const getIsCurrentHost = (): boolean => {
    if (isSupabaseConfigured) {
      if (dbHostClientIdRef.current) {
        return dbHostClientIdRef.current === clientIdRef.current;
      }
      return !!getCurrentUser(usersRef.current)?.isHost;
    }
    return !!getCurrentUser(usersRef.current)?.isHost;
  };

  const broadcastSystemMessage = (text: string, isError = false) => {
    if (!channelRef.current) return;
    channelRef.current.send({
      type: 'broadcast',
      event: 'system_action',
      payload: { text, isError }
    });
    addSystemMessage(text, isError);
  };

  // Helper update DB
  const updateRoomInDb = async (updates: {
    is_playing?: boolean;
    seek_time?: number;
    queue?: PlaylistItem[];
    host_client_id?: string;
    current_video_id?: string | null;
  }) => {
    if (!isSupabaseConfigured || !supabase) return;
    try {
      const { error } = await (supabase as any)
        .from('rooms')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', roomId);

      if (error) {
        console.error('[RoomClient] Lỗi cập nhật DB:', error);
      }
    } catch (err) {
      console.error('[RoomClient] Lỗi gọi API cập nhật DB:', err);
    }
  };

  // Stable callback refs để bridge useRoomSync ↔ useQueue mà không tạo circular dependency
  const setQueueRef = useRef<React.Dispatch<React.SetStateAction<PlaylistItem[]>>>(() => {});
  const setIsPlayingRef = useRef<React.Dispatch<React.SetStateAction<boolean>>>(() => {});
  const setSeekTimeRef = useRef<React.Dispatch<React.SetStateAction<number | null>>>(() => {});
  const sharedQueueRef = useRef<PlaylistItem[]>([]);
  const sharedIsPlayingRef = useRef<boolean>(false);
  const queueRefPtr = useRef<React.MutableRefObject<PlaylistItem[]>>(sharedQueueRef);
  const isPlayingRefPtr = useRef<React.MutableRefObject<boolean>>(sharedIsPlayingRef);

  const proxyQueueRef = useMemo(() => ({
    get current() { return queueRefPtr.current.current; },
    set current(v) { queueRefPtr.current.current = v; }
  }), []) as React.MutableRefObject<PlaylistItem[]>;

  const proxyIsPlayingRef = useMemo(() => ({
    get current() { return isPlayingRefPtr.current.current; },
    set current(v) { isPlayingRefPtr.current.current = v; }
  }), []) as React.MutableRefObject<boolean>;

  // 1. Hook useRoomSync
  const { channelRef, lobbyChannelRef } = useRoomSync({
    roomId,
    username,
    color,
    authStatus,
    roomName,
    users,
    setUsers,
    usersRef,
    clientIdRef,
    localRefId,
    setLocalRefId,
    localRefIdRef,
    dbHostClientId,
    dbHostClientIdRef,
    setDbHostClientId,
    queueRef: proxyQueueRef,
    setQueue: (v) => setQueueRef.current(v as any),
    isPlayingRef: proxyIsPlayingRef,
    setIsPlaying: (v) => setIsPlayingRef.current(v as any),
    setSeekTime: (v) => setSeekTimeRef.current(v as any),
    playerTimeRef,
    addSystemMessage,
    showToast,
    processSkipVote: (voter, user, item) => processSkipVote(voter, user, item),
    playNextSongRef,
    advancedItemIdRef,
    finishedItemIdRef,
    setReactions,
    hasReceivedInitialSyncRef,
    updateRoomInDb,
    getCurrentUser,
    getIsCurrentHost,
    setMessages,
    setPlayerReloadToken,
  });

  // 2. Hook useQueue
  const {
    queue,
    setQueue,
    isPlaying,
    setIsPlaying,
    seekTime,
    setSeekTime,
    queueRef,
    isPlayingRef,
    skipVotesRef,
    skipVoteItemIdRef,
    handleAddVideo,
    handleRemoveItem,
    handlePlayItem,
    handleMoveNext,
    playNextSong,
    handleVideoTitleLoaded
  } = useQueue({
    roomId,
    username,
    channelRef,
    getIsCurrentHost,
    updateRoomInDb,
    broadcastSystemMessage,
    showToast,
    generateId
  });

  // Kết nối refs ổn định với các hàm thực từ useQueue
  setQueueRef.current = setQueue;
  setIsPlayingRef.current = setIsPlaying;
  setSeekTimeRef.current = setSeekTime;
  queueRefPtr.current = queueRef;
  isPlayingRefPtr.current = isPlayingRef;

  playNextSongRef.current = playNextSong;

  // 3. Hook useChatCommands
  const { handleCommand } = useChatCommands({
    username,
    channelRef,
    getIsCurrentHost,
    updateRoomInDb,
    addSystemMessage,
    broadcastSystemMessage,
    queueRef,
    setQueue,
    setIsPlaying,
    setSeekTime,
    playNextSong,
    playerTimeRef,
    generateId,
    clientIdRef,
    getCurrentUser,
    usersRef,
    color,
    processSkipVote: (voter, user, item) => processSkipVote(voter, user, item),
    dbHostClientId
  });

  const processSkipVote = (
    voterClientId: string,
    voterUsername: string,
    itemId: string
  ) => {
    const currentItem = queueRef.current[0];
    if (!currentItem || currentItem.id !== itemId) return;

    const isCurrentHost = getIsCurrentHost();
    if (!isCurrentHost) return;

    if (skipVoteItemIdRef.current !== itemId) {
      skipVoteItemIdRef.current = itemId;
      skipVotesRef.current.clear();
    }

    if (skipVotesRef.current.has(voterClientId)) return;

    skipVotesRef.current.add(voterClientId);

    const activeUsers = usersRef.current.filter(user => user.clientId);
    const totalUsers = Math.max(1, activeUsers.length);
    const requiredVotes = Math.ceil(totalUsers * 0.6);
    const voteCount = skipVotesRef.current.size;

    channelRef.current?.send({
      type: 'broadcast',
      event: 'system_action',
      payload: {
        text: `${voterUsername} đã biểu quyết bỏ qua bài hát (${voteCount}/${requiredVotes} phiếu).`,
        isError: false
      }
    });

    addSystemMessage(`${voterUsername} đã biểu quyết bỏ qua bài hát (${voteCount}/${requiredVotes} phiếu).`);

    if (voteCount >= requiredVotes) {
      skipVotesRef.current.clear();
      skipVoteItemIdRef.current = null;

      broadcastSystemMessage(`Đã đủ ${voteCount}/${requiredVotes} phiếu. Bỏ qua bài hiện tại.`);
      playNextSong();
    }
  };

  // Kiểm tra xác thực mật khẩu khi trực tiếp vào bằng URL
  useEffect(() => {
    const isHost = !!sessionStorage.getItem(`yt_room_config_${roomId}`);
    const isAuth = sessionStorage.getItem(`yt_room_auth_${roomId}`) === 'true';

    if (isHost || isAuth) {
      if (isAuth) {
        sessionStorage.removeItem(`yt_room_auth_${roomId}`);
      }
      setAuthStatus('authenticated');
      return;
    }

    const checkPasswordRequirement = async () => {
      try {
        const response = await fetch('/api/room/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId })
        });
        const data = await response.json();

        if (response.ok && data.requiresPassword) {
          setAuthStatus('requires_password');
        } else {
          setAuthStatus('authenticated');
        }
      } catch (err) {
        setAuthStatus('authenticated');
      }
    };

    checkPasswordRequirement();
  }, [roomId]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = nameInput.trim();
    if (!username && !name) {
      setPasswordError('Vui lòng nhập tên hiển thị của bạn!');
      return;
    }

    try {
      const response = await fetch('/api/room/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, password: passwordInput })
      });
      const data = await response.json();

      if (response.ok && data.success) {
        if (!username && name) {
          setUsername(name);
          setHasLoadedName(true);
          localStorage.setItem('yt_together_username', name);
        }
        setAuthStatus('authenticated');
      } else {
        setPasswordError(data.error || 'Mật khẩu không chính xác!');
      }
    } catch (err) {
      setPasswordError('Lỗi kết nối máy chủ!');
    }
  };

  // Khởi tạo cấu hình phòng từ Database
  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    if (!isSupabaseConfigured || !supabase || !username) return;

    const initRoom = async () => {
      try {
        const { data: room, error } = await (supabase as any)
          .from('rooms')
          .select('*')
          .eq('id', roomId)
          .single();

        if (error || !room) {
          let hasPassword = false;
          let passwordHash = null;
          try {
            const stored = sessionStorage.getItem(`yt_room_config_${roomId}`);
            if (stored) {
              const config = JSON.parse(stored);
              hasPassword = config.hasPassword || false;
              passwordHash = config.passwordHash || null;
            }
          } catch (e) {}

          const dbRoomName = hasPassword && passwordHash ? `${roomName}:::pw_${passwordHash}` : roomName;

          const { error: insertError } = await (supabase as any)
            .from('rooms')
            .insert({
              id: roomId,
              name: dbRoomName,
              host_client_id: clientIdRef.current,
              is_playing: false,
              seek_time: 0,
              queue: []
            });

          if (insertError) {
            console.error('[RoomClient] Lỗi khởi tạo phòng:', insertError);
          } else {
            setQueue([]);
            setIsPlaying(false);
            setDbHostClientId(clientIdRef.current);
            addSystemMessage('Bạn đã khởi tạo phòng và trở thành Chủ phòng.');
          }
        } else {
          const rawName = (room as any).name || '';
          if (rawName.includes(':::pw_')) {
            setRoomName(rawName.split(':::pw_')[0]);
          } else {
            setRoomName(rawName);
          }
          setQueue(((room as any).queue as PlaylistItem[]) || []);
          setIsPlaying((room as any).is_playing || false);
          setDbHostClientId((room as any).host_client_id);
          if (Number.isFinite((room as any).seek_time)) {
            setSeekTime((room as any).seek_time);
            setTimeout(() => setSeekTime(null), 100);
          }
        }
      } catch (err) {
        console.error('[RoomClient] Lỗi khởi tạo phòng:', err);
      }
    };

    initRoom();
  }, [username, roomId, authStatus]);

  useEffect(() => {
    if (!isSupabaseConfigured || !isPlaying) return;
    const isCurrentHost = dbHostClientId === clientIdRef.current;
    if (!isCurrentHost) return;

    const interval = setInterval(() => {
      if (isPlayingRef.current) {
        updateRoomInDb({ seek_time: playerTimeRef.current });
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [isPlaying, dbHostClientId]);

  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    if (!lobbyChannelRef.current || !username) return;

    let hasPassword = false;
    try {
      const stored = sessionStorage.getItem(`yt_room_config_${roomId}`);
      if (stored) {
        const config = JSON.parse(stored);
        hasPassword = config.hasPassword || false;
      }
    } catch (e) {}

    const currentHost = users.find(u => u.isHost)?.username || username;

    try {
      lobbyChannelRef.current?.track?.({
        type: 'room',
        roomId,
        roomName: roomName,
        hostName: currentHost,
        hasPassword: hasPassword,
        userCount: Math.max(1, users.length)
      })?.catch((err: any) => console.warn('Lobby track error:', err));
    } catch (e) {}
  }, [users, username, roomId, roomName]);

  const currentVideo = queue.length > 0 ? queue[0] : null;
  const currentItemId = currentVideo ? currentVideo.id : null;

  useEffect(() => {
    if (!channelRef.current || !username) return;
    const me = getCurrentUser(usersRef.current);

    try {
      channelRef.current?.track?.({
        clientId: clientIdRef.current,
        username,
        color,
        joinedAt: me ? me.joinedAt : new Date().toISOString(),
        isHost: isSupabaseConfigured ? false : (me ? me.isHost || false : false),
        videoFinished: false,
        finishedItemId: null,
        votedToSkip: false
      })?.catch((err: any) => console.warn('Track reset error:', err));
    } catch (e) {}
  }, [currentItemId, username]);

  const handleSendMessage = (text: string) => {
    if (!channelRef.current) return;

    const messageId = generateId();
    const msgPayload = {
      id: messageId,
      username: username,
      text: text,
      timestamp: new Date().toISOString()
    };

    channelRef.current.send({
      type: 'broadcast',
      event: 'chat_message',
      payload: msgPayload
    });

    setMessages((prev) => [...prev, {
      id: messageId,
      username: username,
      text: text,
      timestamp: new Date(),
      isSystem: false,
      isError: false
    }].slice(-500));
  };

  const sendReaction = (emoji: string) => {
    if (!channelRef.current) return;
    const id = generateId();
    channelRef.current.send({
      type: 'broadcast',
      event: 'emoji_reaction',
      payload: { id, emoji }
    });
    const x = 15 + Math.random() * 70;
    setReactions(prev => [...prev, { id, emoji, x }]);
    setTimeout(() => {
      setReactions(prev => prev.filter(r => r.id !== id));
    }, 2500);
  };

  const handleManualSync = () => {
    const channel = channelRef.current;
    if (!channel) {
      showToast('Kết nối phòng chưa sẵn sàng. Vui lòng thử lại sau giây lát.');
      return;
    }

    hasReceivedInitialSyncRef.current = false;

    if (getIsCurrentHost()) {
      const currentTime = playerTimeRef.current;
      setSeekTime(currentTime);
      setPlayerReloadToken((token) => token + 1);
      setTimeout(() => setSeekTime(null), 100);
      channel.send({
        type: 'broadcast',
        event: 'sync_state',
        payload: {
          queue: queueRef.current,
          isPlaying: isPlayingRef.current,
          currentTime,
          sentAt: Date.now(),
          targetRef: 'all',
          isForced: true,
          hostClientId: dbHostClientIdRef.current
        }
      });
      showToast('Đã đồng bộ nhạc cho toàn phòng!');
    } else {
      channel.send({
        type: 'broadcast',
        event: 'request_sync',
        payload: {
          requesterId: clientIdRef.current,
          requesterRef: localRefIdRef.current || 'new_tab',
          isForced: true
        }
      });
      addSystemMessage('Đang gửi yêu cầu đồng bộ lại với chủ phòng...');
      showToast('Đang đồng bộ lại nhạc...');
    }
  };

  // ĐỒNG BỘ TRÌNH PHÁT
  const handlePlayerStateChange = (_state: 'PLAYING' | 'PAUSED', time: number) => {
    playerTimeRef.current = time;
  };

  const handleTimeUpdate = (time: number) => {
    playerTimeRef.current = time;
  };

  const handleVideoEnded = () => {
    const activeVideo = queueRef.current.length > 0 ? queueRef.current[0] : null;
    const activeItemId = activeVideo ? activeVideo.id : null;
    if (!activeItemId) return;

    if (finishedItemIdRef.current === activeItemId) return;
    finishedItemIdRef.current = activeItemId;

    const activeUsers = usersRef.current;
    const isCurrentHost = activeUsers.find(u => u.clientId === clientIdRef.current)?.isHost;

    if (activeUsers.length <= 1) {
      void playNextSong();
      return;
    }

    if (!channelRef.current) return;
    const me = getCurrentUser(usersRef.current);

    const timeoutMs = isCurrentHost ? 5000 : 8000;

    setTimeout(() => {
      if (finishedItemIdRef.current === activeItemId && queueRef.current.length > 0 && queueRef.current[0].id === activeItemId) {
        console.log(`[Auto-Next Fallback] Kích hoạt chuyển bài (Sau ${timeoutMs / 1000}s chờ).`);
        playNextSong();
      }
    }, timeoutMs);

    channelRef.current.track({
      clientId: clientIdRef.current,
      username,
      color,
      joinedAt: me ? me.joinedAt : new Date().toISOString(),
      isHost: me ? me.isHost || false : false,
      videoFinished: true,
      finishedItemId: activeItemId,
      votedToSkip: me ? me.votedToSkip || false : false
    }).catch((err: any) => console.warn('Track finishedItemId error:', err));

    addSystemMessage('Bạn đã nghe xong. Đang đợi các thành viên khác...');
    showToast('Đang đợi các thành viên khác...');
  };

  const handleLocalSeek = (time: number) => {
    const isCurrentHost = getIsCurrentHost();
    if (!isCurrentHost || !Number.isFinite(time)) return;

    playerTimeRef.current = time;
    setSeekTime(time);
    setTimeout(() => setSeekTime(null), 100);

    if (channelRef.current) {
      channelRef.current.send({
        type: 'broadcast',
        event: 'playback_state',
        payload: {
          isPlaying: isPlayingRef.current,
          seekTime: time,
          sentAt: Date.now()
        }
      });
    }
    if (isSupabaseConfigured) {
      void updateRoomInDb({ seek_time: time });
    }
    broadcastSystemMessage(`${username} đã tua nhạc tới mốc ${Math.floor(time)} giây.`);
  };

  const handleFrameTogglePlayback = () => {
    if (!getIsCurrentHost() || queueRef.current.length === 0 || !channelRef.current) return;

    const nextIsPlaying = !isPlayingRef.current;
    const currentTime = playerTimeRef.current;
    setIsPlaying(nextIsPlaying);
    setSeekTime(currentTime);
    setTimeout(() => setSeekTime(null), 100);

    channelRef.current.send({
      type: 'broadcast',
      event: 'playback_state',
      payload: { isPlaying: nextIsPlaying, seekTime: currentTime, sentAt: Date.now() }
    });

    if (isSupabaseConfigured) {
      void updateRoomInDb({ is_playing: nextIsPlaying, seek_time: currentTime });
    }

    broadcastSystemMessage(
      nextIsPlaying ? `${username} đã tiếp tục phát nhạc.` : `${username} đã tạm dừng nhạc.`
    );
  };

  const handleCopyLink = () => {
    if (typeof window === 'undefined') return;
    navigator.clipboard.writeText(window.location.href);
    addSystemMessage('Đã sao chép liên kết phòng! Hãy gửi cho bạn bè để cùng nghe nhạc.');
    showToast('Đã sao chép liên kết phòng!');
  };

  const handleLeaveRoom = async () => {
    try {
      if (channelRef.current?.untrack) await channelRef.current.untrack();
      if (lobbyChannelRef.current?.untrack) await lobbyChannelRef.current.untrack();
    } catch (e) {}

    const storageKey = `yt_together_room_${roomId}`;
    try {
      localStorage.removeItem(storageKey);
    } catch (e) {}
    router.push('/');
  };

  // Phục hồi username từ localStorage khi mount
  useEffect(() => {
    const storedName = localStorage.getItem('yt_together_username');
    if (storedName) {
      setUsername(storedName);
      setNameInput(storedName);
    }
    setHasLoadedName(true);

    const randomColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    setColor(randomColor);

    try {
      const stored = sessionStorage.getItem(`yt_room_config_${roomId}`);
      if (stored) {
        const config = JSON.parse(stored);
        if (config && config.roomName) {
          setRoomName(config.roomName);
        }
      }
    } catch (e) {
      console.warn('[RoomClient] Error loading roomName:', e);
    }
  }, [roomId]);

  // Cập nhật tên bài hát lên tiêu đề Tab trình duyệt (document.title)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (currentVideo && currentVideo.title) {
      const statusLabel = isPlaying ? 'Đang phát' : 'Tạm dừng';
      document.title = `${statusLabel}: ${currentVideo.title} | Muzik`;
    } else {
      document.title = `${roomName} | Muzik`;
    }
  }, [currentVideo, isPlaying, roomName]);

  // Lắng nghe phím tắt toàn cục (L: tắt đèn, T: rạp hát, Esc: bật lại đèn)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (activeEl && (
        activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.getAttribute('contenteditable') === 'true'
      )) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'l') {
        setIsLightsOff(prev => !prev);
      } else if (key === 't') {
        setIsTheaterMode(prev => !prev);
      } else if (e.key === 'Escape') {
        setIsLightsOff(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const displayUsers = isSupabaseConfigured
    ? users.map(u => ({ ...u, isHost: dbHostClientId ? u.clientId === dbHostClientId : u.isHost }))
    : users;

  // 1. Màn hình Loading
  if (authStatus === 'checking' || !hasLoadedName) {
    return (
      <main className="min-h-dvh w-full bg-canvas text-ink-primary flex flex-col items-center justify-center px-4">
        <div className="w-12 h-12 rounded-full border-4 border-line-strong border-t-accent animate-spin mb-4" aria-hidden="true" />
        <h1 className="text-ink-primary font-semibold text-lg mb-1">Đang tải dữ liệu phòng...</h1>
        <p className="text-ink-secondary text-sm">Vui lòng chờ trong giây lát</p>
      </main>
    );
  }

  // 2. Màn hình Mật khẩu
  if (authStatus === 'requires_password') {
    return (
      <main className="min-h-dvh w-full bg-canvas text-ink-primary flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-sm rounded-2xl bg-surface border border-line-subtle p-7 shadow-lg text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent border border-line-subtle">
            <Lock size={24} aria-hidden="true" />
          </div>
          <h1 className="text-ink-primary font-bold text-xl mb-1.5">Phòng có mật khẩu</h1>
          <p className="text-ink-secondary text-sm mb-6">
            Nhập {!username ? 'tên hiển thị và ' : ''}mật khẩu để tham gia phòng <span className="font-mono text-ink-primary">{roomId}</span>
          </p>

          <form onSubmit={handlePasswordSubmit} className="w-full flex flex-col gap-4 text-left">
            {!username && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="gate-username" className="text-xs font-semibold text-ink-secondary">
                  Tên hiển thị
                </label>
                <input
                  id="gate-username"
                  type="text"
                  placeholder="Nhập tên của bạn..."
                  value={nameInput}
                  onChange={e => setNameInput(e.target.value)}
                  className="h-11 w-full rounded-xl bg-elevated border border-line-subtle px-3.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
                  maxLength={20}
                  autoFocus
                />
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="gate-password" className="text-xs font-semibold text-ink-secondary">
                Mật khẩu phòng
              </label>
              <input
                id="gate-password"
                type="password"
                placeholder="Nhập mật khẩu..."
                value={passwordInput}
                onChange={e => setPasswordInput(e.target.value)}
                className="h-11 w-full rounded-xl bg-elevated border border-line-subtle px-3.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
                autoFocus={!!username}
              />
              {passwordError && (
                <p role="alert" className="text-status-danger text-xs font-medium mt-0.5">
                  {passwordError}
                </p>
              )}
            </div>
            <button
              type="submit"
              className="h-11 w-full rounded-xl bg-accent hover:bg-accent-hover text-accent-fg font-semibold text-sm transition-colors mt-1"
            >
              Vào phòng
            </button>
            <button
              type="button"
              onClick={() => router.push('/')}
              className="h-11 w-full rounded-xl bg-elevated hover:bg-subtle border border-line-subtle text-ink-primary font-medium text-sm transition-colors"
            >
              Quay lại Sảnh
            </button>
          </form>
        </div>
      </main>
    );
  }

  // 3. Màn hình Nhập tên
  if (!username) {
    return (
      <main className="min-h-dvh w-full bg-canvas text-ink-primary flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-sm rounded-2xl bg-surface border border-line-subtle p-7 shadow-lg text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent border border-line-subtle">
            <Headphones size={24} aria-hidden="true" />
          </div>
          <h1 className="text-ink-primary font-bold text-xl mb-1.5">Vào phòng nghe nhạc</h1>
          <p className="text-ink-secondary text-sm mb-6">
            Chọn tên hiển thị và màu nhận diện cho phòng <span className="font-mono text-ink-primary">{roomId}</span>
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = nameInput.trim();
              if (name) {
                setUsername(name);
                setHasLoadedName(true);
                localStorage.setItem('yt_together_username', name);
              }
            }}
            className="w-full flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5 text-left">
              <label htmlFor="join-username" className="text-xs font-semibold text-ink-secondary">
                Tên hiển thị
              </label>
              <input
                id="join-username"
                type="text"
                placeholder="Tên của bạn..."
                value={nameInput}
                onChange={e => setNameInput(e.target.value)}
                className="h-11 w-full rounded-xl bg-elevated border border-line-subtle px-3.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
                autoFocus
                maxLength={20}
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-ink-secondary text-left">Màu nhận diện</span>
              <div className="flex flex-wrap gap-2.5 justify-center py-1" role="group" aria-label="Chọn màu nhận diện">
                {AVATAR_COLORS.map(c => {
                  const selected = color === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-label={`Chọn màu ${c}`}
                      aria-pressed={selected}
                      className={`w-9 h-9 rounded-full transition-transform ${
                        selected ? 'scale-110 ring-2 ring-accent ring-offset-2 ring-offset-surface' : 'opacity-75 hover:opacity-100 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={!nameInput.trim()}
              className="h-11 w-full rounded-xl bg-accent hover:bg-accent-hover text-accent-fg font-semibold text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed mt-1"
            >
              Tham gia phòng
            </button>
            <button
              type="button"
              onClick={() => router.push('/')}
              className="h-11 w-full rounded-xl bg-elevated hover:bg-subtle border border-line-subtle text-ink-primary font-medium text-sm transition-colors"
            >
              Quay lại Sảnh
            </button>
          </form>
        </div>
      </main>
    );
  }

  const isCurrentHost = users.find(u => u.presence_ref === localRefId)?.isHost;
  const visibleAvatars = displayUsers.slice(0, 4);
  const extraUsersCount = Math.max(0, displayUsers.length - 4);

  const openUsersPanel = () => {
    setDockTab('users');
    setMobileTab('users');
  };

  return (
    <div
      className={`min-h-dvh lg:h-dvh lg:overflow-hidden w-full flex flex-col transition-colors duration-300 ${
        isLightsOff ? 'bg-[#070708]' : 'bg-canvas'
      }`}
    >
      {/* HEADER (Hidden cleanly during Lights Off) */}
      {!isLightsOff && (
        <header className="shrink-0 bg-surface border-b border-line-subtle px-3 sm:px-5 py-2.5 z-40">
          <div className="max-w-[1600px] mx-auto flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
            {/* Room Branding + Mini Online Avatars */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent border border-line-subtle flex items-center justify-center shrink-0">
                <Disc size={20} className={isPlaying ? 'animate-spin-slow' : ''} aria-hidden="true" />
              </div>

              <div className="min-w-0 flex flex-col">
                <div className="flex items-center gap-2 min-w-0">
                  <h1 className="text-base sm:text-lg font-bold tracking-tight text-ink-primary truncate max-w-[170px] sm:max-w-[260px]">
                    {roomName}
                  </h1>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    title="Sao chép liên kết phòng"
                    aria-label={`Mã phòng ${roomId}, bấm để sao chép liên kết`}
                    className="shrink-0 font-mono text-xs bg-elevated hover:bg-subtle border border-line-subtle rounded-md px-2 py-0.5 text-ink-secondary transition-colors"
                  >
                    {roomId}
                  </button>
                </div>
              </div>

              {/* Stacked Mini Avatars */}
              {displayUsers.length > 0 && (
                <button
                  type="button"
                  onClick={openUsersPanel}
                  title="Xem danh sách thành viên trực tuyến"
                  aria-label={`Xem ${displayUsers.length} người đang trực tuyến`}
                  className="hidden sm:flex items-center pl-2 ml-1 border-l border-line-subtle rounded-lg px-2 py-1 hover:bg-elevated transition-colors"
                >
                  <div className="flex items-center">
                    {visibleAvatars.map((u) => (
                      <span
                        key={u.presence_ref}
                        className="relative w-7 h-7 rounded-full bg-surface ring-2 ring-surface -ml-2 first:ml-0 flex items-center justify-center overflow-hidden"
                      >
                        <span
                          className="w-full h-full rounded-full border-2 text-xs font-bold flex items-center justify-center text-ink-primary"
                          style={{ backgroundColor: `${u.color}28`, borderColor: u.color }}
                        >
                          {u.username.charAt(0).toUpperCase()}
                        </span>
                      </span>
                    ))}
                    {extraUsersCount > 0 && (
                      <span className="relative w-7 h-7 rounded-full ring-2 ring-surface bg-subtle text-ink-primary text-xs font-semibold flex items-center justify-center -ml-2 tabular-nums">
                        +{extraUsersCount}
                      </span>
                    )}
                  </div>
                </button>
              )}
            </div>

            {/* Search Bar */}
            <div className="order-last lg:order-none w-full lg:flex-1 lg:max-w-md">
              <SearchUI onAddVideo={handleAddVideo} />
            </div>

            {/* Desktop Toolbar */}
            <div className="hidden md:flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleManualSync}
                aria-label="Đồng bộ lại"
                title="Đồng bộ lại"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-elevated hover:bg-subtle border border-line-subtle text-ink-secondary hover:text-ink-primary transition-colors"
              >
                <RefreshCw size={16} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setIsTheaterMode(prev => !prev)}
                aria-label="Chế độ rạp hát (T)"
                aria-pressed={isTheaterMode}
                title="Chế độ rạp hát (T)"
                className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                  isTheaterMode
                    ? 'bg-accent-soft border-accent/40 text-accent'
                    : 'bg-elevated hover:bg-subtle border-line-subtle text-ink-secondary hover:text-ink-primary'
                }`}
              >
                <MonitorPlay size={16} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setIsLightsOff(true)}
                aria-label="Tắt đèn (L)"
                title="Tắt đèn (L)"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-elevated hover:bg-subtle border border-line-subtle text-ink-secondary hover:text-ink-primary transition-colors"
              >
                <Lightbulb size={16} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setIsVideoHidden(prev => !prev)}
                aria-label={isVideoHidden ? 'Hiện video' : 'Ẩn video (Audio Only)'}
                aria-pressed={isVideoHidden}
                title={isVideoHidden ? 'Hiện video' : 'Ẩn video'}
                className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                  isVideoHidden
                    ? 'bg-status-danger/15 border-status-danger/30 text-status-danger'
                    : 'bg-elevated hover:bg-subtle border-line-subtle text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {isVideoHidden ? <VideoOff size={16} aria-hidden="true" /> : <Video size={16} aria-hidden="true" />}
              </button>

              <AccentPicker size="compact" />
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'}
                title={theme === 'dark' ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-elevated hover:bg-subtle border border-line-subtle text-ink-secondary hover:text-ink-primary transition-colors"
              >
                {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                className="flex h-9 items-center gap-1.5 rounded-xl bg-accent-soft hover:bg-accent text-accent hover:text-accent-fg border border-accent/25 px-3 text-xs font-semibold transition-colors"
              >
                <Share2 size={14} aria-hidden="true" />
                <span>Mời bạn bè</span>
              </button>

              <button
                type="button"
                onClick={handleLeaveRoom}
                className="flex h-9 items-center gap-1.5 rounded-xl bg-status-danger/10 hover:bg-status-danger/20 text-status-danger border border-status-danger/25 px-3 text-xs font-semibold transition-colors"
              >
                <LogOut size={14} aria-hidden="true" />
                <span>Rời phòng</span>
              </button>
            </div>

            {/* Mobile Toolbar + Overflow Menu */}
            <div className="flex md:hidden items-center gap-1.5 shrink-0">
              <AccentPicker size="normal" />
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-elevated border border-line-subtle text-ink-secondary hover:text-ink-primary transition-colors"
              >
                {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
              </button>

              <div className="relative" ref={mobileMenuRef}>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(prev => !prev)}
                  aria-label="Tùy chọn phòng"
                  aria-expanded={mobileMenuOpen}
                  aria-haspopup="menu"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-elevated border border-line-subtle text-ink-primary transition-colors"
                >
                  <MoreVertical size={18} aria-hidden="true" />
                </button>

                {mobileMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Tùy chọn phòng"
                    className="absolute right-0 top-full mt-2 w-56 rounded-xl bg-surface border border-line-strong shadow-xl py-1.5 z-50"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleManualSync();
                      }}
                      className="flex w-full min-h-[44px] items-center gap-3 px-4 text-sm text-ink-primary hover:bg-elevated transition-colors text-left"
                    >
                      <RefreshCw size={16} className="text-ink-secondary" aria-hidden="true" />
                      <span>Đồng bộ lại</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setIsTheaterMode(prev => !prev);
                      }}
                      className="flex w-full min-h-[44px] items-center gap-3 px-4 text-sm text-ink-primary hover:bg-elevated transition-colors text-left"
                    >
                      <MonitorPlay size={16} className="text-ink-secondary" aria-hidden="true" />
                      <span>{isTheaterMode ? 'Thoát chế độ rạp hát' : 'Chế độ rạp hát'}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setIsLightsOff(true);
                      }}
                      className="flex w-full min-h-[44px] items-center gap-3 px-4 text-sm text-ink-primary hover:bg-elevated transition-colors text-left"
                    >
                      <Lightbulb size={16} className="text-ink-secondary" aria-hidden="true" />
                      <span>Tắt đèn</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setIsVideoHidden(prev => !prev);
                      }}
                      className="flex w-full min-h-[44px] items-center gap-3 px-4 text-sm text-ink-primary hover:bg-elevated transition-colors text-left"
                    >
                      {isVideoHidden ? (
                        <Video size={16} className="text-ink-secondary" aria-hidden="true" />
                      ) : (
                        <VideoOff size={16} className="text-ink-secondary" aria-hidden="true" />
                      )}
                      <span>{isVideoHidden ? 'Hiện video' : 'Ẩn video'}</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleCopyLink();
                      }}
                      className="flex w-full min-h-[44px] items-center gap-3 px-4 text-sm text-ink-primary hover:bg-elevated transition-colors text-left"
                    >
                      <Share2 size={16} className="text-ink-secondary" aria-hidden="true" />
                      <span>Sao chép link mời</span>
                    </button>

                    <div className="my-1 border-t border-line-subtle" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void handleLeaveRoom();
                      }}
                      className="flex w-full min-h-[44px] items-center gap-3 px-4 text-sm text-status-danger hover:bg-status-danger/10 transition-colors text-left font-medium"
                    >
                      <LogOut size={16} aria-hidden="true" />
                      <span>Rời phòng</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>
      )}

      {/* Floating Exit Button when Lights Off */}
      {isLightsOff && (
        <button
          type="button"
          onClick={() => setIsLightsOff(false)}
          aria-label="Bật lại đèn"
          className="fixed top-4 right-4 z-[999] flex items-center gap-2 h-10 px-4 rounded-xl bg-surface/90 backdrop-blur-md border border-line-strong text-ink-primary text-sm font-medium shadow-lg hover:bg-elevated transition-colors"
        >
          <Lightbulb size={16} className="text-accent" aria-hidden="true" />
          <span>Bật đèn</span>
        </button>
      )}

      {/* MAIN WORKSPACE: Stage-First 2-Column Desktop + Tabbed Mobile */}
      <main
        className={`flex-1 min-h-0 w-full max-w-[1600px] mx-auto flex flex-col lg:flex-row gap-4 ${
          isLightsOff ? 'p-3 sm:p-6 justify-center' : 'p-3 sm:p-4 lg:p-5'
        }`}
      >
        {/* LEFT STAGE: Single YoutubePlayer + QueueList */}
        <div
          className={`flex-1 min-w-0 flex flex-col gap-4 lg:min-h-0 ${
            isLightsOff ? 'items-center justify-center' : ''
          }`}
        >
          {/* Single Persistent Player Stage */}
          <section
            aria-label="Trình phát nhạc"
            className={
              isLightsOff
                ? 'w-full max-w-[1440px] flex-1 min-h-0 flex flex-col'
                : 'w-full shrink-0 bg-surface border border-line-subtle rounded-2xl p-3 sm:p-4'
            }
          >
            <div
              className={
                isLightsOff
                  ? 'w-full h-[calc(100dvh-3rem)]'
                  : isTheaterMode
                  ? 'w-full h-[clamp(240px,42vh,520px)] lg:h-[clamp(340px,62vh,640px)]'
                  : 'w-full h-[clamp(220px,36vh,460px)] lg:h-[clamp(260px,46vh,520px)]'
              }
            >
              <YoutubePlayer
                roomId={roomId}
                itemId={currentVideo?.id || null}
                videoId={currentVideo?.videoId || ""}
                duration={currentVideo?.duration}
                isPlaying={isPlaying}
                seekTime={seekTime}
                reloadToken={playerReloadToken}
                isHost={getIsCurrentHost()}
                onSeek={handleLocalSeek}
                onTogglePlayback={handleFrameTogglePlayback}
                reactions={reactions}
                viewMode={isVideoHidden ? 'audio' : 'video'}
                isWaitingForOthers={users.find(u => u.clientId === clientIdRef.current)?.videoFinished || false}
                waitingCount={users.filter(u => !u.videoFinished).length}
                onPlayerStateChange={handlePlayerStateChange}
                onTimeUpdate={handleTimeUpdate}
                onVideoEnded={handleVideoEnded}
                onVideoTitleLoaded={handleVideoTitleLoaded}
              />
            </div>
          </section>

          {/* Mobile 3-Tab Switcher (< 1024px) */}
          {!isLightsOff && (
            <div
              role="tablist"
              aria-label="Chuyển bảng điều khiển"
              className="flex lg:hidden items-center gap-1.5 rounded-xl bg-surface border border-line-subtle p-1 shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mobileTab === 'queue'}
                onClick={() => setMobileTab('queue')}
                className={`flex-1 min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors ${
                  mobileTab === 'queue'
                    ? 'bg-accent text-accent-fg'
                    : 'text-ink-secondary hover:text-ink-primary hover:bg-elevated'
                }`}
              >
                <ListMusic size={15} aria-hidden="true" />
                <span>Hàng đợi</span>
                <span className="tabular-nums opacity-80">({queue.length})</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mobileTab === 'chat'}
                onClick={() => {
                  setMobileTab('chat');
                  setDockTab('chat');
                }}
                className={`flex-1 min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors ${
                  mobileTab === 'chat'
                    ? 'bg-accent text-accent-fg'
                    : 'text-ink-secondary hover:text-ink-primary hover:bg-elevated'
                }`}
              >
                <MessageSquare size={15} aria-hidden="true" />
                <span>Trò chuyện</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mobileTab === 'users'}
                onClick={() => {
                  setMobileTab('users');
                  setDockTab('users');
                }}
                className={`flex-1 min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors ${
                  mobileTab === 'users'
                    ? 'bg-accent text-accent-fg'
                    : 'text-ink-secondary hover:text-ink-primary hover:bg-elevated'
                }`}
              >
                <Users size={15} aria-hidden="true" />
                <span>Mọi người</span>
                <span className="tabular-nums opacity-80">({displayUsers.length})</span>
              </button>
            </div>
          )}

          {/* Queue Container */}
          <section
            aria-label="Hàng đợi bài hát"
            className={`bg-surface border border-line-subtle rounded-2xl p-4 flex-1 min-h-[340px] lg:min-h-0 flex-col overflow-hidden ${
              isLightsOff
                ? 'hidden'
                : mobileTab === 'queue'
                ? 'flex'
                : 'hidden lg:flex'
            }`}
          >
            <QueueList
              queue={queue}
              currentItemId={currentVideo ? currentVideo.id : null}
              isPlaying={isPlaying}
              username={username}
              isHost={!!isCurrentHost}
              onRemoveItem={handleRemoveItem}
              onPlayItem={handlePlayItem}
              onMoveNext={handleMoveNext}
            />
          </section>
        </div>

        {/* RIGHT SIDE DOCK: Chat & Commands + Online Users */}
        <aside
          aria-label="Tương tác phòng"
          className={`w-full lg:w-[360px] xl:w-[400px] shrink-0 bg-surface border border-line-subtle rounded-2xl flex-col overflow-hidden min-h-[420px] lg:min-h-0 ${
            isLightsOff
              ? 'hidden'
              : isTheaterMode
              ? mobileTab === 'queue'
                ? 'hidden'
                : 'flex lg:hidden'
              : mobileTab === 'queue'
              ? 'hidden lg:flex'
              : 'flex'
          }`}
        >
          {/* Desktop Dock Switcher */}
          <div
            role="tablist"
            aria-label="Kênh tương tác"
            className="hidden lg:flex items-center gap-1.5 border-b border-line-subtle p-2 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={dockTab === 'chat'}
              onClick={() => setDockTab('chat')}
              className={`flex-1 h-9 flex items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-colors ${
                dockTab === 'chat'
                  ? 'bg-accent-soft text-accent border border-accent/25'
                  : 'text-ink-secondary hover:text-ink-primary hover:bg-elevated border border-transparent'
              }`}
            >
              <MessageSquare size={14} aria-hidden="true" />
              <span>Trò chuyện</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={dockTab === 'users'}
              onClick={() => setDockTab('users')}
              className={`flex-1 h-9 flex items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-colors ${
                dockTab === 'users'
                  ? 'bg-accent-soft text-accent border border-accent/25'
                  : 'text-ink-secondary hover:text-ink-primary hover:bg-elevated border border-transparent'
              }`}
            >
              <Users size={14} aria-hidden="true" />
              <span>Mọi người</span>
              <span className="tabular-nums">({displayUsers.length})</span>
            </button>
          </div>

          {/* Dock Content (keep ChatBox mounted to preserve draft & scroll state) */}
          <div className="flex-1 min-h-0 p-4 flex flex-col overflow-hidden">
            <div className={dockTab === 'chat' ? 'flex flex-col flex-1 min-h-0' : 'hidden'}>
              <ChatBox
                messages={messages}
                username={username}
                users={users}
                onSendMessage={handleSendMessage}
                onCommand={handleCommand}
                onSendReaction={sendReaction}
              />
            </div>

            {dockTab === 'users' && (
              <div className="flex flex-col flex-1 min-h-0">
                <UsersList users={displayUsers} myClientId={clientIdRef.current || ''} />
              </div>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
