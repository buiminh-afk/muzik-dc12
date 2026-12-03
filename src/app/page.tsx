'use client';

import { AccentPicker } from '@/components/AccentPicker';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Users,
  ArrowRight,
  Headphones,
  Lock,
  Unlock,
  Plus,
  Search,
  User,
  Sun,
  Moon,
  X,
  KeyRound,
} from 'lucide-react';
import { getRealtimeChannel, supabase, isSupabaseConfigured } from '@/lib/supabase';
import { simpleHash } from '@/lib/utils';
import { useToast } from '@/components/ToastContext';
import { useTheme } from '@/components/ThemeContext';

interface LobbyRoom {
  roomId: string;
  roomName?: string;
  hostName?: string;
  userCount?: number;
  hasPassword?: boolean;
  type?: string;
}

export default function Home() {
  const router = useRouter();
  const { showToast } = useToast();
  const { theme, toggleTheme } = useTheme();

  const [username, setUsername] = useState('');
  const [activeRooms, setActiveRooms] = useState<LobbyRoom[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [joinCode, setJoinCode] = useState('');

  // Create room modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isPrivateRoom, setIsPrivateRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomPass, setNewRoomPass] = useState('');

  const channelRef = useRef<any>(null);
  const usernameInputRef = useRef<HTMLInputElement>(null);
  const roomNameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const savedName = localStorage.getItem('yt_together_username');
    if (savedName) setUsername(savedName);

    const channel = getRealtimeChannel('lobby');
    channelRef.current = channel;

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const rooms: LobbyRoom[] = [];

        Object.values(state).forEach((presences: any) => {
          presences.forEach((p: any) => {
            if (p.type === 'room') {
              rooms.push(p);
            }
          });
        });

        const uniqueRooms = Array.from(
          new Map(rooms.map((r) => [r.roomId, r])).values()
        );
        setActiveRooms(uniqueRooms);
      })
      .subscribe();

    let cleanupInterval: ReturnType<typeof setInterval>;
    let initialTimeout: ReturnType<typeof setTimeout>;

    if (isSupabaseConfigured && supabase) {
      const performCleanup = async () => {
        try {
          const state = channel.presenceState();
          const activeRoomIds = new Set<string>();
          Object.values(state).forEach((presences: any) => {
            presences.forEach((p: any) => {
              if (p.type === 'room' && p.roomId) {
                activeRoomIds.add(p.roomId);
              }
            });
          });

          const { data: dbRooms, error } = await (supabase as any)
            .from('rooms')
            .select('id, updated_at');

          if (error) {
            console.error('[Lobby Cleanup] Lỗi truy vấn DB:', error);
            return;
          }

          if (dbRooms && dbRooms.length > 0) {
            const roomsToDelete: string[] = [];
            const now = Date.now();

            (dbRooms as any[]).forEach((room) => {
              if (!activeRoomIds.has(room.id)) {
                const updatedAt = room.updated_at
                  ? new Date(room.updated_at).getTime()
                  : 0;
                if (now - updatedAt > 30 * 1000) {
                  roomsToDelete.push(room.id);
                }
              }
            });

            if (roomsToDelete.length > 0) {
              console.log(
                '[Lobby Cleanup] Phát hiện các phòng trống, đang xoá:',
                roomsToDelete
              );
              const { error: deleteError } = await (supabase as any)
                .from('rooms')
                .delete()
                .in('id', roomsToDelete);

              if (deleteError) {
                console.error('[Lobby Cleanup] Lỗi xoá phòng:', deleteError);
              }
            }
          }
        } catch (err) {
          console.error('[Lobby Cleanup] Lỗi dọn dẹp:', err);
        }
      };

      initialTimeout = setTimeout(performCleanup, 3000);
      cleanupInterval = setInterval(performCleanup, 60000);
    }

    return () => {
      channel.unsubscribe();
      if (initialTimeout) clearTimeout(initialTimeout);
      if (cleanupInterval) clearInterval(cleanupInterval);
    };
  }, []);

  const closeCreateModal = useCallback(() => {
    setIsCreateOpen(false);
  }, []);

  useEffect(() => {
    if (!isCreateOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeCreateModal();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const focusTimer = setTimeout(() => {
      roomNameInputRef.current?.focus();
    }, 0);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      clearTimeout(focusTimer);
    };
  }, [isCreateOpen, closeCreateModal]);

  const generateRoomId = () => {
    return Math.random().toString(36).substring(2, 9).toUpperCase();
  };

  const openCreateModal = () => {
    if (!username.trim()) {
      showToast('Vui lòng nhập tên của bạn trước!');
      usernameInputRef.current?.focus();
      return;
    }
    setIsPrivateRoom(false);
    setNewRoomPass('');
    setNewRoomName('');
    setIsCreateOpen(true);
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      showToast('Vui lòng nhập tên của bạn trước!');
      usernameInputRef.current?.focus();
      return;
    }

    const name = username.trim();
    const rName = newRoomName.trim() || `Phòng của ${name}`;
    const newRoomId = generateRoomId();

    localStorage.setItem('yt_together_username', name);

    const hasPass = isPrivateRoom && !!newRoomPass;
    const passHash = hasPass ? simpleHash(newRoomPass) : null;

    sessionStorage.setItem(
      `yt_room_config_${newRoomId}`,
      JSON.stringify({
        roomName: rName,
        hasPassword: hasPass,
        passwordHash: passHash,
      })
    );

    setIsCreateOpen(false);
    router.push(`/room/${newRoomId}`);
  };

  const handleRoomClick = (room: LobbyRoom) => {
    if (!username.trim()) {
      showToast('Vui lòng nhập tên của bạn trước khi vào phòng!');
      usernameInputRef.current?.focus();
      return;
    }

    localStorage.setItem('yt_together_username', username.trim());
    router.push(`/room/${room.roomId}`);
  };

  const handleQuickJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      showToast('Vui lòng nhập tên của bạn trước khi vào phòng!');
      usernameInputRef.current?.focus();
      return;
    }

    const code = joinCode.trim().toUpperCase();
    if (!code) {
      showToast('Vui lòng nhập mã phòng!');
      return;
    }

    localStorage.setItem('yt_together_username', username.trim());
    router.push(`/room/${code}`);
  };

  const filteredRooms = activeRooms.filter((room) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      (room.roomName || '').toLowerCase().includes(q) ||
      (room.roomId || '').toLowerCase().includes(q) ||
      (room.hostName || '').toLowerCase().includes(q)
    );
  });

  const totalUsers = activeRooms.reduce(
    (acc, room) => acc + (room.userCount || 1),
    0
  );

  return (
    <main className="min-h-dvh bg-canvas text-ink-primary">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 flex flex-col gap-6">
        {/* Top Bar */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="bg-accent-soft text-accent border border-line-subtle rounded-xl w-11 h-11 flex items-center justify-center shrink-0">
              <Headphones size={22} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
                Muzik
              </h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary mt-0.5">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full bg-status-live shrink-0"
                    aria-hidden="true"
                  />
                  <span className="tabular-nums font-medium text-ink-primary">
                    {activeRooms.length}
                  </span>{' '}
                  phòng đang mở
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users
                    size={13}
                    className="text-ink-muted shrink-0"
                    aria-hidden="true"
                  />
                  <span className="tabular-nums font-medium text-ink-primary">
                    {totalUsers}
                  </span>{' '}
                  người online
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <div className="bg-surface border border-line-subtle rounded-xl px-3 h-11 flex items-center gap-2 focus-within:border-accent transition-colors flex-1 sm:w-56">
              <User
                size={16}
                className="text-ink-muted shrink-0"
                aria-hidden="true"
              />
              <input
                ref={usernameInputRef}
                type="text"
                aria-label="Tên hiển thị"
                placeholder="Tên hiển thị..."
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={20}
                className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted outline-none"
              />
            </div>

            <AccentPicker />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark'
                  ? 'Chuyển sang giao diện sáng'
                  : 'Chuyển sang giao diện tối'
              }
              title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
              className="h-11 w-11 shrink-0 rounded-xl bg-surface border border-line-subtle hover:bg-elevated hover:border-line-strong text-ink-secondary hover:text-ink-primary flex items-center justify-center transition-colors"
            >
              {theme === 'dark' ? (
                <Sun size={18} aria-hidden="true" />
              ) : (
                <Moon size={18} aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {/* Quick Bar */}
        <section
          aria-label="Tìm kiếm và tạo phòng"
          className="bg-surface border border-line-subtle rounded-2xl p-4"
        >
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
            {/* Search Rooms */}
            <div className="bg-elevated border border-line-subtle rounded-xl px-3.5 h-11 flex items-center gap-2.5 focus-within:border-accent transition-colors flex-1 min-w-0">
              <Search
                size={16}
                className="text-ink-muted shrink-0"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Tìm kiếm phòng"
                placeholder="Tìm phòng theo tên, host hoặc mã..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted outline-none"
              />
            </div>

            {/* Quick Join by Room ID */}
            <form
              onSubmit={handleQuickJoin}
              className="flex items-center gap-2"
            >
              <div className="bg-elevated border border-line-subtle rounded-xl px-3.5 h-11 flex items-center gap-2 focus-within:border-accent transition-colors flex-1 sm:w-44">
                <KeyRound
                  size={15}
                  className="text-ink-muted shrink-0"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Nhập mã phòng để vào nhanh"
                  placeholder="Mã phòng..."
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  maxLength={12}
                  className="w-full bg-transparent font-mono uppercase text-sm text-ink-primary placeholder:text-ink-muted placeholder:font-sans placeholder:normal-case outline-none"
                />
              </div>
              <button
                type="submit"
                className="h-11 px-4 rounded-xl bg-elevated hover:bg-subtle border border-line-strong text-ink-primary text-sm font-medium shrink-0 transition-colors"
              >
                Vào bằng mã
              </button>
            </form>

            {/* Create Room Primary CTA */}
            <button
              type="button"
              onClick={openCreateModal}
              className="bg-accent hover:bg-accent-hover text-accent-fg font-semibold h-11 px-5 rounded-xl inline-flex items-center justify-center gap-2 text-sm shrink-0 transition-colors"
            >
              <Plus size={18} aria-hidden="true" />
              <span>Tạo phòng</span>
            </button>
          </div>
        </section>

        {/* Room Directory Grid */}
        <section aria-labelledby="active-rooms-heading" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2.5">
              <h2
                id="active-rooms-heading"
                className="text-base font-semibold text-ink-primary"
              >
                Phòng đang hoạt động
              </h2>
              <span className="tabular-nums text-xs font-medium px-2.5 py-0.5 rounded-full bg-subtle text-ink-secondary border border-line-subtle">
                {filteredRooms.length}
              </span>
            </div>
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-medium text-ink-secondary hover:text-ink-primary transition-colors"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>

          {filteredRooms.length === 0 ? (
            <div className="bg-surface border border-dashed border-line-strong rounded-2xl p-10 text-center flex flex-col items-center justify-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-elevated border border-line-subtle flex items-center justify-center text-ink-muted">
                <Headphones size={22} aria-hidden="true" />
              </div>
              <div className="max-w-sm">
                <p className="text-base font-semibold text-ink-primary">
                  {searchQuery.trim()
                    ? 'Không tìm thấy phòng phù hợp'
                    : 'Chưa có phòng nào đang mở'}
                </p>
                <p className="text-sm text-ink-secondary mt-1">
                  {searchQuery.trim()
                    ? 'Thử tìm bằng từ khóa khác hoặc tạo một phòng nghe mới cho nhóm của bạn.'
                    : 'Tạo phòng đầu tiên để cùng bạn bè nghe nhạc và trò chuyện theo thời gian thực.'}
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateModal}
                className="bg-accent hover:bg-accent-hover text-accent-fg font-semibold h-11 px-5 rounded-xl inline-flex items-center justify-center gap-2 text-sm transition-colors"
              >
                <Plus size={18} aria-hidden="true" />
                <span>Tạo phòng đầu tiên</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredRooms.map((room) => (
                <button
                  key={room.roomId}
                  type="button"
                  onClick={() => handleRoomClick(room)}
                  className="group text-left bg-surface hover:bg-elevated border border-line-subtle hover:border-line-strong rounded-2xl p-5 transition-colors flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-1.5 min-w-0 w-full">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-base font-semibold text-ink-primary truncate">
                        {room.roomName || `Phòng ${room.roomId}`}
                      </h3>
                      <span
                        className={`shrink-0 mt-0.5 ${
                          room.hasPassword
                            ? 'text-status-danger'
                            : 'text-ink-muted'
                        }`}
                      >
                        {room.hasPassword ? (
                          <>
                            <Lock size={16} aria-hidden="true" />
                            <span className="sr-only">Phòng có mật khẩu</span>
                          </>
                        ) : (
                          <>
                            <Unlock size={16} aria-hidden="true" />
                            <span className="sr-only">Phòng công khai</span>
                          </>
                        )}
                      </span>
                    </div>
                    <p className="text-sm text-ink-secondary truncate">
                      Host:{' '}
                      <span className="text-ink-primary font-medium">
                        {room.hostName || 'Ẩn danh'}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-line-subtle w-full">
                    <span className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
                      <Users
                        size={14}
                        className="text-ink-muted shrink-0"
                        aria-hidden="true"
                      />
                      <span className="tabular-nums font-medium text-ink-primary">
                        {room.userCount || 1}
                      </span>{' '}
                      người nghe
                    </span>

                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs text-ink-secondary bg-subtle px-2 py-0.5 rounded-md border border-line-subtle">
                        {room.roomId}
                      </span>
                      <ArrowRight
                        size={16}
                        className="text-ink-muted group-hover:text-accent transition-colors"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Create Room Modal */}
      {isCreateOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-room-title"
          onClick={closeCreateModal}
        >
          <div
            className="w-full max-w-md bg-surface border border-line-strong rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-line-subtle">
              <h2
                id="create-room-title"
                className="text-lg font-semibold text-ink-primary"
              >
                Tạo phòng nghe mới
              </h2>
              <button
                type="button"
                onClick={closeCreateModal}
                aria-label="Đóng hộp thoại tạo phòng"
                className="h-9 w-9 rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-elevated flex items-center justify-center transition-colors"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={handleCreateRoom}
              className="p-6 flex flex-col gap-5"
            >
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="new-room-name"
                  className="text-sm font-medium text-ink-primary"
                >
                  Tên phòng
                </label>
                <input
                  ref={roomNameInputRef}
                  id="new-room-name"
                  type="text"
                  placeholder={`Phòng của ${username.trim() || 'bạn'}`}
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  maxLength={60}
                  className="h-11 px-3.5 rounded-xl bg-elevated border border-line-subtle focus:border-accent text-sm text-ink-primary placeholder:text-ink-muted outline-none transition-colors"
                />
              </div>

              <div className="flex items-center justify-between gap-4 py-1">
                <div className="flex flex-col">
                  <span
                    id="private-room-label"
                    className="text-sm font-medium text-ink-primary"
                  >
                    Phòng riêng tư
                  </span>
                  <span className="text-xs text-ink-secondary">
                    Yêu cầu mật khẩu khi có người tham gia
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isPrivateRoom}
                  aria-labelledby="private-room-label"
                  onClick={() => setIsPrivateRoom((prev) => !prev)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                    isPrivateRoom
                      ? 'bg-accent border-accent'
                      : 'bg-subtle border-line-strong'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      isPrivateRoom ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {isPrivateRoom && (
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="new-room-password"
                    className="text-sm font-medium text-ink-primary"
                  >
                    Mật khẩu phòng
                  </label>
                  <div className="h-11 px-3.5 rounded-xl bg-elevated border border-line-subtle focus-within:border-accent flex items-center gap-2.5 transition-colors">
                    <Lock
                      size={16}
                      className="text-ink-muted shrink-0"
                      aria-hidden="true"
                    />
                    <input
                      id="new-room-password"
                      type="password"
                      required
                      placeholder="Nhập mật khẩu..."
                      value={newRoomPass}
                      onChange={(e) => setNewRoomPass(e.target.value)}
                      className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeCreateModal}
                  className="h-11 px-4 rounded-xl bg-elevated hover:bg-subtle border border-line-subtle text-sm font-medium text-ink-secondary hover:text-ink-primary transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="h-11 px-5 rounded-xl bg-accent hover:bg-accent-hover text-accent-fg text-sm font-semibold transition-colors"
                >
                  Tạo &amp; Vào phòng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
